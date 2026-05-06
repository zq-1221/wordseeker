import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/ipc-client';
import SubtitleLine from './SubtitleLine';

interface SubtitleEntry {
  id: number;
  original: string;
  translated: string;
  sourceLang: string;
  targetLang: string;
}

interface SubtitleUpdate {
  original: string;
  translated: string;
  sourceLang: string;
  targetLang: string;
  fontSize: number;
  opacity: number;
}

const MAX_LINES = 5;
const LINE_LIFETIME = 10000;

let nextId = 0;

export default function SubtitleOverlay() {
  const [lines, setLines] = useState<Array<SubtitleEntry & { fontSize: number; opacity: number }>>([]);
  const [style, setStyle] = useState({ fontSize: 18, opacity: 0.9 });
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const unsubUpdate = api.on('subtitle:update', (data: unknown) => {
      const update = data as SubtitleUpdate;
      const id = nextId++;
      const entry = {
        id,
        original: update.original,
        translated: update.translated,
        sourceLang: update.sourceLang,
        targetLang: update.targetLang,
        fontSize: update.fontSize,
        opacity: update.opacity,
      };

      setLines(prev => [...prev.slice(-(MAX_LINES - 1)), entry]);

      const timer = setTimeout(() => {
        setLines(prev => prev.filter(l => l.id !== id));
        timersRef.current.delete(id);
      }, LINE_LIFETIME);
      timersRef.current.set(id, timer);
    });

    const unsubStyle = api.on('subtitle:style', (data: unknown) => {
      const s = data as { fontSize: number; opacity: number };
      setStyle({ fontSize: s.fontSize, opacity: s.opacity });
    });

    return () => {
      unsubUpdate();
      unsubStyle();
      for (const t of timersRef.current.values()) clearTimeout(t);
    };
  }, []);

  return (
    <div
      className="flex flex-col items-center justify-end min-h-screen select-none no-drag"
    >
      <div
        className="w-full flex flex-col-reverse pb-6 px-6 drag-region"
      >
        {lines.map(line => (
          <SubtitleLine
            key={line.id}
            original={line.original}
            translated={line.translated}
            fontSize={line.fontSize || style.fontSize}
            opacity={line.opacity || style.opacity}
          />
        ))}
      </div>
    </div>
  );
}
