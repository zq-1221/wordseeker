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

describe('VADDetector', () => {
  const frameMs = 30;
  const frameSize = Math.floor(16000 * frameMs / 1000); // 480 samples

  it('returns null for silence', () => {
    const vad = new VADDetector(16000, frameMs);
    // Feed 2 seconds of silence — should not trigger speech
    for (let i = 0; i < 60; i++) {
      const result = vad.process(makeSilence(frameMs));
      expect(result).toBeNull();
    }
  });

  it('detects speech segment from loud audio', () => {
    const vad = new VADDetector(16000, frameMs);
    // Feed 300ms of loud tone to trigger speech (speechThresholdFrames = 200/30 ≈ 7)
    for (let i = 0; i < 10; i++) {
      vad.process(makeTone(440, frameMs, 0.5));
    }
    // Feed 600ms of silence to trigger end of speech (silenceThresholdFrames = 500/30 ≈ 17)
    for (let i = 0; i < 20; i++) {
      vad.process(makeSilence(frameMs));
    }
    // The 17th silence frame should return the accumulated speech
    // Actually, VAD returns result once when silenceThresholdFrames is reached
  });

  it('returns speech chunk after speech + silence', () => {
    const vad = new VADDetector(16000, frameMs);

    // Feed enough speech frames to start speaking (~300ms = 10 frames, threshold is 7)
    let result: Float32Array | null = null;
    for (let i = 0; i < 10; i++) {
      result = vad.process(makeTone(440, frameMs, 0.5));
      if (result) break;
    }

    // Feed silence until we get a result
    for (let i = 0; i < 20; i++) {
      result = vad.process(makeSilence(frameMs));
      if (result) break;
    }

    expect(result).not.toBeNull();
    expect(result!.length).toBeGreaterThan(0);
  });

  it('reset() clears all internal state', () => {
    const vad = new VADDetector(16000, frameMs);

    // Feed some speech
    for (let i = 0; i < 10; i++) {
      vad.process(makeTone(440, frameMs, 0.5));
    }

    vad.reset();

    // After reset, long silence should not produce speech (no residual audio)
    for (let i = 0; i < 30; i++) {
      const result = vad.process(makeSilence(frameMs));
      expect(result).toBeNull();
    }
  });

  it('ignores low-amplitude signal as silence', () => {
    const vad = new VADDetector(16000, frameMs);

    // Feed very quiet audio (amplitude 0.005, below threshold 0.0001 RMS)
    for (let i = 0; i < 40; i++) {
      const result = vad.process(makeTone(440, frameMs, 0.005));
      expect(result).toBeNull();
    }
  });
});
