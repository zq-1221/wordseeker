import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import type { AppSettings } from '../ipc/handlers';

const DEFAULTS: AppSettings = {
  sourceLang: 'auto',
  targetLang: 'zh',
  llmProvider: 'deepseek',
  apiKey: '',
  apiBaseUrl: '',
  subtitleFontSize: 18,
  subtitleOpacity: 0.9,
  subtitlePosition: { x: 100, y: 100 },
};

export class SettingsStore {
  private filePath: string;
  private cache: AppSettings;

  constructor() {
    const userDataPath = app.getPath('userData');
    this.filePath = path.join(userDataPath, 'wordseeker-settings.json');
    this.cache = this.load();
  }

  getAll(): AppSettings {
    return { ...this.cache };
  }

  get<K extends keyof AppSettings>(key: K): AppSettings[K] {
    return this.cache[key];
  }

  set(partial: Partial<AppSettings>): AppSettings {
    this.cache = { ...this.cache, ...partial };
    this.save();
    return this.getAll();
  }

  private load(): AppSettings {
    try {
      if (fs.existsSync(this.filePath)) {
        const data = fs.readFileSync(this.filePath, 'utf-8');
        return { ...DEFAULTS, ...JSON.parse(data) };
      }
    } catch {
      // Corrupt file — reset to defaults
    }
    return { ...DEFAULTS };
  }

  private save(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.cache, null, 2), 'utf-8');
    } catch (err) {
      console.error('[SettingsStore] Failed to save settings:', err);
    }
  }
}
