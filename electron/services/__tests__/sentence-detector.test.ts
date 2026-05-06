import { describe, it, expect } from 'vitest';
import { SentenceDetector } from '../sentence-detector';

describe('SentenceDetector', () => {
  it('returns null for empty or whitespace-only input', () => {
    const sd = new SentenceDetector();
    expect(sd.addSegment('', false, 'en')).toBeNull();
    expect(sd.addSegment('   ', false, 'en')).toBeNull();
  });

  it('returns complete sentence when ending with punctuation', () => {
    const sd = new SentenceDetector();
    const result = sd.addSegment('Hello world. How are you today?', true, 'en');
    expect(result).not.toBeNull();
    expect(result).toContain('Hello');
  });

  it('returns null for incomplete sentence without punctuation', () => {
    const sd = new SentenceDetector();
    const result = sd.addSegment('This is an incomplete', false, 'en');
    expect(result).toBeNull();
  });

  it('accumulates segments and returns complete sentence', () => {
    const sd = new SentenceDetector();
    expect(sd.addSegment('Hello ', false, 'en')).toBeNull();
    expect(sd.addSegment('world.', true, 'en')).not.toBeNull();
  });

  it('detects Chinese sentence boundaries', () => {
    const sd = new SentenceDetector();
    const result = sd.addSegment('你好世界。这是测试！都还好吗？', true, 'zh');
    expect(result).not.toBeNull();
    expect(result).toContain('你好');
  });

  it('detects Japanese sentence boundaries', () => {
    const sd = new SentenceDetector();
    const result = sd.addSegment('こんにちは世界。私は元気です！', true, 'ja');
    expect(result).not.toBeNull();
  });

  it('returns null for short segments below min length', () => {
    const sd = new SentenceDetector();
    // "Ab." is below the 10-char minimum for English
    const result = sd.addSegment('Ab.', true, 'en');
    expect(result).toBeNull();
  });

  it('returns sentence when final segment meets min length', () => {
    const sd = new SentenceDetector();
    const result = sd.addSegment('This is long enough for min length.', true, 'en');
    expect(result).not.toBeNull();
  });

  it('force-flushes when buffer exceeds MAX_BUFFER_CHARS (500)', () => {
    const sd = new SentenceDetector();
    // Feed a long segment without any sentence-ending punctuation
    const longText = 'a'.repeat(501);
    const result = sd.addSegment(longText, false, 'en');
    expect(result).not.toBeNull();
    expect(result!.length).toBeGreaterThanOrEqual(500);
  });

  it('reset() clears the internal buffer', () => {
    const sd = new SentenceDetector();
    sd.addSegment('Hello ', false, 'en');
    sd.reset();
    // After reset, previous segments should be gone
    expect(sd.addSegment('world.', true, 'en')).toBeNull(); // < 10 chars
  });
});
