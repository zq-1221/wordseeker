import { ipcMain, BrowserWindow } from 'electron';
import { AudioCapture } from '../services/audio-capture';
import { ASREngine, VADDetector } from '../services/asr-engine';

// Channel names
export const IPC = {
  // Audio
  AUDIO_GET_DEVICES: 'audio:get-devices',
  AUDIO_START_CAPTURE: 'audio:start-capture',
  AUDIO_STOP_CAPTURE: 'audio:stop-capture',
  AUDIO_CHECK_PERMISSION: 'audio:check-permission',
  AUDIO_REQUEST_PERMISSION: 'audio:request-permission',
  AUDIO_CHUNK: 'audio:chunk',
  // ASR
  ASR_RESULT: 'asr:result',
  ASR_STATUS: 'asr:status',
  // Translation
  TRANSLATION_STREAM: 'translation:stream',
  TRANSLATION_RESULT: 'translation:result',
  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
  // Subtitle
  SUBTITLE_SHOW: 'subtitle:show',
  SUBTITLE_HIDE: 'subtitle:hide',
} as const;

// Type definitions for IPC payloads
export interface ASRResult {
  text: string;
  lang: string;
  timestamp: number;
  isFinal: boolean;
}

export interface TranslationResult {
  original: string;
  translated: string;
  sourceLang: string;
  targetLang: string;
}

export interface AppSettings {
  sourceLang: string;
  targetLang: string;
  llmProvider: 'openai' | 'anthropic' | 'deepseek';
  apiKey: string;
  apiBaseUrl?: string;
  subtitleFontSize: number;
  subtitleOpacity: number;
  subtitlePosition: { x: number; y: number };
}

const audioCapture = new AudioCapture();
const asrEngine = new ASREngine();
const vadDetector = new VADDetector();

function broadcast(channel: string, data: unknown): void {
  BrowserWindow.getAllWindows().forEach(win => {
    win.webContents.send(channel, data);
  });
}

export function registerHandlers() {
  // Audio — device enumeration
  ipcMain.handle(IPC.AUDIO_GET_DEVICES, async () => {
    return audioCapture.getMicrophoneDevices();
  });

  ipcMain.handle(IPC.AUDIO_CHECK_PERMISSION, async () => {
    return audioCapture.checkLoopbackPermission();
  });

  ipcMain.handle(IPC.AUDIO_REQUEST_PERMISSION, async () => {
    return audioCapture.requestLoopbackPermission();
  });

  // Audio — capture streaming
  ipcMain.on(IPC.AUDIO_CHUNK, (_event, chunk: ArrayBuffer) => {
    audioCapture.handleAudioChunk(chunk);
  });

  ipcMain.handle(IPC.AUDIO_START_CAPTURE, async (_event, sourceId?: string) => {
    audioCapture.start(sourceId);

    // Start ASR engine if initialized
    if (asrEngine.initialized && !asrEngine.running) {
      try {
        asrEngine.start();
        broadcast(IPC.ASR_STATUS, { status: 'running' });
      } catch (err) {
        console.error('[IPC] Failed to start ASR:', err);
        broadcast(IPC.ASR_STATUS, { status: 'error', message: String(err) });
      }
    } else if (!asrEngine.initialized) {
      broadcast(IPC.ASR_STATUS, { status: 'uninitialized' });
    }
  });

  ipcMain.handle(IPC.AUDIO_STOP_CAPTURE, async () => {
    audioCapture.stop();
    asrEngine.stop();
    broadcast(IPC.ASR_STATUS, { status: 'stopped' });
  });

  // Wire audio chunks through VAD to ASR
  audioCapture.onChunk((chunk: Buffer) => {
    // Convert Int16 PCM Buffer to Float32Array for VAD
    const sampleCount = Math.floor(chunk.length / 2);
    const floats = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      const int16 = chunk.readInt16LE(i * 2);
      floats[i] = int16 / 32768;
    }

    const speech = vadDetector.process(floats);
    if (speech && asrEngine.running) {
      asrEngine.feedAudio(speech);
    }
  });

  // Forward ASR results to renderer
  asrEngine.onResult((result: ASRResult) => {
    broadcast(IPC.ASR_RESULT, result);
  });

  // ASR status query
  ipcMain.handle(IPC.ASR_STATUS, async () => {
    return {
      initialized: asrEngine.initialized,
      running: asrEngine.running,
    };
  });

  // Settings stubs (will be fully wired in Task 10)
  ipcMain.handle(IPC.SETTINGS_GET, async () => ({}));
  ipcMain.handle(IPC.SETTINGS_SET, async (_e, settings) => settings);
}
