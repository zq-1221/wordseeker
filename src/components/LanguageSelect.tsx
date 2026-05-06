import { useState, useEffect } from 'react';
import { api } from '../lib/ipc-client';
import { getSettings, setSettings } from '../stores/settings';

const LANGS: { code: string; label: string }[] = [
  { code: 'auto', label: 'Auto' },
  { code: 'zh', label: '中文' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ru', label: 'Русский' },
];

export default function LanguageSelect() {
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('zh');

  useEffect(() => {
    getSettings().then(s => {
      setSourceLang(s.sourceLang);
      setTargetLang(s.targetLang);
    });
  }, []);

  function handleSourceChange(lang: string) {
    setSourceLang(lang);
    setSettings({ sourceLang: lang });
    api.send('settings:changed', { sourceLang: lang });
  }

  function handleTargetChange(lang: string) {
    setTargetLang(lang);
    setSettings({ targetLang: lang });
    api.send('settings:changed', { targetLang: lang });
  }

  function swapLangs() {
    if (sourceLang === 'auto') return;
    handleSourceChange(targetLang);
    handleTargetChange(sourceLang);
  }

  return (
    <div className="flex items-center gap-2">
      <select
        value={sourceLang}
        onChange={e => handleSourceChange(e.target.value)}
        className="bg-gray-700 text-white rounded px-2 py-1 text-sm border border-gray-600 focus:outline-none focus:border-primary"
      >
        {LANGS.map(l => (
          <option key={l.code} value={l.code}>{l.label}</option>
        ))}
      </select>

      <button
        onClick={swapLangs}
        className="text-gray-400 hover:text-white transition-colors text-sm px-1"
        title="Swap languages"
      >
        ⇄
      </button>

      <select
        value={targetLang}
        onChange={e => handleTargetChange(e.target.value)}
        className="bg-gray-700 text-white rounded px-2 py-1 text-sm border border-gray-600 focus:outline-none focus:border-primary"
      >
        {LANGS.filter(l => l.code !== 'auto').map(l => (
          <option key={l.code} value={l.code}>{l.label}</option>
        ))}
      </select>
    </div>
  );
}
