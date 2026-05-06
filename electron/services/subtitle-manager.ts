import { BrowserWindow, screen } from 'electron';
import path from 'path';
import type { TranslationResult } from '../ipc/handlers';

declare const SUBTITLE_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const SUBTITLE_WINDOW_VITE_NAME: string;

interface SubtitleUpdate {
  original: string;
  translated: string;
  sourceLang: string;
  targetLang: string;
  fontSize: number;
  opacity: number;
}

export class SubtitleManager {
  private window: BrowserWindow | null = null;
  private fontSize = 18;
  private opacity = 0.9;
  private position: { x: number; y: number } | null = null;

  createWindow(): void {
    if (this.window) return;

    const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;
    const winWidth = Math.min(800, screenWidth);
    const winHeight = 200;

    this.window = new BrowserWindow({
      width: winWidth,
      height: winHeight,
      x: this.position?.x ?? Math.round((screenWidth - winWidth) / 2),
      y: this.position?.y ?? screenHeight - winHeight - 40,
      transparent: true,
      frame: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: true,
      hasShadow: false,
      type: 'toolbar',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    this.window.setAlwaysOnTop(true, 'screen-saver');
    this.window.setVisibleOnAllWorkspaces(true);

    if (SUBTITLE_WINDOW_VITE_DEV_SERVER_URL) {
      this.window.loadURL(SUBTITLE_WINDOW_VITE_DEV_SERVER_URL);
    } else {
      this.window.loadFile(
        path.join(__dirname, `../renderer/${SUBTITLE_WINDOW_VITE_NAME}/index.html`)
      );
    }

    this.window.on('moved', () => {
      if (this.window) {
        const [x, y] = this.window.getPosition();
        this.position = { x, y };
      }
    });
  }

  showResult(result: TranslationResult): void {
    if (!this.window) return;
    const update: SubtitleUpdate = {
      ...result,
      fontSize: this.fontSize,
      opacity: this.opacity,
    };
    this.window.webContents.send('subtitle:update', update);
  }

  setStyle(fontSize: number, opacity: number): void {
    this.fontSize = fontSize;
    this.opacity = opacity;
    this.window?.webContents.send('subtitle:style', { fontSize, opacity });
  }

  setPosition(x: number, y: number): void {
    this.position = { x, y };
    this.window?.setPosition(x, y);
  }

  isVisible(): boolean {
    return this.window?.isVisible() ?? false;
  }

  show(): void {
    this.window?.show();
  }

  hide(): void {
    this.window?.hide();
  }

  destroy(): void {
    if (this.window) {
      this.window.close();
      this.window = null;
    }
  }
}
