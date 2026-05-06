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
