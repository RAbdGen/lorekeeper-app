import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { onDataImported } from '@/features/backup/events';
import { loadSpellEntries, type SpellEntry } from '@/features/spells';

export type SpellEntriesState =
  | { status: 'loading'; entries: SpellEntry[] }
  | { status: 'ready'; entries: SpellEntry[] }
  | { status: 'error'; entries: SpellEntry[] };

/**
 * Every spell, loaded once when the screen mounts (339 light summaries, in
 * both languages). Call `reload` after the spell table changes (import,
 * homebrew).
 */
export function useSpellEntries(): SpellEntriesState & { reload: () => void } {
  const db = useSQLiteContext();
  const [state, setState] = useState<SpellEntriesState>({ status: 'loading', entries: [] });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadSpellEntries(db).then(
      (entries) => {
        if (!cancelled) setState({ status: 'ready', entries });
      },
      () => {
        if (!cancelled) setState((previous) => ({ status: 'error', entries: previous.entries }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [db, revision]);

  const reload = useCallback(() => {
    setState((previous) => ({ status: 'loading', entries: previous.entries }));
    setRevision((n) => n + 1);
  }, []);

  useEffect(() => onDataImported(reload), [reload]);

  return { ...state, reload };
}
