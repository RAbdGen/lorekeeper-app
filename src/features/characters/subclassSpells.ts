import type { Character } from '../../db/characters';
import type { CharacterSpell } from '../../db/characterSpells';
import { customOriginName } from '../../db/customOrigins';
import { listSpells, srdCounterpartSlug, type Locale } from '../../db/spells';
import type { SqlDatabase } from '../../db/types';
import type { ClassId } from '../../rules/classes';
import { getCustomOptions } from '../../rules/customClasses';
import { preferredSpellSlug } from '../spells/edition';

/**
 * The spells of the sheet: those the character has (`own`) and those the user's subclasses and species give at its levels.
 * The latter are worked out here, never stored, and shown in the version of the character's mode. A spell it already
 * has, in either edition, is there once; one deleted since is left out.
 */
export async function withSubclassSpells(
  db: SqlDatabase,
  { id: characterId, classes, level: total, speciesRef, speciesOptionRef, spellRuleset }: Pick<Character, 'id' | 'classes' | 'level' | 'speciesRef' | 'speciesOptionRef' | 'spellRuleset'>,
  own: readonly CharacterSpell[],
  locale: Locale,
): Promise<CharacterSpell[]> {
  const options = getCustomOptions();
  const from = (ref: string | null, classId: ClassId | null, level: number) => {
    const option = options.get(ref ?? '');
    if (!option || option.classId !== classId) return [];
    return option.spells.filter((s) => s.level <= level).map(({ slug }) => ({ slug, classId, name: customOriginName(option, locale) }));
  };
  const given = [
    ...from(speciesRef, null, total),
    ...from(speciesOptionRef, null, total),
    ...classes.flatMap(({ classId, subclassRef, level }) => from(subclassRef, classId, level)),
  ];
  if (given.length === 0) return [...own];
  const found = await listSpells(db, { locale, slugs: given.flatMap(({ slug }) => [slug, srdCounterpartSlug(slug)]) });
  const bySlug = new Map(found.map((s) => [s.slug, s]));
  const seen = new Set(own.map((s) => s.spell.slug));
  const spells = [...own];
  for (const { slug, classId, name } of given) {
    const named = bySlug.get(slug);
    const other = srdCounterpartSlug(slug);
    if (!named || seen.has(slug) || seen.has(other)) continue;
    seen.add(slug);
    const spell = bySlug.get(preferredSpellSlug(named, bySlug.get(other) ?? null, spellRuleset))!;
    spells.push({
      id: -spell.id,
      characterId,
      spellId: spell.id,
      status: spell.level === 0 ? 'known' : 'always_prepared',
      sourceClass: classId,
      spell,
      subclass: name,
    });
  }
  return spells.sort((a, b) => a.spell.level - b.spell.level || a.spell.name.localeCompare(b.spell.name, locale));
}
