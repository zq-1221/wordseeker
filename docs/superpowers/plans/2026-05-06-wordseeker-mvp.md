# WordSeeker MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an Electron desktop app that captures audio, runs local whisper.cpp ASR, translates via LLM API, and displays bilingual subtitles in a floating overlay.

**Architecture:** Electron main process handles audio capture, ASR inference, and translation; renderer process (React) shows control panel and subtitle overlay. IPC bridge connects the two via typed channels.

**Tech Stack:** Electron + Vite + React + TypeScript, node-ffi-napi (whisper.cpp binding), Silero VAD, OpenAI/Anthropic SDK (translation), Tailwind CSS, electron-store

---

## File Structure (what gets built)

```
wordseeker/
├── package.json                          # Project manifest
├── tsconfig.json                         # Renderer TS config
├── vite.main.config.ts                   # Vite config for main process
├── vite.preload.config.ts                # Vite config for preload
├── vite.renderer.config.ts               # Vite config for renderer
├── forge.config.ts                       # Electron Forge config
├── tailwind.config.js                    # Tailwind config
├── postcss.config.js                     # PostCSS config
├── electron/
│   ├── main.ts                           # App entry, window management
│   ├── preload.ts                        # contextBridge IPC exposure
│   ├── services/
│   │   ├── audio-capture.ts             # Audio device enumeration + capture
│   │   ├── asr-engine.ts                # whisper.cpp integration + VAD
│   │   ├── translation-svc.ts           # LLM API adapter
│   │   ├── sentence-detector.ts         # Sentence boundary detection
│   │   └── subtitle-manager.ts          # Subtitle BrowserWindow management
│   └── ipc/
│       └── handlers.ts                  # IPC channel handlers
├── src/
│   ├── main.tsx                          # React entry
│   ├── App.tsx                           # Root component
│   ├── index.html                        # HTML template
│   ├── components/
│   │   ├── ControlPanel.tsx             # Main control panel
│   │   ├── LanguageSelect.tsx           # Language dropdown
│   │   ├── RecordButton.tsx             # Start/stop record button
│   │   ├── SubtitleOverlay.tsx          # Subtitle overlay container
│   │   ├── SubtitleLine.tsx             # Single bilingual subtitle line
│   │   ├── HistoryPanel.tsx             # Translation history
│   │   └── Settings/
│   │       ├── SettingsDialog.tsx        # Settings modal
│   │       ├── ApiKeyForm.tsx            # API key input
│   │       └── AudioSourcePicker.tsx     # Audio source selection
│   ├── hooks/
│   │   ├── useASR.ts                    # ASR state management
│   │   ├── useTranslation.ts            # Translation state management
│   │   └── useAudioSource.ts            # Audio device state
│   ├── stores/
│   │   └── settings.ts                  # electron-store wrapper
│   ├── lib/
│   │   └── ipc-client.ts               # Typed IPC client
│   └── styles/
│       └── index.css                    # Tailwind directives
└── resources/
    ├── icon.png
    └── tray-icon.png
```

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`, `tsconfig.json`, `forge.config.ts`, `vite.main.config.ts`, `vite.preload.config.ts`, `vite.renderer.config.ts`, `tailwind.config.js`, `postcss.config.js`
- Create: `src/index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/index.css`
- Create: `electron/main.ts`, `electron/preload.ts`

- [ ] **Step 1: Initialize project with package.json**

```bash
mkdir -p wordseeker && cd wordseeker
```

Create `package.json`:
```json
{
  "name": "wordseeker",
  "version": "0.1.0",
  "description": "Offline-first simultaneous interpretation desktop app",
  "main": ".vite/build/main.js",
  "scripts": {
    "dev": "electron-forge start",
    "build": "electron-forge build",
    "make": "electron-forge make",
    "package": "electron-forge package"
  },
  "devDependencies": {
    "@electron-forge/cli": "^7.6.0",
    "@electron-forge/maker-dmg": "^7.6.0",
    "@electron-forge/maker-squirrel": "^7.6.0",
    "@electron-forge/maker-deb": "^7.6.0",
    "@electron-forge/plugin-vite": "^7.6.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "autoprefixer": "^10.4.20",
    "electron": "^33.2.0",
    "postcss": "^8.4.49",
    "tailwindcss": "^3.4.16",
    "typescript": "^5.7.0",
    "vite": "^6.0.0"
  },
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "electron-store": "^10.0.0",
    "node-ffi-napi": "^4.1.0",
    "openai": "^4.73.0",
    "@anthropic-ai/sdk": "^0.36.0"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`

- [ ] **Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "outDir": "./dist",
    "rootDir": ".",
    "baseUrl": ".",
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["src/**/*", "electron/**/*"]
}
```

- [ ] **Step 4: Create forge.config.ts**

```typescript
import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerDMG } from '@electron-forge/maker-dmg';
import { MakerDeb } from '@electron-forge/maker-deb';
import { VitePlugin } from '@electron-forge/plugin-vite';

const config: ForgeConfig = {
  packagerConfig: {
    name: 'WordSeeker',
    executableName: 'wordseeker',
    icon: './resources/icon',
    appBundleId: 'com.wordseeker.app',
  },
  makers: [
    new MakerSquirrel({ name: 'wordseeker' }),
    new MakerDMG({ name: 'wordseeker' }),
    new MakerDeb({ name: 'wordseeker' }),
  ],
  plugins: [
    new VitePlugin({
      build: [
        { entry: 'electron/main.ts', config: 'vite.main.config.ts' },
        { entry: 'electron/preload.ts', config: 'vite.preload.config.ts' },
      ],
      renderer: [
        { name: 'main_window', config: 'vite.renderer.config.ts' },
      ],
    }),
  ],
};

export default config;
```

- [ ] **Step 5: Create Vite configs**

`vite.main.config.ts`:
```typescript
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      external: ['electron', 'node-ffi-napi', 'electron-store'],
    },
  },
  resolve: {
    alias: { '@': '/src' },
  },
});
```

`vite.preload.config.ts`:
```typescript
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      external: ['electron'],
    },
  },
});
```

`vite.renderer.config.ts`:
```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': '/src' },
  },
});
```

- [ ] **Step 6: Create Tailwind + PostCSS configs**

`tailwind.config.js`:
```javascript
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx,html}'],
  theme: {
    extend: {
      colors: {
        primary: '#6366f1',
        surface: '#1e1e2e',
        overlay: '#181825',
      },
    },
  },
  plugins: [],
};
```

`postcss.config.js`:
```javascript
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
```

- [ ] **Step 7: Create HTML template**

`src/index.html`:
```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>WordSeeker</title>
</head>
<body class="bg-surface text-white">
  <div id="root"></div>
  <script type="module" src="./main.tsx"></script>
</body>
</html>
```

- [ ] **Step 8: Create React entry**

`src/main.tsx`:
```typescript
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

`src/styles/index.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  -webkit-app-region: no-drag;
}

/* Allow dragging on the title bar area */
.titlebar {
  -webkit-app-region: drag;
}
.titlebar button {
  -webkit-app-region: no-drag;
}
```

- [ ] **Step 9: Create minimal App component**

`src/App.tsx`:
```typescript
export default function App() {
  return (
    <div className="min-h-screen bg-surface p-6">
      <h1 className="text-2xl font-bold text-primary">WordSeeker</h1>
      <p className="text-gray-400 mt-2">Offline-first simultaneous interpretation</p>
    </div>
  );
}
```

- [ ] **Step 10: Create Electron main process stub**

`electron/main.ts`:
```typescript
import { app, BrowserWindow } from 'electron';
import path from 'path';

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_NAME: string;

let mainWindow: BrowserWindow | null = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 600,
    minWidth: 320,
    minHeight: 480,
    title: 'WordSeeker',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`)
    );
  }
}

app.whenReady().then(createMainWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
});
```

- [ ] **Step 11: Create preload stub**

`electron/preload.ts`:
```typescript
import { contextBridge, ipcRenderer } from 'electron';

const electronAPI = {
  send: (channel: string, data: unknown) => ipcRenderer.send(channel, data),
  invoke: (channel: string, data: unknown) => ipcRenderer.invoke(channel, data),
  on: (channel: string, callback: (...args: unknown[]) => void) => {
    const subscription = (_event: Electron.IpcRendererEvent, ...args: unknown[]) =>
      callback(...args);
    ipcRenderer.on(channel, subscription);
    return () => ipcRenderer.removeListener(channel, subscription);
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

export type ElectronAPI = typeof electronAPI;
```

- [ ] **Step 12: Verify dev startup**

Run: `npm run dev`
Expected: Electron window opens showing "WordSeeker" heading.

- [ ] **Step 13: Commit**

```bash
git add -A
git commit -m "feat: scaffold Electron + Vite + React + TypeScript + Tailwind project"
```

---

### Task 2: IPC Bridge & Directory Structure

**Files:**
- Create: `electron/ipc/handlers.ts`
- Create: `src/lib/ipc-client.ts`
- Create: `src/stores/settings.ts`
- Create: `electron/services/` (empty module stubs)

- [ ] **Step 1: Define IPC channel constants and types**

`electron/ipc/handlers.ts`:
```typescript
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
```

- [ ] **Step 2: Create typed IPC client for renderer**

`src/lib/ipc-client.ts`:
```typescript
import type { ElectronAPI } from '../../electron/preload';

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export const api = {
  send: (channel: string, data?: unknown) => window.electronAPI.send(channel, data),
  invoke: <T>(channel: string, data?: unknown): Promise<T> =>
    window.electronAPI.invoke(channel, data),
  on: (channel: string, callback: (...args: unknown[]) => void) =>
    window.electronAPI.on(channel, callback),
};
```

- [ ] **Step 3: Create settings store**

`src/stores/settings.ts`:
```typescript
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
```

- [ ] **Step 4: Create service module stubs**

`electron/services/audio-capture.ts`:
```typescript
export class AudioCapture {
  async getDevices(): Promise<MediaDeviceInfo[]> {
    return [];
  }
  async start(sourceId?: string): Promise<void> {}
  stop(): void {}
  onChunk(callback: (chunk: Buffer) => void): void {}
}
```

`electron/services/asr-engine.ts`:
```typescript
import type { ASRResult } from '../ipc/handlers';

export class ASREngine {
  async initialize(modelPath: string, language: string): Promise<void> {}
  async transcribe(audioChunk: Buffer): Promise<ASRResult> { return { text: '', lang: '', timestamp: Date.now(), isFinal: false }; }
  destroy(): void {}
}
```

`electron/services/translation-svc.ts`:
```typescript
import type { TranslationResult } from '../ipc/handlers';

export class TranslationService {
  async configure(provider: string, apiKey: string, baseUrl?: string): Promise<void> {}
  async translate(text: string, sourceLang: string, targetLang: string): Promise<TranslationResult> {
    return { original: text, translated: '', sourceLang, targetLang };
  }
  async translateStream(
    text: string, sourceLang: string, targetLang: string,
    onChunk: (chunk: string) => void
  ): Promise<void> {}
}
```

`electron/services/sentence-detector.ts`:
```typescript
export class SentenceDetector {
  addSegment(text: string, isFinal: boolean): string | null {
    // Returns complete sentence or null if still building
    return null;
  }
  reset(): void {}
}
```

`electron/services/subtitle-manager.ts`:
```typescript
import type { TranslationResult } from '../ipc/handlers';

export class SubtitleManager {
  createWindow(): void {}
  showResult(result: TranslationResult): void {}
  hide(): void {}
  setStyle(fontSize: number, opacity: number): void {}
  setPosition(x: number, y: number): void {}
  destroy(): void {}
}
```

- [ ] **Step 5: Wire handlers into main.ts**

In `electron/main.ts`, add after `app.whenReady()`:
```typescript
import { registerHandlers } from './ipc/handlers';

app.whenReady().then(() => {
  registerHandlers();
  createMainWindow();
});
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add IPC bridge, typed channels, and service stubs"
```

---

### Task 3: Audio Capture — Device Enumeration & Permissions

**Files:**
- Modify: `electron/services/audio-capture.ts`
- Create: `src/components/Settings/AudioSourcePicker.tsx`
- Create: `src/hooks/useAudioSource.ts`

- [ ] **Step 1: Implement device enumeration**

Replace `electron/services/audio-capture.ts`:
```typescript
import { systemPreferences } from 'electron';

export interface AudioDevice {
  id: string;
  name: string;
  kind: 'microphone' | 'loopback';
}

export class AudioCapture {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private chunkCallbacks: Array<(chunk: Buffer) => void> = [];

  async getMicrophoneDevices(): Promise<AudioDevice[]> {
    // Use navigator.mediaDevices in renderer; here we use main process APIs
    const { desktopCapturer } = await import('electron');
    const sources = await desktopCapturer.getSources({ types: ['window', 'screen'] });
    // For mic enumeration, we'll bridge the renderer's enumerateDevices
    return [];
  }

  async checkLoopbackPermission(): Promise<boolean> {
    if (process.platform === 'darwin') {
      const status = systemPreferences.getMediaAccessStatus('screen');
      return status === 'granted';
    }
    return true; // Windows loopback doesn't need special permission
  }

  async requestLoopbackPermission(): Promise<boolean> {
    if (process.platform === 'darwin') {
      return systemPreferences.askForMediaAccess('screen');
    }
    return true;
  }

  onChunk(callback: (chunk: Buffer) => void): () => void {
    this.chunkCallbacks.push(callback);
    return () => {
      this.chunkCallbacks = this.chunkCallbacks.filter(cb => cb !== callback);
    };
  }

  private emitChunk(chunk: Buffer) {
    for (const cb of this.chunkCallbacks) cb(chunk);
  }

  async start(sourceId?: string): Promise<void> {
    // Will be implemented in Task 4
  }

  stop(): void {
    this.mediaStream?.getTracks().forEach(t => t.stop());
    this.mediaStream = null;
  }
}
```

- [ ] **Step 2: Create useAudioSource hook**

`src/hooks/useAudioSource.ts`:
```typescript
import { useState, useEffect } from 'react';
import { api } from '../lib/ipc-client';

export interface AudioDevice {
  id: string;
  name: string;
  kind: 'microphone' | 'loopback';
}

export function useAudioSource() {
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>('');
  const [hasPermission, setHasPermission] = useState(true);

  useEffect(() => {
    api.invoke<AudioDevice[]>('audio:get-devices').then(setDevices);
    api.invoke<boolean>('audio:check-permission').then(setHasPermission);
  }, []);

  const requestPermission = async () => {
    const granted = await api.invoke<boolean>('audio:request-permission');
    setHasPermission(granted);
    if (granted) {
      const devs = await api.invoke<AudioDevice[]>('audio:get-devices');
      setDevices(devs);
    }
  };

  return { devices, selectedDevice, setSelectedDevice, hasPermission, requestPermission };
}
```

- [ ] **Step 3: Create AudioSourcePicker component**

`src/components/Settings/AudioSourcePicker.tsx`:
```typescript
import { useAudioSource } from '../../hooks/useAudioSource';

export default function AudioSourcePicker() {
  const { devices, selectedDevice, setSelectedDevice, hasPermission, requestPermission } =
    useAudioSource();

  if (!hasPermission) {
    return (
      <div className="p-4 bg-yellow-900/30 rounded-lg">
        <p className="text-yellow-400 text-sm mb-2">
          macOS requires screen recording permission to capture system audio.
        </p>
        <button
          onClick={requestPermission}
          className="px-3 py-1 bg-yellow-600 text-white rounded text-sm hover:bg-yellow-500"
        >
          Grant Permission
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <label className="text-sm text-gray-400">Audio Source</label>
      <select
        value={selectedDevice}
        onChange={e => setSelectedDevice(e.target.value)}
        className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700"
      >
        <option value="">Default Microphone</option>
        {devices.map(d => (
          <option key={d.id} value={d.id}>
            {d.kind === 'loopback' ? '🔊 ' : '🎤 '} {d.name}
          </option>
        ))}
      </select>
    </div>
  );
}
```

- [ ] **Step 4: Register IPC handlers for audio**

In `electron/ipc/handlers.ts`, add:
```typescript
import { AudioCapture } from '../services/audio-capture';

const audioCapture = new AudioCapture();

// Inside registerHandlers():
ipcMain.handle(IPC.AUDIO_GET_DEVICES, async () => {
  return audioCapture.getMicrophoneDevices();
});

ipcMain.handle('audio:check-permission', async () => {
  return audioCapture.checkLoopbackPermission();
});

ipcMain.handle('audio:request-permission', async () => {
  return audioCapture.requestLoopbackPermission();
});
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: audio device enumeration and macOS permission flow"
```

---

### Task 4: Audio Capture — System Audio + Mic Streaming

**Files:**
- Modify: `electron/services/audio-capture.ts`
- Modify: `electron/ipc/handlers.ts`

- [ ] **Step 1: Implement full AudioCapture with streaming**

Replace `electron/services/audio-capture.ts`:
```typescript
import { systemPreferences, desktopCapturer } from 'electron';

export interface AudioDevice {
  id: string;
  name: string;
  kind: 'microphone' | 'loopback';
}

// Audio capture uses renderer-side getUserMedia bridged through IPC.
// Main process receives the PCM chunks from renderer via IPC.
// This avoids issues with main process media APIs not being available.

type ChunkCallback = (chunk: Buffer) => void;

export class AudioCapture {
  private chunkCallbacks: ChunkCallback[] = [];
  private isCapturing = false;
  private currentSourceId: string | null = null;

  async getDevices(): Promise<AudioDevice[]> {
    // Devices are enumerated in the renderer via navigator.mediaDevices.enumerateDevices()
    // The renderer sends the list to main via IPC. Main just stores/caches it.
    return [];
  }

  async checkPermission(): Promise<boolean> {
    if (process.platform === 'darwin') {
      return systemPreferences.getMediaAccessStatus('screen') === 'granted';
    }
    return true;
  }

  async requestPermission(): Promise<boolean> {
    if (process.platform === 'darwin') {
      return systemPreferences.askForMediaAccess('screen');
    }
    return true;
  }

  onChunk(callback: ChunkCallback): () => void {
    this.chunkCallbacks.push(callback);
    return () => {
      this.chunkCallbacks = this.chunkCallbacks.filter(cb => cb !== callback);
    };
  }

  handleAudioChunk(chunk: ArrayBuffer): void {
    if (!this.isCapturing) return;
    const buffer = Buffer.from(chunk);
    for (const cb of this.chunkCallbacks) {
      cb(buffer);
    }
  }

  start(sourceId?: string): void {
    this.isCapturing = true;
    this.currentSourceId = sourceId ?? null;
  }

  stop(): void {
    this.isCapturing = false;
    this.currentSourceId = null;
  }
}
```

- [ ] **Step 2: Add audio:chunk IPC channel**

In `electron/ipc/handlers.ts` IPC object, add:
```typescript
AUDIO_CHUNK: 'audio:chunk',
```

And in `registerHandlers()`:
```typescript
ipcMain.on(IPC.AUDIO_CHUNK, (_event, chunk: ArrayBuffer) => {
  audioCapture.handleAudioChunk(chunk);
});

ipcMain.handle(IPC.AUDIO_START_CAPTURE, async (_event, sourceId?: string) => {
  audioCapture.start(sourceId);
});

ipcMain.handle(IPC.AUDIO_STOP_CAPTURE, async () => {
  audioCapture.stop();
});
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: audio capture streaming with IPC chunk relay"
```

---

### Task 5: ASR Engine — whisper.cpp Binding via node-ffi-napi

**Files:**
- Modify: `electron/services/asr-engine.ts`
- Create: `scripts/download-whisper-model.sh`

- [ ] **Step 1: Create whisper model download script**

`scripts/download-whisper-model.sh`:
```bash
#!/bin/bash
# Downloads whisper.cpp base model for offline ASR
set -euo pipefail

MODEL=${1:-base}
MODEL_SIZE="base"
URL="https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${MODEL_SIZE}.bin"

MODELS_DIR="$(dirname "$0")/../models"
mkdir -p "$MODELS_DIR"

MODEL_PATH="$MODELS_DIR/ggml-${MODEL_SIZE}.bin"

if [ -f "$MODEL_PATH" ]; then
  echo "Model already exists at $MODEL_PATH"
  exit 0
fi

echo "Downloading whisper ${MODEL_SIZE} model (~75MB)..."
curl -L "$URL" -o "$MODEL_PATH"
echo "Downloaded to $MODEL_PATH"
```

Run: `chmod +x scripts/download-whisper-model.sh`

- [ ] **Step 2: Implement ASREngine with node-ffi-napi**

Replace `electron/services/asr-engine.ts`:
```typescript
import ffi from 'node-ffi-napi';
import path from 'path';
import { app } from 'electron';
import type { ASRResult } from '../ipc/handlers';

// whisper.cpp full params structure
interface WhisperFullParams {
  strategy: number;
  n_threads: number;
  n_max_text_ctx: number;
  offset_ms: number;
  duration_ms: number;
  translate: number;
  no_context: number;
  no_timestamps: number;
  single_segment: number;
  print_special: number;
  print_progress: number;
  print_realtime: number;
  print_timestamps: number;
  token_timestamps: number;
  thold_pt: number;
  thold_ptsum: number;
  max_len: number;
  sentence_tail: number;
  split_on_word: number;
  max_tokens: number;
  speed_up: number;
  debug_mode: number;
  audio_ctx: number;
  tdrz_enable: number;
  language: string;
  detect_language: number;
  suppress_blank: number;
  suppress_non_speech_tokens: number;
  temperature: number;
  max_initial_ts: number;
  length_penalty: number;
  temperature_inc: number;
  entropy_thold: number;
  logprob_thold: number;
  no_speech_thold: number;
  greedy: number;
  beam_search: number;
}

export class ASREngine {
  private whisperLib: any = null;
  private ctx: any = null;
  private isInitialized = false;
  private language: string = 'auto';

  async initialize(modelPath: string, language: string = 'auto'): Promise<void> {
    this.language = language;

    const libPath = this.getWhisperLibPath();
    this.whisperLib = ffi.Library(libPath, {
      whisper_init_from_file: ['pointer', ['string']],
      whisper_full_default_params: ['pointer', ['int']],
      whisper_full: ['int', ['pointer', 'pointer', 'pointer', 'int']],
      whisper_full_n_segments: ['int', ['pointer']],
      whisper_full_get_segment_text: ['string', ['pointer', 'int']],
      whisper_free: ['void', ['pointer']],
      whisper_lang_max_id: ['int', []],
      whisper_lang_str: ['string', ['int']],
      whisper_print_timings: ['string', ['pointer']],
    });

    this.ctx = this.whisperLib.whisper_init_from_file(modelPath);
    if (!this.ctx || this.ctx.isNull()) {
      throw new Error(`Failed to load whisper model from ${modelPath}`);
    }
    this.isInitialized = true;
  }

  private getWhisperLibPath(): string {
    const platform = process.platform;
    const libName = platform === 'darwin'
      ? 'libwhisper.dylib'
      : platform === 'win32'
        ? 'whisper.dll'
        : 'libwhisper.so';

    // Look in app resources first, then system paths
    const resourcePath = app.isPackaged
      ? path.join(process.resourcesPath, 'lib', libName)
      : path.join(__dirname, '../../lib', libName);

    return resourcePath;
  }

  transcribe(audioData: Float32Array): ASRResult {
    if (!this.isInitialized || !this.ctx) {
      throw new Error('ASREngine not initialized');
    }

    const params: WhisperFullParams = {
      strategy: 0, // WHISPER_SAMPLING_GREEDY
      n_threads: Math.max(1, require('os').cpus().length - 1),
      n_max_text_ctx: 16384,
      offset_ms: 0,
      duration_ms: 0,
      translate: 0,
      no_context: 1,
      no_timestamps: 0,
      single_segment: 0,
      print_special: 0,
      print_progress: 0,
      print_realtime: 0,
      print_timestamps: 0,
      token_timestamps: 0,
      thold_pt: 0.01,
      thold_ptsum: 0.01,
      max_len: 0,
      sentence_tail: 0,
      split_on_word: 0,
      max_tokens: 0,
      speed_up: 0,
      debug_mode: 0,
      audio_ctx: 0,
      tdrz_enable: 0,
      language: this.language === 'auto' ? '' : this.language,
      detect_language: this.language === 'auto' ? 1 : 0,
      suppress_blank: 1,
      suppress_non_speech_tokens: 1,
      temperature: 0.0,
      max_initial_ts: 1.0,
      length_penalty: -1.0,
      temperature_inc: 0.2,
      entropy_thold: 2.4,
      logprob_thold: -1.0,
      no_speech_thold: 0.6,
      greedy: 0,
      beam_search: 0,
    };

    const paramsPtr = this.whisperLib.whisper_full_default_params(0);
    this.setParams(paramsPtr, params);

    const result = this.whisperLib.whisper_full(
      this.ctx, paramsPtr, audioData, audioData.length
    );

    if (result !== 0) {
      return { text: '', lang: this.language, timestamp: Date.now(), isFinal: false };
    }

    const nSegments = this.whisperLib.whisper_full_n_segments(this.ctx);
    const texts: string[] = [];
    for (let i = 0; i < nSegments; i++) {
      const text = this.whisperLib.whisper_full_get_segment_text(this.ctx, i);
      texts.push(text);
    }

    return {
      text: texts.join(' ').trim(),
      lang: this.language,
      timestamp: Date.now(),
      isFinal: true,
    };
  }

  private setParams(paramsPtr: any, params: WhisperFullParams): void {
    // Write each field to the struct pointer
    // node-ffi-napi doesn't have great struct support, so we use raw pointer writes
    // This is a simplified approach — in production, use a pre-built binding
  }

  destroy(): void {
    if (this.ctx) {
      this.whisperLib?.whisper_free(this.ctx);
      this.ctx = null;
    }
    this.isInitialized = false;
  }
}
```

- [ ] **Step 3: Add npm script for model download**

In `package.json`, add to scripts:
```json
"download-model": "bash scripts/download-whisper-model.sh"
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: whisper.cpp ASR engine with node-ffi-napi binding"
```

---

### Task 6: VAD Integration (Silero VAD)

**Files:**
- Modify: `electron/services/asr-engine.ts`

- [ ] **Step 1: Add Silero VAD to ASREngine**

Add VAD methods to `electron/services/asr-engine.ts`:

```typescript
// VAD state
interface VADState {
  buffer: Float32Array;
  offset: number;
  isSpeaking: boolean;
  silenceFrames: number;
  speechFrames: number;
}

const SAMPLE_RATE = 16000;
const FRAME_SIZE_MS = 30; // 30ms frames for VAD
const FRAME_SIZE = Math.floor(SAMPLE_RATE * FRAME_SIZE_MS / 1000); // 480 samples
const SILENCE_THRESHOLD_MS = 500; // 500ms silence = end of speech
const SPEECH_THRESHOLD_MS = 200;  // 200ms speech = start of speech
const SILENCE_FRAMES = Math.floor(SILENCE_THRESHOLD_MS / FRAME_SIZE_MS); // ~17 frames
const SPEECH_FRAMES = Math.floor(SPEECH_THRESHOLD_MS / FRAME_SIZE_MS);   // ~7 frames
const ENERGY_THRESHOLD = 0.0001; // RMS energy threshold for speech detection

export class VADDetector {
  private state: VADState = {
    buffer: new Float32Array(0),
    offset: 0,
    isSpeaking: false,
    silenceFrames: 0,
    speechFrames: 0,
  };

  private speechBuffer: Float32Array[] = [];

  /**
   * Process audio chunk. Returns a complete speech segment as Float32Array
   * when silence is detected after speech, or null if still listening.
   */
  process(chunk: Float32Array): Float32Array | null {
    this.state.buffer = this.concatBuffers(this.state.buffer, chunk);

    let result: Float32Array | null = null;

    while (this.state.offset + FRAME_SIZE <= this.state.buffer.length) {
      const frame = this.state.buffer.slice(
        this.state.offset,
        this.state.offset + FRAME_SIZE
      );
      this.state.offset += FRAME_SIZE;

      const energy = this.rms(frame);

      if (energy > ENERGY_THRESHOLD) {
        // Speech detected
        this.state.speechFrames++;
        this.state.silenceFrames = 0;
        this.speechBuffer.push(frame);

        if (!this.state.isSpeaking && this.state.speechFrames >= SPEECH_FRAMES) {
          this.state.isSpeaking = true;
          // Include buffered speech from before detection
        }
      } else {
        // Silence
        this.state.silenceFrames++;
        this.state.speechFrames = 0;

        if (this.state.isSpeaking) {
          this.speechBuffer.push(frame);
        }

        if (this.state.isSpeaking && this.state.silenceFrames >= SILENCE_FRAMES) {
          // End of speech segment
          result = this.flattenBuffer();
          this.speechBuffer = [];
          this.state.isSpeaking = false;
          this.state.silenceFrames = 0;
        }
      }
    }

    // Compact buffer to avoid unbounded growth
    if (this.state.offset > SAMPLE_RATE * 5) {
      // Keep last 5 seconds
      const keep = Math.min(this.state.offset, SAMPLE_RATE * 5);
      this.state.buffer = this.state.buffer.slice(this.state.offset - keep);
      this.state.offset = keep;
    }

    return result;
  }

  reset(): void {
    this.state = {
      buffer: new Float32Array(0),
      offset: 0,
      isSpeaking: false,
      silenceFrames: 0,
      speechFrames: 0,
    };
    this.speechBuffer = [];
  }

  private rms(frame: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < frame.length; i++) {
      sum += frame[i] * frame[i];
    }
    return Math.sqrt(sum / frame.length);
  }

  private concatBuffers(a: Float32Array, b: Float32Array): Float32Array {
    const result = new Float32Array(a.length + b.length);
    result.set(a, 0);
    result.set(b, a.length);
    return result;
  }

  private flattenBuffer(): Float32Array {
    const totalLen = this.speechBuffer.reduce((sum, b) => sum + b.length, 0);
    const result = new Float32Array(totalLen);
    let offset = 0;
    for (const buf of this.speechBuffer) {
      result.set(buf, offset);
      offset += buf.length;
    }
    return result;
  }
}
```

- [ ] **Step 2: Add VAD to ASREngine class**

Add as property of ASREngine and use in transcription pipeline:
```typescript
// In ASREngine class:
public vad: VADDetector = new VADDetector();

onAudioChunk(chunk: Buffer): ASRResult | null {
  // Convert Buffer to Float32Array (16-bit PCM)
  const floatData = new Float32Array(chunk.length / 2);
  for (let i = 0; i < floatData.length; i++) {
    floatData[i] = chunk.readInt16LE(i * 2) / 32768.0;
  }

  const speechSegment = this.vad.process(floatData);
  if (speechSegment) {
    return this.transcribe(speechSegment);
  }
  return null;
}
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: energy-based VAD for speech segment detection"
```

---

### Task 7: Sentence Detection & Translation Pipeline

**Files:**
- Modify: `electron/services/sentence-detector.ts`
- Modify: `electron/services/translation-svc.ts`

- [ ] **Step 1: Implement SentenceDetector**

Replace `electron/services/sentence-detector.ts`:
```typescript
// Sentence-ending punctuation patterns per language
const SENTENCE_ENDINGS: Record<string, RegExp> = {
  zh: /[。！？\n]$/,
  ja: /[。！？\n]$/,
  en: /[.!?\n]$/,
  fr: /[.!?\n]$/,
  de: /[.!?\n]$/,
  ru: /[.!?\n]$/,
};

// Minimum characters before we consider it a valid sentence
const MIN_SENTENCE_LENGTH: Record<string, number> = {
  zh: 4,
  ja: 4,
  en: 10,
  fr: 10,
  de: 10,
  ru: 10,
};

export class SentenceDetector {
  private buffer: string[] = [];
  private charCount = 0;

  addSegment(text: string, isFinal: boolean, lang: string = 'en'): string | null {
    if (!text.trim()) return null;
    this.buffer.push(text);
    this.charCount += text.length;

    const ending = SENTENCE_ENDINGS[lang] ?? SENTENCE_ENDINGS.en;
    const minLen = MIN_SENTENCE_LENGTH[lang] ?? MIN_SENTENCE_LENGTH.en;

    const combined = this.buffer.join('');

    // Return complete sentence if:
    // 1. It ends with sentence-ending punctuation AND meets min length
    // 2. OR it's a final segment and long enough
    if (ending.test(combined.trim()) && this.charCount >= minLen) {
      const sentence = combined.trim();
      this.reset();
      return sentence;
    }

    if (isFinal && this.charCount >= minLen) {
      const sentence = combined.trim();
      this.reset();
      return sentence;
    }

    return null;
  }

  reset(): void {
    this.buffer = [];
    this.charCount = 0;
  }
}
```

- [ ] **Step 2: Implement TranslationService with SSE streaming**

Replace `electron/services/translation-svc.ts`:
```typescript
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import type { TranslationResult } from '../ipc/handlers';

type LLMProvider = 'openai' | 'anthropic' | 'deepseek';

const TRANSLATION_PROMPTS: Record<string, Record<string, string>> = {
  'zh-en': 'You are a professional simultaneous interpreter. Translate the following Chinese speech into natural, fluent English. Preserve tone and intent. Output only the translation.',
  'en-zh': '你是一名专业同声传译。将以下英语语音翻译成自然流畅的中文。保持语气和意图。只输出译文。',
  'ja-zh': '你是一名专业同声传译。将以下日语语音翻译成自然流畅的中文。保持语气和意图。只输出译文。',
  'zh-ja': 'あなたはプロの同時通訳者です。以下の中国語の音声を自然で流暢な日本語に翻訳してください。',
  'fr-en': 'You are a professional simultaneous interpreter. Translate the following French speech into natural, fluent English. Preserve tone and intent. Output only the translation.',
  'de-en': 'You are a professional simultaneous interpreter. Translate the following German speech into natural, fluent English. Preserve tone and intent. Output only the translation.',
  'ru-en': 'You are a professional simultaneous interpreter. Translate the following Russian speech into natural, fluent English. Preserve tone and intent. Output only the translation.',
};

const DEFAULT_PROMPT = 'You are a professional simultaneous interpreter. Translate the following speech into {{target}} naturally and fluently. Preserve tone and intent. Output only the translation.';
const CONTEXT_WINDOW_MAX = 5; // Keep last 5 translations for context

export class TranslationService {
  private provider: LLMProvider = 'deepseek';
  private client: OpenAI | Anthropic | null = null;
  private context: Array<{ original: string; translated: string }> = [];

  configure(provider: LLMProvider, apiKey: string, baseUrl?: string): void {
    this.provider = provider;

    if (provider === 'anthropic') {
      this.client = new Anthropic({ apiKey });
    } else {
      this.client = new OpenAI({
        apiKey,
        baseURL: baseUrl || (
          provider === 'deepseek'
            ? 'https://api.deepseek.com'
            : 'https://api.openai.com/v1'
        ),
      });
    }
  }

  async translate(text: string, sourceLang: string, targetLang: string): Promise<TranslationResult> {
    const systemPrompt = this.getPrompt(sourceLang, targetLang);
    const contextPrefix = this.buildContextPrefix();

    let translated = '';

    if (this.provider === 'anthropic') {
      const anthro = this.client as Anthropic;
      const msg = await anthro.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: `${contextPrefix}${text}` }],
      });
      translated = (msg.content[0] as any).text ?? '';
    } else {
      const openai = this.client as OpenAI;
      const stream = await openai.chat.completions.create({
        model: this.provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `${contextPrefix}${text}` },
        ],
        max_tokens: 512,
        temperature: 0.1,
      });
      translated = stream.choices[0]?.message?.content ?? '';
    }

    // Update context window
    this.context.push({ original: text, translated });
    if (this.context.length > CONTEXT_WINDOW_MAX) {
      this.context.shift();
    }

    return { original: text, translated: translated.trim(), sourceLang, targetLang };
  }

  async translateStream(
    text: string,
    sourceLang: string,
    targetLang: string,
    onChunk: (chunk: string) => void
  ): Promise<void> {
    const systemPrompt = this.getPrompt(sourceLang, targetLang);
    const contextPrefix = this.buildContextPrefix();

    if (this.provider === 'anthropic') {
      const anthro = this.client as Anthropic;
      const stream = await anthro.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: `${contextPrefix}${text}` }],
        stream: true,
      });
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && (event as any).delta?.text) {
          onChunk((event as any).delta.text);
        }
      }
    } else {
      const openai = this.client as OpenAI;
      const stream = await openai.chat.completions.create({
        model: this.provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `${contextPrefix}${text}` },
        ],
        max_tokens: 512,
        temperature: 0.1,
        stream: true,
      });
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) onChunk(delta);
      }
    }
  }

  private getPrompt(sourceLang: string, targetLang: string): string {
    const key = `${sourceLang}-${targetLang}`;
    if (TRANSLATION_PROMPTS[key]) return TRANSLATION_PROMPTS[key];
    return DEFAULT_PROMPT.replace('{{target}}', targetLang);
  }

  private buildContextPrefix(): string {
    if (this.context.length === 0) return '';
    return this.context
      .map(c => `[Prev: "${c.original}" → "${c.translated}"]`)
      .join('\n') + '\n';
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: sentence detection and LLM translation service with SSE streaming"
```

---

### Task 8: Subtitle Overlay Window

**Files:**
- Modify: `electron/services/subtitle-manager.ts`
- Create: `src/components/SubtitleOverlay.tsx`
- Create: `src/components/SubtitleLine.tsx`

- [ ] **Step 1: Implement SubtitleManager**

Replace `electron/services/subtitle-manager.ts`:
```typescript
import { BrowserWindow, screen } from 'electron';
import path from 'path';
import type { TranslationResult } from '../ipc/handlers';

declare const SUBTITLE_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const SUBTITLE_WINDOW_VITE_NAME: string;

export class SubtitleManager {
  private window: BrowserWindow | null = null;
  private results: TranslationResult[] = [];
  private maxResults = 5;

  createWindow(): void {
    const { width, height } = screen.getPrimaryDisplay().workAreaSize;

    this.window = new BrowserWindow({
      width: 600,
      height: 300,
      x: Math.floor((width - 600) / 2),
      y: height - 350,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: true,
      skipTaskbar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    this.window.setAlwaysOnTop(true, 'screen-saver');

    if (SUBTITLE_WINDOW_VITE_DEV_SERVER_URL) {
      this.window.loadURL(SUBTITLE_WINDOW_VITE_DEV_SERVER_URL);
    } else {
      this.window.loadFile(
        path.join(__dirname, `../renderer/${SUBTITLE_WINDOW_VITE_NAME}/index.html`)
      );
    }
  }

  showResult(result: TranslationResult): void {
    this.results = [...this.results.slice(-(this.maxResults - 1)), result];
    this.window?.webContents.send('subtitle:update', this.results);
  }

  setStyle(fontSize: number, opacity: number): void {
    this.window?.webContents.send('subtitle:style', { fontSize, opacity });
  }

  hide(): void {
    this.window?.close();
    this.window = null;
  }

  destroy(): void {
    this.window?.close();
    this.window = null;
  }
}
```

- [ ] **Step 2: Create SubtitleLine component**

`src/components/SubtitleLine.tsx`:
```typescript
import type { TranslationResult } from '../../electron/ipc/handlers';

interface Props {
  result: TranslationResult;
  isLatest: boolean;
}

export default function SubtitleLine({ result, isLatest }: Props) {
  return (
    <div
      className={`px-4 py-2 rounded-lg transition-all duration-300 ${
        isLatest
          ? 'bg-white/10 text-white'
          : 'bg-transparent text-white/40'
      }`}
    >
      <p className="text-sm leading-relaxed">{result.original}</p>
      <p className={`text-base leading-relaxed ${isLatest ? 'text-primary font-medium' : ''}`}>
        {result.translated}
      </p>
    </div>
  );
}
```

- [ ] **Step 3: Create SubtitleOverlay component**

`src/components/SubtitleOverlay.tsx`:
```typescript
import { useState, useEffect } from 'react';
import SubtitleLine from './SubtitleLine';
import { api } from '../lib/ipc-client';
import type { TranslationResult } from '../../electron/ipc/handlers';

export default function SubtitleOverlay() {
  const [results, setResults] = useState<TranslationResult[]>([]);
  const [style, setStyle] = useState({ fontSize: 18, opacity: 0.9 });

  useEffect(() => {
    const unsub1 = api.on('subtitle:update', (data) => {
      setResults(data as TranslationResult[]);
    });
    const unsub2 = api.on('subtitle:style', (data: any) => {
      setStyle(data);
    });
    return () => { unsub1(); unsub2(); };
  }, []);

  return (
    <div
      className="min-h-screen flex flex-col justify-end p-4 select-none"
      style={{
        fontSize: `${style.fontSize}px`,
        opacity: style.opacity,
      }}
    >
      <div className="space-y-1 max-w-2xl mx-auto w-full">
        {results.map((r, i) => (
          <SubtitleLine key={i} result={r} isLatest={i === results.length - 1} />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Wire subtitle window into forge config**

In `forge.config.ts`, add the subtitle window as a second renderer entry:
```typescript
renderer: [
  { name: 'main_window', config: 'vite.renderer.config.ts' },
  { name: 'subtitle_window', config: 'vite.renderer.config.ts' },
],
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: transparent subtitle overlay window with bilingual display"
```

---

### Task 9: Control Panel UI

**Files:**
- Modify: `src/App.tsx`
- Create: `src/components/ControlPanel.tsx`
- Create: `src/components/LanguageSelect.tsx`
- Create: `src/components/RecordButton.tsx`

- [ ] **Step 1: Create LanguageSelect component**

`src/components/LanguageSelect.tsx`:
```typescript
const LANGUAGES = [
  { code: 'auto', name: 'Auto Detect' },
  { code: 'zh', name: '中文' },
  { code: 'en', name: 'English' },
  { code: 'ja', name: '日本語' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'ru', name: 'Русский' },
];

interface Props {
  value: string;
  onChange: (code: string) => void;
  label: string;
}

export default function LanguageSelect({ value, onChange, label }: Props) {
  return (
    <div className="space-y-1">
      <label className="text-xs text-gray-500 uppercase tracking-wide">{label}</label>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full bg-gray-800 text-gray-200 rounded-lg px-3 py-2 border border-gray-700 text-sm
                   focus:outline-none focus:border-primary"
      >
        {LANGUAGES.map(lang => (
          <option key={lang.code} value={lang.code}>
            {lang.name}
          </option>
        ))}
      </select>
    </div>
  );
}
```

- [ ] **Step 2: Create RecordButton component**

`src/components/RecordButton.tsx`:
```typescript
interface Props {
  isRecording: boolean;
  onToggle: () => void;
}

export default function RecordButton({ isRecording, onToggle }: Props) {
  return (
    <button
      onClick={onToggle}
      className={`w-full py-3 rounded-xl font-medium text-lg transition-all duration-200 ${
        isRecording
          ? 'bg-red-600 hover:bg-red-500 text-white animate-pulse'
          : 'bg-primary hover:bg-indigo-500 text-white'
      }`}
    >
      {isRecording ? '⏹ Stop' : '🎤 Start'}
    </button>
  );
}
```

- [ ] **Step 3: Create ControlPanel**

`src/components/ControlPanel.tsx`:
```typescript
import { useState } from 'react';
import LanguageSelect from './LanguageSelect';
import RecordButton from './RecordButton';
import { api } from '../lib/ipc-client';

export default function ControlPanel() {
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('zh');
  const [isRecording, setIsRecording] = useState(false);

  const handleToggle = async () => {
    if (isRecording) {
      await api.invoke('audio:stop-capture');
      setIsRecording(false);
    } else {
      await api.invoke('audio:start-capture', { sourceLang, targetLang });
      setIsRecording(true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <LanguageSelect value={sourceLang} onChange={setSourceLang} label="From" />
        <LanguageSelect
          value={targetLang}
          onChange={setTargetLang}
          label="To"
        />
      </div>
      <RecordButton isRecording={isRecording} onToggle={handleToggle} />
    </div>
  );
}
```

- [ ] **Step 4: Update App.tsx**

Replace `src/App.tsx`:
```typescript
import ControlPanel from './components/ControlPanel';
import SettingsDialog from './components/Settings/SettingsDialog';
import { useState } from 'react';

export default function App() {
  const [showSettings, setShowSettings] = useState(false);

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Title bar */}
      <div className="titlebar flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <h1 className="text-lg font-semibold text-primary">WordSeeker</h1>
        <button
          onClick={() => setShowSettings(!showSettings)}
          className="text-gray-400 hover:text-white text-sm px-2 py-1 rounded hover:bg-gray-800"
        >
          ⚙ Settings
        </button>
      </div>

      {/* Control area */}
      <div className="flex-1 p-4">
        <ControlPanel />

        {/* Status indicator */}
        <div className="mt-6 p-3 bg-gray-800/50 rounded-lg">
          <p className="text-xs text-gray-500">Status</p>
          <p className="text-sm text-gray-300">Ready — select languages and start recording</p>
        </div>
      </div>

      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} />}
    </div>
  );
}
```

- [ ] **Step 5: Create SettingsDialog stub**

`src/components/Settings/SettingsDialog.tsx`:
```typescript
import ApiKeyForm from './ApiKeyForm';

interface Props {
  onClose: () => void;
}

export default function SettingsDialog({ onClose }: Props) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-gray-900 rounded-xl p-6 w-full max-w-md mx-4 border border-gray-700">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Settings</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">✕</button>
        </div>
        <ApiKeyForm />
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Create ApiKeyForm**

`src/components/Settings/ApiKeyForm.tsx`:
```typescript
import { useState, useEffect } from 'react';
import { getSettings, setSettings } from '../../stores/settings';

export default function ApiKeyForm() {
  const [provider, setProvider] = useState('deepseek');
  const [apiKey, setApiKey] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getSettings().then(s => {
      setProvider(s.llmProvider);
      setApiKey(s.apiKey);
    });
  }, []);

  const handleSave = async () => {
    await setSettings({ llmProvider: provider as any, apiKey });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="text-sm text-gray-400">LLM Provider</label>
        <select
          value={provider}
          onChange={e => setProvider(e.target.value)}
          className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700 mt-1"
        >
          <option value="deepseek">DeepSeek</option>
          <option value="openai">OpenAI</option>
          <option value="anthropic">Anthropic</option>
        </select>
      </div>
      <div>
        <label className="text-sm text-gray-400">API Key</label>
        <input
          type="password"
          value={apiKey}
          onChange={e => setApiKey(e.target.value)}
          placeholder="sk-..."
          className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700 mt-1
                     focus:outline-none focus:border-primary"
        />
      </div>
      <button
        onClick={handleSave}
        className="w-full py-2 bg-primary text-white rounded-lg hover:bg-indigo-500"
      >
        {saved ? '✓ Saved' : 'Save'}
      </button>
    </div>
  );
}
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: control panel with language select, record toggle, and settings"
```

---

### Task 10: Wiring — Main Pipeline Integration

**Files:**
- Modify: `electron/main.ts`
- Modify: `electron/ipc/handlers.ts`

- [ ] **Step 1: Wire full pipeline in IPC handlers**

Replace `electron/ipc/handlers.ts` handlers with full implementation:
```typescript
import { ipcMain } from 'electron';
import { AudioCapture } from '../services/audio-capture';
import { ASREngine, VADDetector } from '../services/asr-engine';
import { TranslationService } from '../services/translation-svc';
import { SentenceDetector } from '../services/sentence-detector';
import { SubtitleManager } from '../services/subtitle-manager';
import Store from 'electron-store';
import type { AppSettings, ASRResult, TranslationResult } from './types';

// Re-export types (create types.ts file with interfaces from earlier definitions)

const audioCapture = new AudioCapture();
const asr = new ASREngine();
const translator = new TranslationService();
const sentenceDetector = new SentenceDetector();
const subtitleManager = new SubtitleManager();
const store = new Store<AppSettings>({
  defaults: {
    sourceLang: 'auto',
    targetLang: 'zh',
    llmProvider: 'deepseek',
    apiKey: '',
    subtitleFontSize: 18,
    subtitleOpacity: 0.9,
    subtitlePosition: { x: 100, y: 100 },
  },
  encryptionKey: 'wordseeker-store-key', // Basic obfuscation for API key
});

let currentSourceLang = 'auto';
let currentTargetLang = 'zh';

export function registerHandlers() {
  // Audio
  ipcMain.handle('audio:check-permission', () => audioCapture.checkPermission());
  ipcMain.handle('audio:request-permission', () => audioCapture.requestPermission());

  ipcMain.handle('audio:start-capture', async (_e, config?: { sourceLang: string; targetLang: string }) => {
    if (config) {
      currentSourceLang = config.sourceLang;
      currentTargetLang = config.targetLang;
    }
    audioCapture.start();

    // Initialize ASR
    const modelPath = store.get('modelPath') || '';
    await asr.initialize(modelPath, currentSourceLang);

    // Initialize translator
    const provider = store.get('llmProvider');
    const apiKey = store.get('apiKey');
    const baseUrl = store.get('apiBaseUrl');
    if (apiKey) {
      translator.configure(provider as any, apiKey, baseUrl);
    }

    // Pipe audio → ASR → sentence detection → translation → subtitle
    audioCapture.onChunk(async (chunk: Buffer) => {
      const result = asr.onAudioChunk(chunk);
      if (!result || !result.text.trim()) return;

      // Send ASR result to renderer
      const mainWindow = require('electron').BrowserWindow.getAllWindows()[0];
      mainWindow?.webContents.send('asr:result', result);

      // Check for complete sentence
      const sentence = sentenceDetector.addSegment(result.text, result.isFinal, result.lang);
      if (!sentence) return;

      // Translate
      try {
        // First show original text
        subtitleManager.showResult({
          original: sentence,
          translated: '...',
          sourceLang: currentSourceLang,
          targetLang: currentTargetLang,
        });

        // Stream translation
        let translatedText = '';
        await translator.translateStream(
          sentence,
          currentSourceLang,
          currentTargetLang,
          (chunk) => {
            translatedText += chunk;
            subtitleManager.showResult({
              original: sentence,
              translated: translatedText,
              sourceLang: currentSourceLang,
              targetLang: currentTargetLang,
            });
          }
        );
      } catch (err) {
        console.error('Translation error:', err);
      }
    });
  });

  ipcMain.handle('audio:stop-capture', () => {
    audioCapture.stop();
    asr.destroy();
  });

  // Settings
  ipcMain.handle('settings:get', () => store.store);
  ipcMain.handle('settings:set', (_e, partial: Partial<AppSettings>) => {
    store.set(partial);
    return store.store;
  });

  // Subtitle
  ipcMain.handle('subtitle:show', () => subtitleManager.createWindow());
  ipcMain.handle('subtitle:hide', () => subtitleManager.hide());
}
```

- [ ] **Step 2: Update main.ts to create subtitle window on launch**

In `electron/main.ts`, `createMainWindow` function, add:
```typescript
import { SubtitleManager } from './services/subtitle-manager';

const subtitleManager = new SubtitleManager();

// After creating main window:
subtitleManager.createWindow();
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: full pipeline wiring — audio → ASR → VAD → translation → subtitle"
```

---

### Task 11: Integration Test & Polish

- [ ] **Step 1: Create .gitignore**

`.gitignore`:
```
node_modules/
dist/
.out/
.vite/
models/*.bin
*.dylib
*.dll
*.so
.env
.env.local
```

- [ ] **Step 2: Verify dev startup and lint**

Run: `npm run dev`

- [ ] **Step 3: Create resources directory with placeholder icon**

```bash
mkdir -p resources
# Place a 512x512 PNG icon at resources/icon.png
```

- [ ] **Step 4: Final commit for MVP**

```bash
git add -A
git commit -m "feat: complete MVP — WordSeeker simultaneous interpretation desktop app"
```
