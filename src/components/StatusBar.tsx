import { useEffect, useState } from 'react';
import { api } from '../lib/ipc-client';

export default function StatusBar() {
  const [lastText, setLastText] = useState('');
  const [asrRunning, setAsrRunning] = useState(false);

  useEffect(() => {
    const unsubResult = api.on('asr:result', (data: unknown) => {
      const result = data as { text: string; isFinal: boolean };
      if (result.isFinal) setLastText(result.text);
    });

    const unsubStatus = api.on('asr:status', (data: unknown) => {
      const status = data as { running: boolean };
      setAsrRunning(status.running);
    });

    return () => {
      unsubResult();
      unsubStatus();
    };
  }, []);

  return (
    <div className="flex flex-col gap-1 text-xs text-gray-400">
      <div className="flex items-center gap-2">
        <span className={`inline-block w-2 h-2 rounded-full ${asrRunning ? 'bg-green-400' : 'bg-gray-600'}`} />
        <span>ASR {asrRunning ? 'Listening' : 'Idle'}</span>
      </div>
      {lastText && (
        <div className="text-gray-300 truncate max-w-xs" title={lastText}>
          {lastText}
        </div>
      )}
    </div>
  );
}
