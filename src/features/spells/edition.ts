import type { SpellEdition, SpellSource } from '../../db/spells';
import type { SpellEntry } from './entries';
import { filterSpells, type SpellFilters } from './filters';

/** Which spells the grimoire lists: one rules edition, or both side by side. */
export const GRIMOIRE_EDITIONS = ['2024', '2014', 'both'] as const;
export type GrimoireEdition = (typeof GRIMOIRE_EDITIONS)[number];

export const DEFAULT_GRIMOIRE_EDITION: GrimoireEdition = '2024';

/** Key of the choice in `expo-sqlite/kv-store` (per-device preference, not part of the SQLite schema). */
export const GRIMOIRE_EDITION_KEY = 'lorekeeper.grimoire.edition';

/** Anything that is not a known choice (missing, hand-edited, from a newer version) falls back to 2024. */
export function parseGrimoireEdition(value: string | null | undefined): GrimoireEdition {
  return (GRIMOIRE_EDITIONS as readonly (string | null | undefined)[]).includes(value)
    ? (value as GrimoireEdition)
    : DEFAULT_GRIMOIRE_EDITION;
}

/** The part of `expo-sqlite/kv-store` the choice needs (a fake in tests). */
export interface EditionStorage {
  getItemSync(key: string): string | null;
  setItem(key: string, value: string): Promise<void>;
}

/** The remembered choice; 2024 when there is none or the storage is unavailable. */
export function readGrimoireEdition(storage: EditionStorage): GrimoireEdition {
  try {
    return parseGrimoireEdition(storage.getItemSync(GRIMOIRE_EDITION_KEY));
  } catch {
    return DEFAULT_GRIMOIRE_EDITION;
  }
}

/** Remembers the choice. Best effort: a storage failure only costs the memory, never the choice for this session. */
export async function saveGrimoireEdition(storage: EditionStorage, edition: GrimoireEdition): Promise<void> {
  try {
    await storage.setItem(GRIMOIRE_EDITION_KEY, edition);
  } catch {
    // Ignored on purpose.
  }
}

/**
 * Spells of the chosen edition. Custom spells belong to no edition (they are the user's own), so they stay;
 * with "both", nothing is filtered and the two editions of a spell are two rows, never merged.
 */
export function filterByEdition(entries: readonly SpellEntry[], edition: GrimoireEdition): SpellEntry[] {
  if (edition === 'both') return [...entries];
  return entries.filter((entry) => entry.source === 'custom' || entry.edition === edition);
}

/** What the other edition would show for the same search and filters. */
export interface OtherEditionHint {
  edition: SpellEdition;
  count: number;
}

/**
 * Empty-state hint of the grimoire: when the chosen edition shows nothing for the current search and filters but
 * the other one shows spells, which edition and how many. `null` when there is nothing to suggest: "both" is
 * chosen, the current edition has results, or the other one has none either. Custom spells belong to both
 * editions, so they never count as a result "of the other edition".
 */
export function otherEditionHint(
  entries: readonly SpellEntry[],
  filters: SpellFilters,
  edition: GrimoireEdition,
): OtherEditionHint | null {
  if (edition === 'both') return null;
  if (filterSpells(filterByEdition(entries, edition), filters).length > 0) return null;
  const other = otherEdition(edition);
  const count = filterSpells(filterByEdition(entries, other), filters).filter((e) => e.source !== 'custom').length;
  return count > 0 ? { edition: other, count } : null;
}

/** How the rows show their edition: always (both editions mixed), never (one edition) or only when it is 2014. */
export type EditionBadgeMode = 'always' | 'never' | 'legacy';

export function editionBadgeMode(edition: GrimoireEdition): EditionBadgeMode {
  return edition === 'both' ? 'always' : 'never';
}

/** Edition of the other version of an SRD spell. */
export const otherEdition = (edition: SpellEdition): SpellEdition => (edition === '2024' ? '2014' : '2024');

/** The spell edition a character's mode asks for; `null` in homebrew (the exact version attached is shown). */
export function spellViewEdition(mode: string | null | undefined): SpellEdition | null {
  return mode === '2014' || mode === '2024' ? mode : null;
}

/**
 * Slug of the version of a spell to open. Opened from a character, an SRD spell shows the edition of the
 * character's mode when its other version exists (`counterpart`, see `findSrdCounterpart`). Otherwise (homebrew,
 * no mode, no counterpart, imported or custom spell) the exact version asked for. Display only: what a character
 * has attached never changes.
 */
export function preferredSpellSlug(
  spell: { slug: string; source: SpellSource; edition: SpellEdition },
  counterpart: { slug: string; edition: SpellEdition } | null,
  mode: string | null | undefined,
): string {
  const wanted = spellViewEdition(mode);
  if (wanted === null || spell.source !== 'srd' || spell.edition === wanted) return spell.slug;
  return counterpart && counterpart.edition === wanted ? counterpart.slug : spell.slug;
}
