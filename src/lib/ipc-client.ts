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
  on: (channel: string, callback: (...args: unknown[]) => void): (() => void) =>
    window.electronAPI.on(channel, callback),
};
