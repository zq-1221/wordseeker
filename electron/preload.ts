import { contextBridge, ipcRenderer } from 'electron';

const SEND_CHANNELS = [
  'audio:chunk',
  'audio:pause',
  'settings:changed',
  'subtitle:show',
  'subtitle:hide',
] as const;

const INVOKE_CHANNELS = [
  'audio:get-devices',
  'audio:start-capture',
  'audio:stop-capture',
  'audio:check-permission',
  'audio:request-permission',
  'settings:get',
  'settings:set',
] as const;

const ON_CHANNELS = [
  'asr:result',
  'asr:status',
  'translation:stream',
  'translation:result',
  'subtitle:update',
  'subtitle:style',
] as const;

const electronAPI = {
  send: (channel: string, data: unknown) => {
    if (!(SEND_CHANNELS as readonly string[]).includes(channel)) {
      console.warn(`[preload] Blocked send to unknown channel: ${channel}`);
      return;
    }
    ipcRenderer.send(channel, data);
  },
  invoke: (channel: string, data: unknown) => {
    if (!(INVOKE_CHANNELS as readonly string[]).includes(channel)) {
      console.warn(`[preload] Blocked invoke on unknown channel: ${channel}`);
      return Promise.reject(new Error(`Unknown channel: ${channel}`));
    }
    return ipcRenderer.invoke(channel, data);
  },
  on: (channel: string, callback: (...args: unknown[]) => void) => {
    if (!(ON_CHANNELS as readonly string[]).includes(channel)) {
      console.warn(`[preload] Blocked listener on unknown channel: ${channel}`);
      return () => {};
    }
    const subscription = (_event: Electron.IpcRendererEvent, ...args: unknown[]) =>
      callback(...args);
    ipcRenderer.on(channel, subscription);
    return () => ipcRenderer.removeListener(channel, subscription);
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

export type ElectronAPI = typeof electronAPI;
