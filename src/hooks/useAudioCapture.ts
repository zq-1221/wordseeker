import { useEffect, useRef } from 'react';
import { api } from '../lib/ipc-client';

interface UseAudioCaptureOptions {
  enabled: boolean;
  deviceId?: string;
}

export function useAudioCapture({ enabled, deviceId }: UseAudioCaptureOptions) {
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;

    async function startCapture() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: deviceId ? { exact: deviceId } : undefined,
            sampleRate: { ideal: 16000 },
            channelCount: { ideal: 1 },
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        streamRef.current = stream;

        const ctx = new AudioContext({ sampleRate: 16000 });
        ctxRef.current = ctx;

        const source = ctx.createMediaStreamSource(stream);
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (event: AudioProcessingEvent) => {
          const input = event.inputBuffer.getChannelData(0);
          const pcm16 = new Int16Array(input.length);
          for (let i = 0; i < input.length; i++) {
            const s = Math.max(-1, Math.min(1, input[i]));
            pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
          }
          api.send('audio:chunk', pcm16.buffer.slice(0));
        };

        source.connect(processor);
        processor.connect(ctx.destination);
      } catch (err) {
        console.error('[useAudioCapture] Failed to start:', err);
      }
    }

    startCapture();

    return () => {
      cancelled = true;
      processorRef.current?.disconnect();
      processorRef.current = null;
      ctxRef.current?.close().catch(() => {});
      ctxRef.current = null;
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };
  }, [enabled, deviceId]);
}
