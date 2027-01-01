import type { Locale, SpellSchool, SrdSpellInput } from '../../db/spells';
import { normalizeText, searchTokens } from '../spells/normalize';
import { classSpells, primaryClass, spellCountsFor, spellListClass, spellName } from './classData';
import type { StepContext } from './plan';

export interface StepSpell {
  slug: string;
  level: number;
  school: SpellSchool;
  label: string;
  custom: boolean;
}

/** Spells of the other edition shown at most when the search finds nothing in this one. */
const MAX_ELSEWHERE = 5;

/**
 * What the spells step lists: the SRD spells of the class and the user's own ones, by level then name, narrowed
 * by the search. `elsewhere`: when the search finds nothing, what the class of the other edition has under that
 * name, at a level the character can pick.
 */
export function stepSpells(ctx: StepContext, search: string, locale: Locale): { cantrips: StepSpell[]; spells: StepSpell[]; elsewhere: StepSpell[] } {
  const chosen = primaryClass(ctx.choices);
  if (!chosen) return { cantrips: [], spells: [], elsewhere: [] };
  const list = spellListClass(ctx.choices, chosen.classId);
  const counts = spellCountsFor(ctx);
  const pickable = (level: number) => (level === 0 ? counts.cantrips > 0 : counts.spells > 0 && level <= counts.maxLevel);
  const tokens = searchTokens(search);
  const matches = (...names: (string | undefined)[]) =>
    names.some((name) => name !== undefined && tokens.every((token) => normalizeText(name).includes(token)));
  const byName = (a: StepSpell, b: StepSpell) => a.level - b.level || a.label.localeCompare(b.label, locale);
  const fromSrd = (from: SrdSpellInput[]): StepSpell[] =>
    from
      .filter((s) => pickable(s.level) && (tokens.length === 0 || matches(s.translations?.fr?.name, s.translations?.en?.name)))
      .map((s) => ({ slug: s.slug, level: s.level, school: s.school, label: spellName(s, locale), custom: false }));
  const own: StepSpell[] = (ctx.customSpells ?? [])
    .filter((s) => s.classes.includes(list) && pickable(s.level) && (tokens.length === 0 || matches(s.name)))
    .map((s) => ({ slug: s.slug, level: s.level, school: s.school, label: s.name, custom: true }));

  const found = [...fromSrd(classSpells(list, ctx.edition)), ...own].sort(byName);
  const elsewhere =
    tokens.length > 0 && found.length === 0
      ? fromSrd(classSpells(list, ctx.edition === '2024' ? '2014' : '2024')).sort(byName).slice(0, MAX_ELSEWHERE)
      : [];
  return { cantrips: found.filter((s) => s.level === 0), spells: found.filter((s) => s.level > 0), elsewhere };
}
