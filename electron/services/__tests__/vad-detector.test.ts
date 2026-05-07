import { describe, it, expect } from 'vitest';
import { VADDetector } from '../asr-engine';

function makeSilence(durationMs: number, sampleRate = 16000): Float32Array {
  return new Float32Array(Math.floor(sampleRate * durationMs / 1000));
}

function makeTone(freq: number, durationMs: number, amplitude = 0.5, sampleRate = 16000): Float32Array {
  const len = Math.floor(sampleRate * durationMs / 1000);
  const buf = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    buf[i] = amplitude * Math.sin(2 * Math.PI * freq * i / sampleRate);
  }
  return buf;
}

/** Feed 2+ seconds of silence to complete VAD calibration (66 frames). */
function calibrate(vad: VADDetector, frameMs = 30): void {
  for (let i = 0; i < 70; i++) {
    vad.process(makeSilence(frameMs));
  }
}

describe('VADDetector', () => {
  const frameMs = 30;
  const frameSize = Math.floor(16000 * frameMs / 1000); // 480 samples

  it('returns null for silence', () => {
    const vad = new VADDetector(16000, frameMs);
    calibrate(vad, frameMs);
    // After calibration, silence should stay silent
    for (let i = 0; i < 30; i++) {
      const result = vad.process(makeSilence(frameMs));
      expect(result).toBeNull();
    }
  });

  it('detects speech segment from loud audio', () => {
    const vad = new VADDetector(16000, frameMs);
    calibrate(vad, frameMs);

    let result: Float32Array | null = null;
    // Feed 300ms of loud tone to trigger speech
    for (let i = 0; i < 10; i++) {
      result = vad.process(makeTone(440, frameMs, 0.5));
      if (result) break;
    }
    // Feed 600ms of silence to trigger end of speech
    for (let i = 0; i < 20; i++) {
      result = vad.process(makeSilence(frameMs));
      if (result) break;
    }

    expect(result).not.toBeNull();
    expect(result!.length).toBeGreaterThan(0);
  });

  it('returns speech chunk after speech + silence', () => {
    const vad = new VADDetector(16000, frameMs);
    calibrate(vad, frameMs);

    let result: Float32Array | null = null;
    for (let i = 0; i < 10; i++) {
      result = vad.process(makeTone(440, frameMs, 0.5));
      if (result) break;
    }

    for (let i = 0; i < 20; i++) {
      result = vad.process(makeSilence(frameMs));
      if (result) break;
    }

    expect(result).not.toBeNull();
    expect(result!.length).toBeGreaterThan(0);
  });

  it('reset() clears all internal state', () => {
    const vad = new VADDetector(16000, frameMs);
    calibrate(vad, frameMs);

    // Feed some speech
    for (let i = 0; i < 10; i++) {
      vad.process(makeTone(440, frameMs, 0.5));
    }

    vad.reset();

    // After reset, recalibrate then verify silence
    calibrate(vad, frameMs);
    for (let i = 0; i < 30; i++) {
      const result = vad.process(makeSilence(frameMs));
      expect(result).toBeNull();
    }
  });

  it('ignores low-amplitude signal as silence', () => {
    const vad = new VADDetector(16000, frameMs);
    calibrate(vad, frameMs);

    // After calibration on silence, threshold will be at least 0.001.
    // Amplitude 0.0002 produces RMS ≈ 0.00014, below 0.001 threshold.
    for (let i = 0; i < 40; i++) {
      const result = vad.process(makeTone(440, frameMs, 0.0002));
      expect(result).toBeNull();
    }
  });

  it('flush() returns in-progress speech on stop', () => {
    const vad = new VADDetector(16000, frameMs);
    calibrate(vad, frameMs);

    // Feed speech without trailing silence
    for (let i = 0; i < 15; i++) {
      vad.process(makeTone(440, frameMs, 0.5));
    }

    const flushed = vad.flush();
    expect(flushed).not.toBeNull();
    expect(flushed!.length).toBeGreaterThan(0);
  });
});
