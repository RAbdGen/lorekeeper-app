import type { CharacterEdition } from '../../db/characters';
import { normalizeText } from '../spells/normalize';
import type { SpellEntry } from '../spells/entries';
import type { ImportedSpell } from './types';

/**
 * Finds, for each spell name read from a sheet, the spell of the database.
 * Names are compared normalised (case, accents, apostrophes, hyphens), in
 * French and in English. Three outcomes:
 * - `found`: one spell (same normalised name, in the right level and, between
 *   an SRD spell and an imported one, in the character's edition);
 * - `ambiguous`: several spells, a spell of another level than the sheet's, or
 *   one spell reached only through a looser key (articles ignored: "animation
 *   d'objets" ~ "Animation des objets"), which the user must confirm.
 *   `candidates` are best first;
 * - `notFound`: nothing; the caller offers to skip the spell or keep its name.
 */
export type SpellMatch =
  | { kind: 'found'; spell: SpellEntry }
  | { kind: 'ambiguous'; candidates: SpellEntry[]; loose: boolean }
  | { kind: 'notFound' };

export interface MatchedSpell {
  imported: ImportedSpell;
  match: SpellMatch;
}

const STOP_WORDS = new Set(['de', 'des', 'du', 'd', 'l', 'la', 'le', 'les', 'un', 'une', 'a', 'au', 'aux', 'the', 'of', 'and', 'et']);

/** Normalised name without articles and prepositions. */
export function looseKey(name: string): string {
  return normalizeText(name.replace(/['‘’ʼ′`´]/g, ' '))
    .split(' ')
    .filter((token) => token !== '' && !STOP_WORDS.has(token))
    .join(' ');
}

interface Index {
  exact: Map<string, SpellEntry[]>;
  loose: Map<string, SpellEntry[]>;
}

function push(map: Map<string, SpellEntry[]>, key: string, entry: SpellEntry): void {
  const list = map.get(key);
  if (!list) map.set(key, [entry]);
  else if (!list.includes(entry)) list.push(entry);
}

export function buildSpellIndex(entries: readonly SpellEntry[]): Index {
  const index: Index = { exact: new Map(), loose: new Map() };
  for (const entry of entries) {
    for (const locale of ['fr', 'en'] as const) {
      push(index.exact, entry.searchName[locale], entry);
      push(index.loose, looseKey(entry.text[locale].name), entry);
    }
  }
  return index;
}

/** Best candidates first: the sheet's level, then the character's edition, then SRD before user spells. */
function rank(list: readonly SpellEntry[], level: number, edition: CharacterEdition): SpellEntry[] {
  const score = (e: SpellEntry): number =>
    (e.level === level ? 4 : 0) + (e.edition === edition ? 2 : 0) + (e.source === 'srd' ? 1 : 0);
  return [...list].sort((a, b) => score(b) - score(a) || a.id - b.id);
}

export function matchSpell(
  spell: ImportedSpell,
  index: Index,
  edition: CharacterEdition,
): SpellMatch {
  const exact = index.exact.get(normalizeText(spell.name));
  if (exact && exact.length > 0) {
    const ranked = rank(exact, spell.level, edition);
    const sameLevel = ranked.filter((e) => e.level === spell.level);
    // No spell of that name at the sheet's level: the name matches, the level does not. The user confirms.
    if (sameLevel.length === 0) return { kind: 'ambiguous', candidates: ranked, loose: false };
    if (sameLevel.length === 1) return { kind: 'found', spell: sameLevel[0] };
    const ofEdition = sameLevel.filter((e) => e.edition === edition);
    if (ofEdition.length === 1) return { kind: 'found', spell: ofEdition[0] };
    return { kind: 'ambiguous', candidates: sameLevel, loose: false };
  }
  const loose = index.loose.get(looseKey(spell.name));
  if (loose && loose.length > 0) {
    const ranked = rank(loose, spell.level, edition);
    const sameLevel = ranked.filter((e) => e.level === spell.level);
    return { kind: 'ambiguous', candidates: sameLevel.length > 0 ? sameLevel : ranked, loose: true };
  }
  return { kind: 'notFound' };
}

export function matchSpells(
  spells: readonly ImportedSpell[],
  entries: readonly SpellEntry[],
  edition: CharacterEdition,
): MatchedSpell[] {
  const index = buildSpellIndex(entries);
  return spells.map((imported) => ({ imported, match: matchSpell(imported, index, edition) }));
}
