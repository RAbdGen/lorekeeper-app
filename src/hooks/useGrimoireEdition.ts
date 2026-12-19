import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useState } from 'react';

import { onDataImported } from '@/features/backup/events';
import { readGrimoireEdition, saveGrimoireEdition, type GrimoireEdition } from '@/features/spells';

/**
 * The edition the grimoire lists (2024 by default, 2014, or both), remembered on the device (`expo-sqlite/kv-store`,
 * like the language). Read synchronously so the first render already has the right list; a failed read or write
 * only costs the memory of the choice, never the choice itself.
 */
export function useGrimoireEdition(): [GrimoireEdition, (edition: GrimoireEdition) => void] {
  const [edition, setEdition] = useState<GrimoireEdition>(() => readGrimoireEdition(Storage));
  const change = useCallback((next: GrimoireEdition) => {
    setEdition(next);
    void saveGrimoireEdition(Storage, next);
  }, []);
  // A restored backup may have changed it under this screen.
  useEffect(() => onDataImported(() => setEdition(readGrimoireEdition(Storage))), []);
  return [edition, change];
}
