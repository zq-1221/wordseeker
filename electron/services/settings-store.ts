import { app, safeStorage } from 'electron';
import fs from 'fs';
import path from 'path';
import type { AppSettings } from '../ipc/handlers';

const ENC_PREFIX = 'enc:';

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

  private encryptApiKey(key: string): string {
    if (!key) return '';
    if (!safeStorage.isEncryptionAvailable()) {
      console.warn('[SettingsStore] safeStorage not available, storing API key as plaintext');
      return key;
    }
    const encrypted = safeStorage.encryptString(key);
    return ENC_PREFIX + encrypted.toString('base64');
  }

  private decryptApiKey(stored: string): string {
    if (!stored) return '';
    if (stored.startsWith(ENC_PREFIX)) {
      if (!safeStorage.isEncryptionAvailable()) {
        console.warn('[SettingsStore] safeStorage not available, cannot decrypt API key');
        return '';
      }
      try {
        const buf = Buffer.from(stored.slice(ENC_PREFIX.length), 'base64');
        return safeStorage.decryptString(buf);
      } catch {
        console.warn('[SettingsStore] Failed to decrypt API key, it may be from a different device');
        return '';
      }
    }
    // Legacy plaintext key — migrate to encrypted on next save
    return stored;
  }

  private load(): AppSettings {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        const data = { ...DEFAULTS, ...raw };
        // Decrypt API key on load
        data.apiKey = this.decryptApiKey(data.apiKey || '');
        return data;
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
      const toSave = { ...this.cache, apiKey: this.encryptApiKey(this.cache.apiKey) };
      fs.writeFileSync(this.filePath, JSON.stringify(toSave, null, 2), 'utf-8');
    } catch (err) {
      console.error('[SettingsStore] Failed to save settings:', err);
    }
  }
}
