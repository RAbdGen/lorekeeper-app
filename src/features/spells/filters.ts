import type { SpellSchool } from '../../db/spells';
import type { ClassId } from '../../rules/classes';
import type { SpellEntry } from './entries';
import { searchTokens } from './normalize';

export interface SpellFilters {
  /** Free text, matched against the name in both languages. */
  search: string;
  /** 0 = cantrips, 1 to 9; null = every level. */
  level: number | null;
  school: SpellSchool | null;
  classId: ClassId | null;
  /** Only rituals. */
  ritual: boolean;
  /** Only concentration spells. */
  concentration: boolean;
  /** Only the spells the user created. */
  custom: boolean;
}

export const EMPTY_FILTERS: SpellFilters = {
  search: '',
  level: null,
  school: null,
  classId: null,
  ritual: false,
  concentration: false,
  custom: false,
};

/** Number of active filters, search excluded (it has its own clear button). */
export function countActiveFilters(filters: SpellFilters): number {
  return (
    (filters.level !== null ? 1 : 0) +
    (filters.school !== null ? 1 : 0) +
    (filters.classId !== null ? 1 : 0) +
    (filters.ritual ? 1 : 0) +
    (filters.concentration ? 1 : 0) +
    (filters.custom ? 1 : 0)
  );
}

export function hasActiveFilters(filters: SpellFilters): boolean {
  return countActiveFilters(filters) > 0 || searchTokens(filters.search).length > 0;
}

/**
 * Every word of the query must appear in the name of the spell, in French or
 * in English (the words need not be in the same language of the same name:
 * each name is tried on its own).
 */
export function matchesSearch(entry: SpellEntry, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  return [entry.searchName.fr, entry.searchName.en].some((name) =>
    tokens.every((token) => name.includes(token)),
  );
}

export function filterSpells(entries: readonly SpellEntry[], filters: SpellFilters): SpellEntry[] {
  const tokens = searchTokens(filters.search);
  return entries.filter(
    (entry) =>
      (filters.level === null || entry.level === filters.level) &&
      (filters.school === null || entry.school === filters.school) &&
      (filters.classId === null || entry.classes.includes(filters.classId)) &&
      (!filters.ritual || entry.ritual) &&
      (!filters.concentration || entry.concentration) &&
      (!filters.custom || entry.source === 'custom') &&
      matchesSearch(entry, tokens),
  );
}
