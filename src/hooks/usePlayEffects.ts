import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useState } from 'react';

import { onDataImported } from '@/features/backup/events';
import { readPlayEffects, savePlayEffects } from '@/features/play';

/** Whether the play mode shows its effects, remembered on the device. */
export function usePlayEffects(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => readPlayEffects(Storage) === 'on');
  const change = useCallback((next: boolean) => {
    setOn(next);
    void savePlayEffects(Storage, next ? 'on' : 'off');
  }, []);
  // A restored backup may have changed it under this screen.
  useEffect(() => onDataImported(() => setOn(readPlayEffects(Storage) === 'on')), []);
  return [on, change];
}
