import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { app } from 'electron';
import type { ASRResult } from '../ipc/handlers';

const WHISPER_LANGS: Record<string, string> = {
  zh: 'zh', en: 'en', ja: 'ja', fr: 'fr', de: 'de', ru: 'ru', auto: 'auto',
};

export class ASREngine {
  private modelPath: string = '';
  private language: string = 'auto';
  private _initialized = false;
  private _running = false;
  private resultCallbacks: Array<(result: ASRResult) => void> = [];
  private errorCallbacks: Array<(message: string) => void> = [];

  get initialized(): boolean { return this._initialized; }
  get running(): boolean { return this._running; }

  async initialize(modelPath: string, language: string = 'auto'): Promise<void> {
    this.modelPath = modelPath;
    this.language = language;
    this._initialized = true;
  }

  start(): void {
    if (!this._initialized) throw new Error('ASREngine not initialized.');
    this._running = true;
  }

  /**
   * Transcribe a speech segment. Writes PCM to a temp WAV file,
   * spawns whisper-cli, and returns the recognized text via callback.
   */
  async transcribe(audio: Float32Array): Promise<void> {
    if (!this._initialized) return;

    const wavPath = this.writeTempWav(audio);
    const whisperBinary = this.findWhisperBinary();
    const resolvedModel = this.resolveModelPath();
    const lang = WHISPER_LANGS[this.language] || 'auto';

    return new Promise<void>((resolve) => {
      console.log(`[ASR] Transcribing segment: ${(audio.length/16000).toFixed(1)}s, binary=${whisperBinary}, model=${resolvedModel}`);
      const proc = spawn(whisperBinary, [
        '-m', resolvedModel,
        '-l', lang,
        '-f', wavPath,
        '--no-timestamps', 'true',
        '--print-progress', 'false',
        '-nt',
      ], { stdio: ['ignore', 'pipe', 'pipe'] });

      let output = '';

      proc.stdout?.on('data', (data: Buffer) => {
        output += data.toString('utf-8');
      });

      proc.stderr?.on('data', (data: Buffer) => {
        const msg = data.toString('utf-8').trim();
        if (msg) console.log('[whisper]', msg);
      });

      proc.on('error', (err: Error) => {
        console.error('[ASREngine] Process error:', err);
        for (const cb of this.errorCallbacks) cb(`Whisper error: ${err.message}`);
        this.cleanup(wavPath);
        resolve();
      });

      proc.on('close', (code: number | null) => {
        this.cleanup(wavPath);

        if (code !== 0) {
          console.error(`[ASR] whisper exited with code ${code}, stderr output may have details above`);
          for (const cb of this.errorCallbacks) {
            cb(`Whisper exited with code ${code}`);
          }
          resolve();
          return;
        }

        const text = output.trim();
        console.log(`[ASR] whisper done, code=${code}, text="${text}"`);
        if (text) {
          console.log(`[ASR] Result: "${text}"`);
          const result: ASRResult = {
            text,
            lang: this.language,
            timestamp: Date.now(),
            isFinal: true,
          };
          for (const cb of this.resultCallbacks) cb(result);
        }
        resolve();
      });
    });
  }

  onResult(callback: (result: ASRResult) => void): () => void {
    this.resultCallbacks.push(callback);
    return () => { this.resultCallbacks = this.resultCallbacks.filter(cb => cb !== callback); };
  }

  onError(callback: (message: string) => void): () => void {
    this.errorCallbacks.push(callback);
    return () => { this.errorCallbacks = this.errorCallbacks.filter(cb => cb !== callback); };
  }

  stop(): void { this._running = false; }

  destroy(): void {
    this.stop();
    this._initialized = false;
    this.resultCallbacks = [];
    this.errorCallbacks = [];
  }

  private writeTempWav(audio: Float32Array): string {
    const tmpDir = os.tmpdir();
    const filePath = path.join(tmpDir, `wordseeker-${Date.now()}.wav`);
    const numSamples = audio.length;
    const sampleRate = 16000;
    const bitsPerSample = 16;
    const byteRate = sampleRate * (bitsPerSample / 8);
    const dataSize = numSamples * 2;
    const fileSize = 44 + dataSize;

    const buf = Buffer.alloc(fileSize);
    let offset = 0;

    // RIFF header
    buf.write('RIFF', offset); offset += 4;
    buf.writeUInt32LE(fileSize - 8, offset); offset += 4;
    buf.write('WAVE', offset); offset += 4;

    // fmt chunk
    buf.write('fmt ', offset); offset += 4;
    buf.writeUInt32LE(16, offset); offset += 4; // chunk size
    buf.writeUInt16LE(1, offset); offset += 2;  // PCM
    buf.writeUInt16LE(1, offset); offset += 2;  // mono
    buf.writeUInt32LE(sampleRate, offset); offset += 4;
    buf.writeUInt32LE(byteRate, offset); offset += 4;
    buf.writeUInt16LE(bitsPerSample / 8, offset); offset += 2; // block align
    buf.writeUInt16LE(bitsPerSample, offset); offset += 2;

    // data chunk
    buf.write('data', offset); offset += 4;
    buf.writeUInt32LE(dataSize, offset); offset += 4;

    // PCM samples
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, audio[i]));
      const int16 = s < 0 ? s * 32768 : s * 32767;
      buf.writeInt16LE(int16, offset);
      offset += 2;
    }

    fs.writeFileSync(filePath, buf);
    return filePath;
  }

  private cleanup(filePath: string): void {
    try { fs.unlinkSync(filePath); } catch { /* ignore */ }
  }

  private findWhisperBinary(): string {
    const binaryName = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
    const searchPaths = [
      path.join(app.getAppPath(), 'bin', binaryName),
      binaryName,
      process.env.WHISPER_CLI_PATH || '',
    ];
    for (const p of searchPaths) {
      if (!p) continue;
      if (fs.existsSync(p)) return p;
    }
    return binaryName;
  }

  private resolveModelPath(): string {
    if (this.modelPath && this.modelPath.length > 0) return this.modelPath;
    return path.join(app.getAppPath(), 'models', 'ggml-base.bin');
  }
}

// Energy-based VAD with adaptive noise floor
export class VADDetector {
  private buffer: Float32Array = new Float32Array(0);
  private speechBuffer: Float32Array[] = [];
  private isSpeaking = false;
  private silenceFrames = 0;
  private speechFrames = 0;

  private readonly sampleRate: number;
  private readonly frameMs: number;
  private readonly frameSize: number;
  private readonly silenceThresholdFrames: number;
  private readonly speechThresholdFrames: number;

  // Adaptive threshold
  private noiseFloor = Infinity;
  private calibrated = false;
  private calibrationFrames: number;
  private readonly noiseMultiplier = 4;
  private readonly minThreshold = 0.001;
  private energyThreshold: number;

  // Max speech segment: 30 seconds at 16kHz to prevent unbounded buffer
  private readonly maxSpeechSamples: number;

  constructor(sampleRate = 16000, frameMs = 30) {
    this.sampleRate = sampleRate;
    this.frameMs = frameMs;
    this.frameSize = Math.floor(this.sampleRate * this.frameMs / 1000);
    this.silenceThresholdFrames = Math.floor(500 / this.frameMs);
    this.speechThresholdFrames = Math.floor(200 / this.frameMs);
    this.calibrationFrames = Math.floor(2000 / this.frameMs);
    this.energyThreshold = this.minThreshold;
    this.maxSpeechSamples = 30 * this.sampleRate;
  }

  process(chunk: Float32Array): Float32Array | null {
    this.buffer = this.concat(this.buffer, chunk);
    let result: Float32Array | null = null;

    while (this.buffer.length >= this.frameSize) {
      const frame = this.buffer.slice(0, this.frameSize);
      this.buffer = this.buffer.slice(this.frameSize);
      const energy = this.rms(frame);

      // Phase 1: calibrate noise floor (skip speech detection during calibration)
      if (!this.calibrated) {
        if (energy > 0 && energy < this.noiseFloor) {
          this.noiseFloor = energy;
        }
        this.calibrationFrames--;
        if (this.calibrationFrames <= 0) {
          this.calibrated = true;
          if (this.noiseFloor === Infinity) {
            // Perfect silence during calibration → use min threshold
            this.energyThreshold = this.minThreshold;
          } else {
            this.energyThreshold = Math.max(this.minThreshold, this.noiseFloor * this.noiseMultiplier);
          }
          console.log(`[VAD] Calibrated: noiseFloor=${this.noiseFloor === Infinity ? '0' : this.noiseFloor.toFixed(6)}, threshold=${this.energyThreshold.toFixed(6)}`);
        }
        continue; // skip speech detection until calibrated
      }

      // Phase 2: speech/silence detection
      if (energy > this.energyThreshold) {
        this.speechFrames++;
        this.silenceFrames = 0;
        const currentLen = this.speechBuffer.reduce((s, b) => s + b.length, 0);
        if (currentLen < this.maxSpeechSamples) {
          this.speechBuffer.push(frame);
        }
        if (!this.isSpeaking && this.speechFrames >= this.speechThresholdFrames) {
          this.isSpeaking = true;
          console.log(`[VAD] Speech started (energy=${energy.toFixed(6)} > threshold=${this.energyThreshold.toFixed(6)})`);
        }
      } else {
        this.silenceFrames++;
        this.speechFrames = 0;
        if (this.isSpeaking) this.speechBuffer.push(frame);
        if (this.isSpeaking && this.silenceFrames >= this.silenceThresholdFrames) {
          result = this.flatten();
          this.speechBuffer = [];
          this.isSpeaking = false;
          this.silenceFrames = 0;
          console.log(`[VAD] Speech ended, segment=${result.length} samples (${(result.length/this.sampleRate).toFixed(1)}s)`);
        }
      }
    }

    return result;
  }

  /** Return any in-progress speech segment (for flush before stop). */
  flush(): Float32Array | null {
    if (!this.isSpeaking || this.speechBuffer.length === 0) return null;
    const segment = this.flatten();
    this.speechBuffer = [];
    this.isSpeaking = false;
    this.silenceFrames = 0;
    this.speechFrames = 0;
    console.log(`[VAD] Flushed pending speech, segment=${segment.length} samples (${(segment.length/this.sampleRate).toFixed(1)}s)`);
    return segment;
  }

  reset(): void {
    this.buffer = new Float32Array(0);
    this.speechBuffer = [];
    this.isSpeaking = false;
    this.silenceFrames = 0;
    this.speechFrames = 0;
    this.noiseFloor = Infinity;
    this.calibrated = false;
    this.calibrationFrames = Math.floor(2000 / 30);
    this.energyThreshold = this.minThreshold;
  }

  private rms(frame: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    return Math.sqrt(sum / frame.length);
  }

  private concat(a: Float32Array, b: Float32Array): Float32Array {
    const result = new Float32Array(a.length + b.length);
    result.set(a, 0);
    result.set(b, a.length);
    return result;
  }

  private flatten(): Float32Array {
    const totalLen = this.speechBuffer.reduce((sum, b) => sum + b.length, 0);
    const result = new Float32Array(totalLen);
    let offset = 0;
    for (const buf of this.speechBuffer) {
      result.set(buf, offset);
      offset += buf.length;
    }
    return result;
  }
}
