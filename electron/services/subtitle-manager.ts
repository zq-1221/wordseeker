import type { TranslationResult } from '../ipc/handlers';

export class SubtitleManager {
  createWindow(): void {}
  showResult(result: TranslationResult): void {}
  hide(): void {}
  setStyle(fontSize: number, opacity: number): void {}
  setPosition(x: number, y: number): void {}
  destroy(): void {}
}
