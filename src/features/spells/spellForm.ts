import {
  createCustomSpell,
  getSpell,
  updateUserSpell,
  type Locale,
  type Spell,
  type SpellSchool,
  type SpellText,
  type SpellTranslations,
} from '../../db/spells';
import type { SqlDatabase } from '../../db/types';
import type { ClassId } from '../../rules/classes';

/** The spell form as typed. `level` and `school` are null until chosen: neither has an honest default. */
export interface SpellDraft {
  name: string;
  level: number | null;
  school: SpellSchool | null;
  classes: ClassId[];
  ritual: boolean;
  concentration: boolean;
  verbal: boolean;
  somatic: boolean;
  material: boolean;
  materialText: string;
  castingTime: string;
  range: string;
  duration: string;
  description: string;
  higherLevels: string;
}

export const emptySpellDraft = (classId?: ClassId | null): SpellDraft => ({
  name: '',
  level: null,
  school: null,
  classes: classId ? [classId] : [],
  ritual: false,
  concentration: false,
  verbal: false,
  somatic: false,
  material: false,
  materialText: '',
  castingTime: '',
  range: '',
  duration: '',
  description: '',
  higherLevels: '',
});

export const spellToDraft = (spell: Spell): SpellDraft => ({
  name: spell.name,
  level: spell.level,
  school: spell.school,
  classes: [...spell.classes],
  ritual: spell.ritual,
  concentration: spell.concentration,
  ...spell.components,
  materialText: spell.material ?? '',
  castingTime: spell.castingTime,
  range: spell.range,
  duration: spell.duration,
  description: spell.description,
  higherLevels: spell.higherLevels ?? '',
});

const REQUIRED = ['name', 'level', 'school', 'castingTime', 'range', 'duration', 'description'] as const;
export type SpellDraftField = (typeof REQUIRED)[number];

/** The required fields still empty, in the order of the form. */
export function spellDraftErrors(draft: SpellDraft): SpellDraftField[] {
  return REQUIRED.filter((field) => {
    const value = draft[field];
    return value === null || (typeof value === 'string' && value.trim() === '');
  });
}

/**
 * What the form writes. `spell` is the one read in the language of the interface: `spell.locale` is the language
 * of the text on screen (the other one when there is no translation yet). `other` is the same spell read in the
 * other language.
 */
export type SpellFormTarget =
  | { kind: 'new'; locale: Locale }
  | { kind: 'edit'; spell: Spell }
  | { kind: 'copy'; spell: Spell; other: Spell | null };

const textOf = ({ name, castingTime, range, material, duration, description, higherLevels }: Spell): SpellText => ({
  name,
  castingTime,
  range,
  material,
  duration,
  description,
  higherLevels,
});

/** Saves a valid draft and returns the slug of the spell. Only the language of the form is rewritten. */
export async function saveSpellDraft(db: SqlDatabase, draft: SpellDraft, target: SpellFormTarget): Promise<string> {
  const { level, school } = draft;
  if (level === null || school === null || spellDraftErrors(draft).length > 0) throw new Error('Incomplete spell');
  const core = {
    level,
    school,
    classes: draft.classes,
    ritual: draft.ritual,
    concentration: draft.concentration,
    components: { verbal: draft.verbal, somatic: draft.somatic, material: draft.material },
  };
  const locale = target.kind === 'new' ? target.locale : target.spell.locale;
  const text: SpellText = {
    name: draft.name.trim(),
    castingTime: draft.castingTime.trim(),
    range: draft.range.trim(),
    material: draft.material ? draft.materialText.trim() || null : null,
    duration: draft.duration.trim(),
    description: draft.description.trim(),
    higherLevels: draft.higherLevels.trim() || null,
  };

  if (target.kind === 'edit') {
    await updateUserSpell(db, target.spell.id, { ...core, translations: { [locale]: text } });
    return target.spell.slug;
  }

  const translations: SpellTranslations = {};
  let origin = {};
  if (target.kind === 'copy') {
    const { spell, other } = target;
    if (other) translations[other.locale] = textOf(other);
    origin = { edition: spell.edition, baseSpellId: spell.source === 'srd' ? spell.id : spell.baseSpellId };
  }
  translations[locale] = text;
  const id = await createCustomSpell(db, { ...core, ...origin, translations });
  return (await getSpell(db, id, locale))!.slug;
}
