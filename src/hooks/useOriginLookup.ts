import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { lastCustomOriginId, listCustomOrigins, type CustomOrigin } from '@/db';
import { applyOriginChange, getOriginCatalog, makeLookup, onOriginChange, type OriginLookup } from '@/features/origins';

export interface UseOriginLookup {
  /** The SRD catalog is always there; the custom options arrive after the first read. */
  lookup: OriginLookup;
  /** Highest custom id the lookup can know: a ref with a higher one is newer than it, not deleted. */
  newest: number;
  status: 'loading' | 'ready' | 'error';
  reload: () => void;
}

/**
 * The origin catalog and the user's custom options. Read each time the screen gains focus, and kept up to
 * date in between, focused or not, with what the screens above it create, rename or delete: a choice comes
 * back to a lookup that already knows it.
 */
export function useOriginLookup(): UseOriginLookup {
  const db = useSQLiteContext();
  const catalog = getOriginCatalog();
  const [{ customs, newest }, setKnown] = useState<{ customs: CustomOrigin[]; newest: number }>({ customs: [], newest: 0 });
  const [status, setStatus] = useState<UseOriginLookup['status']>('loading');
  const [revision, setRevision] = useState(0);
  const changes = useRef(0);

  useEffect(
    () =>
      onOriginChange((change) => {
        changes.current += 1;
        setKnown((known) => ({
          customs: applyOriginChange(known.customs, change),
          newest: Math.max(known.newest, change.origin.id),
        }));
      }),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const before = changes.current;
      // The id first: an option created between the two reads is then newer than the list, not missing from it.
      const read = async () => ({ newest: await lastCustomOriginId(db), customs: await listCustomOrigins(db) });
      read().then(
        (known) => {
          if (cancelled) return;
          if (changes.current === before) {
            setKnown(known);
            setStatus('ready');
          } else {
            // Something changed during the read: it may be older than the change.
            setRevision((n) => n + 1);
          }
        },
        () => !cancelled && setStatus((s) => (s === 'ready' ? s : 'error')),
      );
      return () => {
        cancelled = true;
      };
      // `revision` re-runs the read on demand (retry).
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db, revision]),
  );

  const lookup = useMemo(() => makeLookup(catalog, customs), [catalog, customs]);
  const reload = useCallback(() => setRevision((n) => n + 1), []);
  return { lookup, newest, status, reload };
}
