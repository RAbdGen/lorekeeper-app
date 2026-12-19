import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { getSpellBySlug, type Locale } from '@/db';

/**
 * Names of a few spells by slug, in `locale` (the repository falls back to the
 * other language). A slug the base does not have is left out, so the screen
 * can show it without a link.
 */
export function useSpellNames(slugs: readonly string[], locale: Locale): ReadonlyMap<string, string> {
  const db = useSQLiteContext();
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const key = slugs.join('|');

  useEffect(() => {
    let cancelled = false;
    const list = key === '' ? [] : key.split('|');
    Promise.all(list.map((slug) => getSpellBySlug(db, slug, locale).catch(() => null))).then((spells) => {
      if (cancelled) return;
      const next = new Map<string, string>();
      spells.forEach((spell, i) => {
        if (spell) next.set(list[i], spell.name);
      });
      setNames(next);
    });
    return () => {
      cancelled = true;
    };
  }, [db, key, locale]);

  return names;
}
