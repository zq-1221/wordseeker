import { ipcMain } from 'electron';
import { AudioCapture } from '../services/audio-capture';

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
  });

  ipcMain.handle(IPC.AUDIO_STOP_CAPTURE, async () => {
    audioCapture.stop();
  });

  // Settings stubs (will be fully wired in Task 10)
  ipcMain.handle(IPC.SETTINGS_GET, async () => ({}));
  ipcMain.handle(IPC.SETTINGS_SET, async (_e, settings) => settings);
}
