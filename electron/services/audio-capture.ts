import { systemPreferences } from 'electron';

export interface AudioDevice {
  id: string;
  name: string;
  kind: 'microphone' | 'loopback';
}

type ChunkCallback = (chunk: Buffer) => void;

export class AudioCapture {
  private chunkCallbacks: ChunkCallback[] = [];
  private isCapturing = false;

  async getMicrophoneDevices(): Promise<AudioDevice[]> {
    // Devices are enumerated in renderer via navigator.mediaDevices.enumerateDevices()
    // Main process just defines the interface; actual enumeration happens in renderer
    return [];
  }

  async checkLoopbackPermission(): Promise<boolean> {
    if (process.platform === 'darwin') {
      const status = systemPreferences.getMediaAccessStatus('screen');
      return status === 'granted';
    }
    return true;
  }

  async requestLoopbackPermission(): Promise<boolean> {
    if (process.platform === 'darwin') {
      return (systemPreferences as any).askForMediaAccess('screen');
    }
    return true;
  }

  onChunk(callback: ChunkCallback): () => void {
    this.chunkCallbacks.push(callback);
    return () => {
      this.chunkCallbacks = this.chunkCallbacks.filter(cb => cb !== callback);
    };
  }

  start(sourceId?: string): void {
    this.isCapturing = true;
  }

  stop(): void {
    this.isCapturing = false;
  }

  handleAudioChunk(chunk: ArrayBuffer): void {
    if (!this.isCapturing) return;
    const buffer = Buffer.from(chunk);
    for (const cb of this.chunkCallbacks) {
      cb(buffer);
    }
  }
}
