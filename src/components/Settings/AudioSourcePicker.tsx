import { useAudioSource } from '../../hooks/useAudioSource';

export default function AudioSourcePicker() {
  const { devices, selectedDevice, setSelectedDevice, hasPermission, requestPermission } =
    useAudioSource();

  if (!hasPermission) {
    return (
      <div className="p-4 bg-yellow-900/30 rounded-lg">
        <p className="text-yellow-400 text-sm mb-2">
          macOS requires screen recording permission to capture system audio.
        </p>
        <button
          onClick={requestPermission}
          className="px-3 py-1 bg-yellow-600 text-white rounded text-sm hover:bg-yellow-500"
        >
          Grant Permission
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <label className="text-sm text-gray-400">Audio Source</label>
      <select
        value={selectedDevice}
        onChange={e => setSelectedDevice(e.target.value)}
        className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700"
      >
        <option value="">Default Microphone</option>
        {devices.map(d => (
          <option key={d.id} value={d.id}>
            {d.kind === 'loopback' ? '🔊 ' : '🎤 '} {d.name}
          </option>
        ))}
      </select>
    </div>
  );
}
