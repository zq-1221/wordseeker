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

const MAX_BUFFER_CHARS = 500;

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

    // Force-flush when buffer exceeds max size to prevent unbounded memory growth
    if (this.charCount >= MAX_BUFFER_CHARS) {
      const sentence = combined.trim();
      this.reset();
      return sentence;
    }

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
