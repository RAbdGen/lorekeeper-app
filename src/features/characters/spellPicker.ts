import type { CharacterClass, SpellRuleset } from '../../db/characters';
import type { CharacterSpell, CharacterSpellStatus } from '../../db/characterSpells';
import type { ClassId } from '../../rules/classes';
import { spellcastingOf } from '../../rules/customClasses';
import type { SpellEntry } from '../spells/entries';
import type { EditionBadgeMode } from '../spells/edition';

/** A class of the character, as its sheet holds it. */
export type SheetClass = Pick<CharacterClass, 'classId'> & Partial<Pick<CharacterClass, 'subclassRef'>>;

/**
 * The character's classes that cast spells (Spellcasting or Pact Magic, or through a subclass of the user), in sheet
 * order, each with the class whose spells it picks from: itself, or the one the subclass names.
 */
export function castingClasses(classes: readonly SheetClass[]): { classId: ClassId; list: ClassId }[] {
  return classes.flatMap(({ classId, subclassRef }) => {
    const { progression, list = classId } = spellcastingOf(classId, subclassRef);
    return progression === 'none' ? [] : [{ classId, list }];
  });
}

/** Spells of at least one of `classIds`. An empty list keeps every spell. */
export function filterByClasses(entries: readonly SpellEntry[], classIds: readonly ClassId[]): SpellEntry[] {
  if (classIds.length === 0) return [...entries];
  return entries.filter((entry) => entry.classes.some((c) => classIds.includes(c)));
}

/**
 * Spells a character's ruleset allows: custom spells always; 2024 and 2014
 * spells (SRD or imported) only in their own mode; everything in 'homebrew'.
 * Spells already on the sheet are always kept.
 */
export function filterByRuleset(
  entries: readonly SpellEntry[],
  ruleset: SpellRuleset,
  /** Ids of spells already on the sheet: always kept, so they stay visible and removable. */
  keepIds?: ReadonlyMap<number, unknown> | ReadonlySet<number>,
): SpellEntry[] {
  return entries.filter((entry) => inRuleset(entry, ruleset) || (keepIds?.has(entry.id) ?? false));
}

/** True when the ruleset itself allows the spell (ignoring spells kept because they are on the sheet). */
export function inRuleset(entry: Pick<SpellEntry, 'source' | 'edition'>, ruleset: SpellRuleset): boolean {
  return ruleset === 'homebrew' || entry.source === 'custom' || entry.edition === ruleset;
}

/**
 * The mode a spell kept on the sheet is "out of" ("Not in 2014 mode"): the character's ruleset when it does not
 * allow the spell, `null` when it does. Never in homebrew (everything is allowed) and never for a custom spell.
 * One rule for the picker and the sheet, so both say the same thing about the same spell.
 */
export function outOfMode(
  spell: Pick<SpellEntry, 'source' | 'edition'>,
  ruleset: SpellRuleset,
): Exclude<SpellRuleset, 'homebrew'> | null {
  return ruleset === 'homebrew' || inRuleset(spell, ruleset) ? null : ruleset;
}

/**
 * How the spell rows of a character name their edition. "Homebrew" lists both editions, the same spell twice:
 * each row says which one it is. A single-edition ruleset needs no badge (2024 shows the 2014 spells kept on the
 * sheet, which also say "Not in 2024 mode").
 */
export function spellEditionBadgeMode(ruleset: SpellRuleset): EditionBadgeMode {
  return ruleset === 'homebrew' ? 'always' : ruleset === '2014' ? 'never' : 'legacy';
}

/** Only the spells the character already has. */
export function filterOwned(entries: readonly SpellEntry[], owned: ReadonlyMap<number, unknown>): SpellEntry[] {
  return entries.filter((entry) => owned.has(entry.id));
}

/** The character's entries per spell id (a spell can be there once per source class). */
export function spellsById(spells: readonly CharacterSpell[]): Map<number, CharacterSpell[]> {
  const map = new Map<number, CharacterSpell[]>();
  for (const s of spells) {
    const list = map.get(s.spellId) ?? [];
    list.push(s);
    map.set(s.spellId, list);
  }
  return map;
}

/**
 * Source class proposed when a spell is opened in the picker: the class it is
 * already known through, else the first casting class of the character that
 * has the spell on its list, else the first casting class, else none.
 */
export function defaultSourceClass(
  entry: SpellEntry,
  characterClasses: readonly SheetClass[],
  existing: readonly CharacterSpell[],
): ClassId | null {
  if (existing.length > 0) return existing[0].sourceClass;
  const casters = castingClasses(characterClasses);
  return (casters.find((c) => entry.classes.includes(c.list)) ?? casters[0])?.classId ?? null;
}

/** Default status for a new spell: cantrips are known, others prepared (2024 classes prepare spells). */
export function defaultStatus(level: number): CharacterSpellStatus {
  return level === 0 ? 'known' : 'prepared';
}
