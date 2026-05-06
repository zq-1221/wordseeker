import LanguageSelect from './components/LanguageSelect';
import RecordControl from './components/RecordControl';
import StatusBar from './components/StatusBar';
import AudioSourcePicker from './components/Settings/AudioSourcePicker';

export default function App() {
  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Title bar */}
      <div className="titlebar px-4 py-3 border-b border-gray-700">
        <h1 className="text-lg font-bold text-primary">WordSeeker</h1>
        <p className="text-xs text-gray-500">Offline-first simultaneous interpretation</p>
      </div>

      {/* Audio source */}
      <div className="px-4 py-3 border-b border-gray-700">
        <AudioSourcePicker />
      </div>

      {/* Language selection */}
      <div className="px-4 py-3 border-b border-gray-700">
        <label className="block text-xs text-gray-400 mb-2">Languages</label>
        <LanguageSelect />
      </div>

      {/* Recording controls */}
      <div className="px-4 py-4 border-b border-gray-700">
        <RecordControl />
      </div>

      {/* Status bar */}
      <div className="px-4 py-3 flex-1">
        <label className="block text-xs text-gray-400 mb-2">Status</label>
        <StatusBar />
      </div>
    </div>
  );
}
