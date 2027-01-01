import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useState } from 'react';

import { onDataImported } from '@/features/backup/events';
import { addRoll, readRolls, saveRolls, type RollEntry } from '@/features/play';

/** The last rolls of a character, kept on the device between two sessions. */
export function useRollHistory(characterId: number) {
  const [rolls, setRolls] = useState(() => readRolls(Storage));
  // Read again each time: two rolls may land before the next render.
  const change = useCallback((next: (rolls: RollEntry[]) => RollEntry[]) => {
    const changed = next(readRolls(Storage));
    setRolls(changed);
    void saveRolls(Storage, changed);
  }, []);
  const add = useCallback(
    (entry: Omit<RollEntry, 'characterId' | 'at'>) => change((all) => addRoll(all, { ...entry, characterId, at: Date.now() })),
    [change, characterId],
  );
  const clear = useCallback(() => change((all) => all.filter((r) => r.characterId !== characterId)), [change, characterId]);
  // A restored backup gives other ids to the characters.
  useEffect(() => onDataImported(() => change(() => [])), [change]);
  return { rolls: rolls.filter((r) => r.characterId === characterId), add, clear };
}
