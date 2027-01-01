import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useState } from 'react';

import { onDataImported } from '@/features/backup/events';
import { readNonSrd, saveNonSrd } from '@/features/origins/nonSrd';

/** The screens that show the choice: a list and the settings can be open at the same time. */
const screens = new Set<(hide: boolean) => void>();

/** Whether the lists leave out the official options outside the SRD, remembered on the device. */
export function useHideNonSrd(): [boolean, (hide: boolean) => void] {
  const [hide, setHide] = useState(() => readNonSrd(Storage) === 'hidden');
  const change = useCallback((next: boolean) => {
    for (const set of screens) set(next);
    void saveNonSrd(Storage, next ? 'hidden' : 'shown');
  }, []);
  useEffect(() => {
    screens.add(setHide);
    // A restored backup may have changed it under this screen.
    const leave = onDataImported(() => setHide(readNonSrd(Storage) === 'hidden'));
    return () => {
      screens.delete(setHide);
      leave();
    };
  }, []);
  return [hide, change];
}
