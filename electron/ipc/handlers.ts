import { ipcMain, BrowserWindow, app } from 'electron';
import fs from 'fs';
import path from 'path';
import { AudioCapture } from '../services/audio-capture';
import { ASREngine, VADDetector } from '../services/asr-engine';
import { SentenceDetector } from '../services/sentence-detector';
import { TranslationService } from '../services/translation-svc';
import { SubtitleManager } from '../services/subtitle-manager';
import { SettingsStore } from '../services/settings-store';

// Channel names
export const IPC = {
  // Audio
  AUDIO_GET_DEVICES: 'audio:get-devices',
  AUDIO_START_CAPTURE: 'audio:start-capture',
  AUDIO_STOP_CAPTURE: 'audio:stop-capture',
  AUDIO_CHECK_PERMISSION: 'audio:check-permission',
  AUDIO_REQUEST_PERMISSION: 'audio:request-permission',
  AUDIO_PAUSE: 'audio:pause',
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
  SETTINGS_CHANGED: 'settings:changed',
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
const translationService = new TranslationService();
const settingsStore = new SettingsStore();
const sentenceDetectors = new Map<string, SentenceDetector>();

function getDetector(lang: string): SentenceDetector {
  if (!sentenceDetectors.has(lang)) {
    sentenceDetectors.set(lang, new SentenceDetector());
  }
  return sentenceDetectors.get(lang)!;
}

function broadcast(channel: string, data: unknown): void {
  BrowserWindow.getAllWindows().forEach(win => {
    if (win.isDestroyed()) return;
    win.webContents.send(channel, data);
  });
}

function applyTranslationConfig(): void {
  const settings = settingsStore.getAll();
  if (settings.apiKey) {
    translationService.configure(
      settings.llmProvider,
      settings.apiKey,
      settings.apiBaseUrl || undefined
    );
  }
}

export function registerHandlers(subtitleManager: SubtitleManager) {
  // Apply saved settings on startup
  applyTranslationConfig();
  const savedSettings = settingsStore.getAll();
  subtitleManager.setStyle(savedSettings.subtitleFontSize, savedSettings.subtitleOpacity);
  if (savedSettings.subtitlePosition) {
    subtitleManager.setPosition(savedSettings.subtitlePosition.x, savedSettings.subtitlePosition.y);
  }

  // Initialize ASR engine with default model path
  const modelPath = path.join(app.getAppPath(), 'models', 'ggml-base.bin');
  if (!fs.existsSync(modelPath)) {
    broadcast(IPC.ASR_STATUS, { initialized: false, running: false, error: 'Model not found. Run: npm run download-model' });
  } else {
    asrEngine.initialize(modelPath, savedSettings.sourceLang).then(() => {
      broadcast(IPC.ASR_STATUS, { initialized: true, running: false });
    });
  }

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
  let chunkCount = 0;
  ipcMain.on(IPC.AUDIO_CHUNK, (_event, chunk: ArrayBuffer) => {
    chunkCount++;
    if (chunkCount % 50 === 1) {
      console.log(`[Pipeline] Received ${chunkCount} audio chunks, size=${chunk.byteLength}`);
    }
    audioCapture.handleAudioChunk(chunk);
  });

  ipcMain.handle(IPC.AUDIO_START_CAPTURE, async (_event, sourceId?: string) => {
    audioCapture.start(sourceId);

    if (asrEngine.initialized && !asrEngine.running) {
      try {
        asrEngine.start();
        broadcast(IPC.ASR_STATUS, { initialized: true, running: true });
      } catch (err) {
        console.error('[IPC] Failed to start ASR:', err);
        broadcast(IPC.ASR_STATUS, { initialized: true, running: false, error: String(err) });
      }
    } else if (!asrEngine.initialized) {
      broadcast(IPC.ASR_STATUS, { initialized: false, running: false, error: 'ASR engine not initialized. Check whisper-cli and model.' });
    }
  });

  ipcMain.handle(IPC.AUDIO_STOP_CAPTURE, async () => {
    audioCapture.stop();
    // Flush in-progress speech before resetting VAD
    const pending = vadDetector.flush();
    if (pending && asrEngine.initialized) {
      asrEngine.transcribe(pending);
    }
    asrEngine.stop();
    vadDetector.reset();
    broadcast(IPC.ASR_STATUS, { initialized: asrEngine.initialized, running: false });
  });

  // Wire audio chunks through VAD to ASR
  audioCapture.onChunk((chunk: Buffer) => {
    const sampleCount = Math.floor(chunk.length / 2);
    const floats = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      const int16 = chunk.readInt16LE(i * 2);
      floats[i] = int16 / 32768;
    }

    const speech = vadDetector.process(floats);
    if (speech && asrEngine.running) {
      console.log(`[Pipeline] VAD speech detected, len=${speech.length} samples (${(speech.length/16000).toFixed(1)}s)`);
      asrEngine.transcribe(speech);
    }
  });

  // Wire ASR errors to UI
  asrEngine.onError((message: string) => {
    broadcast(IPC.ASR_STATUS, { initialized: asrEngine.initialized, running: false, error: message });
  });

  // Wire ASR results → Sentence Detection → Translation → Subtitle
  asrEngine.onResult((result: ASRResult) => {
    broadcast(IPC.ASR_RESULT, result);

    if (!result.isFinal) return;

    const settings = settingsStore.getAll();
    const detector = getDetector(result.lang);
    const sentence = detector.addSegment(result.text, true, result.lang);

    if (sentence && settings.apiKey) {
      const sourceLang = settings.sourceLang === 'auto' ? result.lang : settings.sourceLang;
      const targetLang = settings.targetLang;

      translationService.translateStream(sentence, sourceLang, targetLang, (chunk) => {
        broadcast(IPC.TRANSLATION_STREAM, {
          original: sentence,
          translated: chunk,
          sourceLang,
          targetLang,
        });
      }).then((translated) => {
        const translationResult: TranslationResult = {
          original: sentence,
          translated,
          sourceLang,
          targetLang,
        };
        subtitleManager.showResult(translationResult);
        broadcast(IPC.TRANSLATION_RESULT, translationResult);
      }).catch(err => {
        console.error('[Pipeline] Translation error:', err);
      });
    }
  });

  // ASR status query
  ipcMain.handle(IPC.ASR_STATUS, async () => {
    return {
      initialized: asrEngine.initialized,
      running: asrEngine.running,
    };
  });

  // Audio — pause (stop capture without stopping ASR or resetting VAD)
  ipcMain.on(IPC.AUDIO_PAUSE, () => {
    audioCapture.stop();
    broadcast(IPC.ASR_STATUS, { initialized: asrEngine.initialized, running: false });
  });

  // Settings — from renderer (LanguageSelect, etc.)
  ipcMain.on(IPC.SETTINGS_CHANGED, (_event, partial: Partial<AppSettings>) => {
    settingsStore.set(partial);
    if (partial.apiKey || partial.llmProvider || partial.apiBaseUrl !== undefined) {
      applyTranslationConfig();
    }
  });

  // Settings — real persistence
  ipcMain.handle(IPC.SETTINGS_GET, async () => {
    return settingsStore.getAll();
  });

  ipcMain.handle(IPC.SETTINGS_SET, async (_event, partial: Partial<AppSettings>) => {
    const updated = settingsStore.set(partial);

    // Reconfigure services when relevant settings change
    if (partial.apiKey || partial.llmProvider || partial.apiBaseUrl !== undefined) {
      applyTranslationConfig();
    }

    if (partial.subtitleFontSize !== undefined || partial.subtitleOpacity !== undefined) {
      subtitleManager.setStyle(
        updated.subtitleFontSize,
        updated.subtitleOpacity
      );
    }

    if (partial.subtitlePosition) {
      subtitleManager.setPosition(
        partial.subtitlePosition.x,
        partial.subtitlePosition.y
      );
    }

    // Initialize ASR with model path if provided
    if (partial.apiKey && !asrEngine.initialized) {
      const settings = settingsStore.getAll();
      // ASR model path would come from settings in Phase 6
    }

    return updated;
  });
}
