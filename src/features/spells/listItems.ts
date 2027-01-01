import type { Locale } from '../../db/spells';
import type { SpellEntry } from './entries';
import { filterSpells, type SpellFilters } from './filters';

export type SpellListItem =
  | { kind: 'header'; key: string; level: number; count: number }
  | { kind: 'spell'; key: string; entry: SpellEntry };

/**
 * Flat data for a virtualised list: a header item before the spells of each
 * level, levels in ascending order (cantrips first), spells sorted by name in
 * `locale`. Levels with no spell get no header.
 */
export function buildListItems(entries: readonly SpellEntry[], locale: Locale): SpellListItem[] {
  const sorted = [...entries].sort(
    (a, b) =>
      a.level - b.level ||
      (a.searchName[locale] < b.searchName[locale] ? -1 : a.searchName[locale] > b.searchName[locale] ? 1 : 0) ||
      a.id - b.id,
  );
  const items: SpellListItem[] = [];
  let index = 0;
  while (index < sorted.length) {
    const level = sorted[index].level;
    let end = index;
    while (end < sorted.length && sorted[end].level === level) end += 1;
    items.push({ kind: 'header', key: `level-${level}`, level, count: end - index });
    for (let i = index; i < end; i += 1) {
      items.push({ kind: 'spell', key: `spell-${sorted[i].id}`, entry: sorted[i] });
    }
    index = end;
  }
  return items;
}

/** Indices of the header items (for sticky headers). */
export function headerIndices(items: readonly SpellListItem[]): number[] {
  const indices: number[] = [];
  items.forEach((item, i) => {
    if (item.kind === 'header') indices.push(i);
  });
  return indices;
}

/**
 * Everything the grimoire list needs, derived in one pass from the same inputs.
 *
 * `data` and `stickyIndices` must never come from different renders: FlashList
 * reads the sticky indices against its layout table on every scroll event, and
 * throws "index out of bounds, not enough layouts" if an index is past the end.
 */
export interface SpellList {
  items: SpellListItem[];
  /** Indices (into `items`) of the header items. Always `< items.length`. */
  stickyIndices: number[];
  spellCount: number;
}

export function buildSpellList(
  entries: readonly SpellEntry[],
  filters: SpellFilters,
  locale: Locale,
): SpellList {
  const items = buildListItems(filterSpells(entries, filters), locale);
  const stickyIndices = headerIndices(items);
  return { items, stickyIndices, spellCount: items.length - stickyIndices.length };
}

/**
 * Identity of a list content. The list is remounted when it changes, so that
 * FlashList never mutates (during render) the layout table of a mounted list
 * whose old sticky indices can still receive scroll events.
 */
export function spellListKey(filters: SpellFilters, locale: Locale): string {
  return JSON.stringify([
    locale,
    filters.search,
    filters.level,
    filters.school,
    filters.classId,
    filters.ritual,
    filters.concentration,
    filters.custom,
  ]);
}
