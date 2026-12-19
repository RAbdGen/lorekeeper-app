import { CHANGELOG, type ChangelogEntry } from '@/data/changelog';

/** Last entry read on this device. Not a preference: left out of the backup on purpose. */
export const CHANGELOG_STORAGE_KEY = 'lorekeeper.changelog';

interface ChangelogStorage {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
}

/** A failed write only shows the same entries again at the next start. */
export function markChangelogRead(storage: ChangelogStorage, entries: readonly ChangelogEntry[] = CHANGELOG): void {
  try {
    if (entries[0]) storage.setItemSync(CHANGELOG_STORAGE_KEY, entries[0].id);
  } catch {
    // Nothing to do.
  }
}

/**
 * The entries to show at start-up. A fresh install has nothing new to announce: nothing was read
 * yet, and the app runs the code of the APK itself (`embedded`). Nothing read but running a
 * downloaded update means the APK is older than this screen: everything is new.
 */
export function unreadChangelog(
  storage: ChangelogStorage,
  embedded: boolean,
  entries: readonly ChangelogEntry[] = CHANGELOG,
): readonly ChangelogEntry[] {
  let lastRead: string | null;
  try {
    lastRead = storage.getItemSync(CHANGELOG_STORAGE_KEY);
  } catch {
    return [];
  }
  if (lastRead === null && embedded) {
    markChangelogRead(storage, entries);
    return [];
  }
  const index = entries.findIndex((entry) => entry.id === lastRead);
  return index < 0 ? entries : entries.slice(0, index);
}
