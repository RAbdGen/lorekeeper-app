import type { OriginEntry } from './entries';

/** Whether the lists show the official options that the app only knows by name (outside the SRD): shown by default. */
export const NON_SRD_CHOICES = ['shown', 'hidden'] as const;
export type NonSrdChoice = (typeof NON_SRD_CHOICES)[number];
export const NON_SRD_KEY = 'lorekeeper.origins.nonSrd';

interface ChoiceStorage {
  getItemSync(key: string): string | null;
  setItem(key: string, value: string): Promise<void>;
}

export function readNonSrd(storage: ChoiceStorage): NonSrdChoice {
  try {
    return storage.getItemSync(NON_SRD_KEY) === 'hidden' ? 'hidden' : 'shown';
  } catch {
    return 'shown';
  }
}

/** Best effort: a storage failure only costs the memory of the choice. */
export async function saveNonSrd(storage: ChoiceStorage, choice: NonSrdChoice): Promise<void> {
  try {
    await storage.setItem(NON_SRD_KEY, choice);
  } catch {
    // Ignored on purpose.
  }
}

/**
 * The entries without those outside the SRD. What the character already has stays (`current`, references), and so do the
 * options of a species that has no other: one of them has to be chosen.
 */
export function withoutNonSrd(entries: readonly OriginEntry[], current: readonly (string | null | undefined)[]): OriginEntry[] {
  return entries.flatMap((entry) => {
    const options = entry.options.filter((o) => o.tier !== 'index' || current.includes(o.ref));
    if (entry.tier === 'index' && options.length === 0 && !current.includes(entry.ref)) return [];
    if (options.length === 0 || options.length === entry.options.length) return [entry];
    return [{ ...entry, options, searchNames: [...new Set([...entry.selfNames, ...options.flatMap((o) => o.searchNames)])] }];
  });
}

export const hasNonSrd = (entries: readonly OriginEntry[]): boolean =>
  entries.some((e) => e.tier === 'index' || e.options.some((o) => o.tier === 'index'));
