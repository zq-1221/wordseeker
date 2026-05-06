import { api } from '../lib/ipc-client';
import type { AppSettings } from '../../electron/ipc/handlers';

const defaults: AppSettings = {
  sourceLang: 'auto',
  targetLang: 'zh',
  llmProvider: 'deepseek',
  apiKey: '',
  apiBaseUrl: '',
  subtitleFontSize: 18,
  subtitleOpacity: 0.9,
  subtitlePosition: { x: 100, y: 100 },
};

export async function getSettings(): Promise<AppSettings> {
  const stored = await api.invoke<AppSettings>('settings:get');
  return { ...defaults, ...stored };
}

export async function setSettings(partial: Partial<AppSettings>): Promise<void> {
  await api.invoke('settings:set', partial);
}
