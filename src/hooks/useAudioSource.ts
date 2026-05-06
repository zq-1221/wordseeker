import { useState, useEffect } from 'react';
import { api } from '../lib/ipc-client';

export interface AudioDevice {
  id: string;
  name: string;
  kind: 'microphone' | 'loopback';
}

export function useAudioSource() {
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState('');
  const [hasPermission, setHasPermission] = useState(true);

  useEffect(() => {
    api.invoke<AudioDevice[]>('audio:get-devices').then(setDevices);
    api.invoke<boolean>('audio:check-permission').then(setHasPermission);
  }, []);

  const requestPermission = async () => {
    const granted = await api.invoke<boolean>('audio:request-permission');
    setHasPermission(granted);
    if (granted) {
      const devs = await api.invoke<AudioDevice[]>('audio:get-devices');
      setDevices(devs);
    }
  };

  return { devices, selectedDevice, setSelectedDevice, hasPermission, requestPermission };
}
