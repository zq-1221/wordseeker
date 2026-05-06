export class AudioCapture {
  async getDevices(): Promise<MediaDeviceInfo[]> {
    return [];
  }
  async start(sourceId?: string): Promise<void> {}
  stop(): void {}
  onChunk(callback: (chunk: Buffer) => void): void {}
}
