import { app, BrowserWindow, Tray, Menu, nativeImage } from 'electron';
import path from 'path';
import { registerHandlers } from './ipc/handlers';
import { SubtitleManager } from './services/subtitle-manager';

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_NAME: string;

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
const subtitleManager = new SubtitleManager();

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

function createTrayIcon(): Electron.NativeImage {
  // Simple 16x16 tray icon — a colored "W" shape rendered as a small square
  const size = 16;
  const canvas = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // Simple filled circle
      const cx = size / 2, cy = size / 2, r = 6;
      const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      if (dist <= r) {
        canvas[i] = 99;     // R
        canvas[i + 1] = 102; // G
        canvas[i + 2] = 241; // B (primary color)
        canvas[i + 3] = 255; // A
      } else {
        canvas[i + 3] = 0;
      }
    }
  }
  return nativeImage.createFromBuffer(canvas, { width: size, height: size, scaleFactor: 2 });
}

function setupTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('WordSeeker');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show/Hide Panel',
      click: () => {
        if (mainWindow?.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow?.show();
        }
      },
    },
    {
      label: 'Show/Hide Subtitles',
      click: () => {
        if (subtitleManager.isVisible()) {
          subtitleManager.hide();
        } else {
          subtitleManager.show();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Quit WordSeeker',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (mainWindow?.isVisible()) {
      mainWindow?.focus();
    } else {
      mainWindow?.show();
      mainWindow?.focus();
    }
  });
}

app.whenReady().then(() => {
  registerHandlers(subtitleManager);
  createMainWindow();
  subtitleManager.createWindow();
  setupTray();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
});

app.on('before-quit', () => {
  subtitleManager.destroy();
  tray?.destroy();
  tray = null;
});

export { subtitleManager };
