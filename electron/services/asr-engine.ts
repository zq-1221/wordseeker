import type { ASRResult } from '../ipc/handlers';

export class ASREngine {
  async initialize(modelPath: string, language: string): Promise<void> {}
  async transcribe(audioChunk: Buffer): Promise<ASRResult> {
    return { text: '', lang: '', timestamp: Date.now(), isFinal: false };
  }
  destroy(): void {}
}
