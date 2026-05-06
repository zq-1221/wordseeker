import { useState, useCallback, useEffect } from 'react';
import { api } from '../lib/ipc-client';
import { useAudioCapture } from '../hooks/useAudioCapture';

type RecState = 'idle' | 'recording' | 'paused';

interface ASRStatus {
  initialized: boolean;
  running: boolean;
}

export default function RecordControl() {
  const [recState, setRecState] = useState<RecState>('idle');
  const [asrStatus, setAsrStatus] = useState<ASRStatus>({ initialized: false, running: false });

  useAudioCapture({ enabled: recState === 'recording' });

  useEffect(() => {
    return api.on('asr:status', (data: unknown) => {
      setAsrStatus(data as ASRStatus);
    });
  }, []);

  const startRecording = useCallback(async () => {
    await api.invoke('audio:start-capture');
    setRecState('recording');
  }, []);

  const stopRecording = useCallback(async () => {
    await api.invoke('audio:stop-capture');
    setRecState('idle');
  }, []);

  const pauseRecording = useCallback(() => {
    setRecState('paused');
    api.send('audio:pause');
  }, []);

  const resumeRecording = useCallback(async () => {
    await api.invoke('audio:start-capture');
    setRecState('recording');
  }, []);

  return (
    <div className="flex items-center gap-3">
      {recState === 'idle' && (
        <button
          onClick={startRecording}
          className="w-12 h-12 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center transition-colors"
          title="Start recording"
        >
          <span className="text-white text-lg">⏺</span>
        </button>
      )}

      {recState === 'recording' && (
        <>
          <button
            onClick={pauseRecording}
            className="w-12 h-12 rounded-full bg-yellow-600 hover:bg-yellow-500 flex items-center justify-center transition-colors"
            title="Pause recording"
          >
            <span className="text-white text-lg">⏸</span>
          </button>
          <button
            onClick={stopRecording}
            className="w-10 h-10 rounded-full bg-gray-600 hover:bg-gray-500 flex items-center justify-center transition-colors"
            title="Stop recording"
          >
            <span className="text-white">■</span>
          </button>
        </>
      )}

      {recState === 'paused' && (
        <>
          <button
            onClick={resumeRecording}
            className="w-12 h-12 rounded-full bg-green-600 hover:bg-green-500 flex items-center justify-center transition-colors"
            title="Resume recording"
          >
            <span className="text-white text-lg">▶</span>
          </button>
          <button
            onClick={stopRecording}
            className="w-10 h-10 rounded-full bg-gray-600 hover:bg-gray-500 flex items-center justify-center transition-colors"
            title="Stop recording"
          >
            <span className="text-white">■</span>
          </button>
        </>
      )}

      <div className="flex flex-col text-xs">
        <span className={recState === 'recording' ? 'text-red-400 animate-pulse' : 'text-gray-400'}>
          {recState === 'idle' ? 'Ready' : recState === 'recording' ? 'Recording...' : 'Paused'}
        </span>
        <span className={asrStatus.running ? 'text-green-400' : 'text-gray-500'}>
          {asrStatus.running ? 'ASR on' : 'ASR off'}
        </span>
      </div>
    </div>
  );
}
