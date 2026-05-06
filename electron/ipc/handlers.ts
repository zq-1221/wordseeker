import { ipcMain } from 'electron';

// Channel names
export const IPC = {
  // Audio
  AUDIO_GET_DEVICES: 'audio:get-devices',
  AUDIO_START_CAPTURE: 'audio:start-capture',
  AUDIO_STOP_CAPTURE: 'audio:stop-capture',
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

export function registerHandlers() {
  // Stubs — will be filled in later tasks
  ipcMain.handle(IPC.AUDIO_GET_DEVICES, async () => []);
  ipcMain.handle(IPC.SETTINGS_GET, async () => ({}));
  ipcMain.handle(IPC.SETTINGS_SET, async (_e, settings) => settings);
}
