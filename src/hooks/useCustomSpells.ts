import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { listSpells, type Locale, type SpellSummary } from '@/db';

/** The user's own spells, read again each time the screen comes back. Undefined until read (or if it fails). */
export function useCustomSpells(locale: Locale): SpellSummary[] | undefined {
  const db = useSQLiteContext();
  const [spells, setSpells] = useState<SpellSummary[]>();
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listSpells(db, { locale, source: 'custom' }).then(
        (found) => !cancelled && setSpells(found),
        (e) => console.warn('[spells] custom spells not read', e),
      );
      return () => {
        cancelled = true;
      };
    }, [db, locale]),
  );
  return spells;
}
