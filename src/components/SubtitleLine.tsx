import { useEffect, useState } from 'react';

interface SubtitleLineProps {
  original: string;
  translated: string;
  fontSize: number;
  opacity: number;
}

export default function SubtitleLine({ original, translated, fontSize, opacity }: SubtitleLineProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      className="px-4 py-2 transition-all duration-300 ease-out"
      style={{
        opacity: visible ? opacity : 0,
        transform: visible ? 'translateY(0)' : 'translateY(8px)',
      }}
    >
      <div
        className="leading-snug text-center drop-shadow-lg"
        style={{ fontSize: `${fontSize}px` }}
      >
        {original}
      </div>
      <div
        className="leading-snug text-center drop-shadow-lg text-yellow-300"
        style={{ fontSize: `${Math.round(fontSize * 0.85)}px` }}
      >
        {translated}
      </div>
    </div>
  );
}
