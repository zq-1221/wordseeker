import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import type { ASRResult } from '../ipc/handlers';

// Supported languages by whisper.cpp
const WHISPER_LANGS: Record<string, string> = {
  zh: 'zh', en: 'en', ja: 'ja', fr: 'fr', de: 'de', ru: 'ru', auto: 'auto',
};

export class ASREngine {
  private process: ChildProcess | null = null;
  private modelPath: string = '';
  private language: string = 'auto';
  private _initialized = false;
  private stdoutBuffer: string = '';
  private resultCallbacks: Array<(result: ASRResult) => void> = [];
  private errorCallbacks: Array<(message: string) => void> = [];

  get initialized(): boolean {
    return this._initialized;
  }

  get running(): boolean {
    return this.process !== null && !this.process.killed;
  }

  async initialize(modelPath: string, language: string = 'auto'): Promise<void> {
    this.modelPath = modelPath;
    this.language = language;
    this._initialized = true;
  }

  /**
   * Start the whisper.cpp child process for streaming recognition.
   * whisper-cli reads PCM 16kHz 16-bit mono from stdin and outputs text to stdout.
   */
  start(): void {
    if (!this._initialized) {
      throw new Error('ASREngine not initialized. Call initialize() first.');
    }
    if (this.running) {
      return;
    }

    const whisperBinary = this.findWhisperBinary();
    const resolvedModel = this.resolveModelPath();
    const lang = WHISPER_LANGS[this.language] || 'auto';

    const args = [
      '-m', resolvedModel,
      '-l', lang,
      '--print-progress', 'false',
      '--no-timestamps', 'true',
      '-f', '-',
      '--audio-ctx', '0',
    ];

    this.process = spawn(whisperBinary, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this.stdoutBuffer = '';

    this.process.stdout?.on('data', (data: Buffer) => {
      const text = data.toString('utf-8');
      this.stdoutBuffer += text;

      // Process complete lines
      const lines = this.stdoutBuffer.split('\n');
      this.stdoutBuffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        // Skip whisper internal output lines
        if (trimmed.startsWith('whisper_') || trimmed.startsWith('main:')) continue;
        if (trimmed.startsWith('[') && trimmed.includes('-->')) continue;

        const result: ASRResult = {
          text: trimmed,
          lang: this.language,
          timestamp: Date.now(),
          isFinal: true,
        };
        for (const cb of this.resultCallbacks) {
          cb(result);
        }
      }
    });

    this.process.stderr?.on('data', (data: Buffer) => {
      const msg = data.toString('utf-8').trim();
      if (msg) {
        console.log('[whisper]', msg);
      }
    });

    this.process.on('error', (err: Error) => {
      console.error('[ASREngine] Process error:', err);
      for (const cb of this.errorCallbacks) {
        cb(`Whisper process error: ${err.message}`);
      }
    });

    this.process.on('close', (code: number | null) => {
      console.log('[ASREngine] Process exited with code', code);
      if (code !== 0 && code !== null) {
        for (const cb of this.errorCallbacks) {
          cb(`Whisper process exited with code ${code}`);
        }
      }
      this.process = null;
    });
  }

  /**
   * Feed PCM audio data to the whisper process.
   * Expects 16-bit signed PCM, 16kHz, mono as a Buffer or Float32Array.
   */
  feedAudio(audioData: Buffer | Float32Array): void {
    if (!this.process || !this.process.stdin) {
      console.warn('[ASREngine] Cannot feed audio: process not running');
      return;
    }

    let pcm16: Buffer;
    if (audioData instanceof Float32Array) {
      // Convert Float32 (-1..1) to Int16 PCM
      pcm16 = Buffer.alloc(audioData.length * 2);
      for (let i = 0; i < audioData.length; i++) {
        const sample = Math.max(-1, Math.min(1, audioData[i]));
        const int16 = sample < 0 ? sample * 32768 : sample * 32767;
        pcm16.writeInt16LE(Math.round(int16), i * 2);
      }
    } else {
      pcm16 = audioData;
    }

    try {
      this.process.stdin.write(pcm16);
    } catch (err) {
      console.error('[ASREngine] Failed to write to stdin:', err);
    }
  }

  onResult(callback: (result: ASRResult) => void): () => void {
    this.resultCallbacks.push(callback);
    return () => {
      this.resultCallbacks = this.resultCallbacks.filter(cb => cb !== callback);
    };
  }

  onError(callback: (message: string) => void): () => void {
    this.errorCallbacks.push(callback);
    return () => {
      this.errorCallbacks = this.errorCallbacks.filter(cb => cb !== callback);
    };
  }

  stop(): void {
    if (this.process) {
      try {
        this.process.stdin?.end();
      } catch { /* ignore */ }
      this.process.kill('SIGTERM');
      this.process = null;
    }
  }

  destroy(): void {
    this.stop();
    this._initialized = false;
    this.resultCallbacks = [];
    this.errorCallbacks = [];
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
    if (this.modelPath && this.modelPath.length > 0) {
      return this.modelPath;
    }
    // Default: models/ggml-base.bin relative to app root
    const defaultPath = path.join(app.getAppPath(), 'models', 'ggml-base.bin');
    return defaultPath;
  }
}

// Energy-based VAD extracted from audio data
// Simple RMS energy threshold for detecting speech vs silence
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
  private readonly energyThreshold = 0.0001;

  constructor(sampleRate = 16000, frameMs = 30) {
    this.sampleRate = sampleRate;
    this.frameMs = frameMs;
    this.frameSize = Math.floor(this.sampleRate * this.frameMs / 1000);
    this.silenceThresholdFrames = Math.floor(500 / this.frameMs);
    this.speechThresholdFrames = Math.floor(200 / this.frameMs);
  }

  process(chunk: Float32Array): Float32Array | null {
    this.buffer = this.concat(this.buffer, chunk);
    let result: Float32Array | null = null;

    while (this.buffer.length >= this.frameSize) {
      const frame = this.buffer.slice(0, this.frameSize);
      this.buffer = this.buffer.slice(this.frameSize);

      const energy = this.rms(frame);

      if (energy > this.energyThreshold) {
        this.speechFrames++;
        this.silenceFrames = 0;
        this.speechBuffer.push(frame);

        if (!this.isSpeaking && this.speechFrames >= this.speechThresholdFrames) {
          this.isSpeaking = true;
        }
      } else {
        this.silenceFrames++;
        this.speechFrames = 0;

        if (this.isSpeaking) {
          this.speechBuffer.push(frame);
        }

        if (this.isSpeaking && this.silenceFrames >= this.silenceThresholdFrames) {
          result = this.flatten();
          this.speechBuffer = [];
          this.isSpeaking = false;
          this.silenceFrames = 0;
        }
      }
    }

    return result;
  }

  reset(): void {
    this.buffer = new Float32Array(0);
    this.speechBuffer = [];
    this.isSpeaking = false;
    this.silenceFrames = 0;
    this.speechFrames = 0;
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
