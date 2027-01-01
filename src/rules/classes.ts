import type { Ability } from './abilities';

/** The twelve classes of the SRD 5.2.1. Codes are language-neutral; the UI translates them. */
export const CLASS_IDS = [
  'barbarian',
  'bard',
  'cleric',
  'druid',
  'fighter',
  'monk',
  'paladin',
  'ranger',
  'rogue',
  'sorcerer',
  'warlock',
  'wizard',
] as const;

export type SrdClassId = (typeof CLASS_IDS)[number];
/** One of the user's own classes: `custom-<id>` of `custom_classes`. */
export type CustomClassId = `custom-${number}`;
export type ClassId = SrdClassId | CustomClassId;

/**
 * - `full`: Spellcasting feature, every level counts for the Multiclass Spellcaster table.
 * - `half`: Spellcasting feature, half the levels (rounded up) count.
 * - `pact`: Pact Magic (Warlock), separate slots.
 * - `none`: no spellcasting from the class itself.
 */
export type CasterProgression = 'full' | 'half' | 'pact' | 'none';

/**
 * Spell slots by class level (20 lines), one digit per spell level: "432" is four of level 1, three of level 2, two of
 * level 3; "" is none.
 */
export type SlotTable = readonly string[];

export interface ClassSpellcasting {
  progression: CasterProgression;
  /** Spellcasting ability, null when the class does not cast spells. */
  ability: Ability | null;
  /** One of the user's own classes, `half` or `full`: its own slots instead of the usual table. */
  slots?: SlotTable | null;
}

/**
 * SRD 5.2.1: "Spellcasting Ability" paragraph of each class (Bard p. 36,
 * Cleric, Druid, Paladin, Ranger, Sorcerer, Warlock, Wizard), and the
 * Multiclassing "Spell Slots" rule (PDF p. 25) for full / half casters.
 */
export const CLASS_SPELLCASTING: Record<SrdClassId, ClassSpellcasting> = {
  barbarian: { progression: 'none', ability: null },
  bard: { progression: 'full', ability: 'charisma' },
  cleric: { progression: 'full', ability: 'wisdom' },
  druid: { progression: 'full', ability: 'wisdom' },
  fighter: { progression: 'none', ability: null },
  monk: { progression: 'none', ability: null },
  paladin: { progression: 'half', ability: 'charisma' },
  ranger: { progression: 'half', ability: 'wisdom' },
  rogue: { progression: 'none', ability: null },
  sorcerer: { progression: 'full', ability: 'charisma' },
  warlock: { progression: 'pact', ability: 'charisma' },
  wizard: { progression: 'full', ability: 'intelligence' },
};

/** `CLASS_IDS` follows the English names; a list on screen follows the names it shows. */
export function classIdsByName(nameOf: (id: ClassId) => string, locale: string, ids: readonly ClassId[] = CLASS_IDS): ClassId[] {
  return [...ids].sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale));
}

export function isSrdClassId(value: string): value is SrdClassId {
  return (CLASS_IDS as readonly string[]).includes(value);
}

export function isCustomClassId(value: string): value is CustomClassId {
  return /^custom-[1-9][0-9]*$/.test(value);
}

export const customClassId = (id: number): CustomClassId => `custom-${id}`;

/** The `<id>` of `custom-<id>`, null for any other class. */
export const customClassNumber = (classId: string): number | null => (isCustomClassId(classId) ? Number(classId.slice(7)) : null);

/** A well-formed class id; one of the user's own may no longer exist. */
export function isClassId(value: string): value is ClassId {
  return isSrdClassId(value) || isCustomClassId(value);
}

export function spellcastingAbility(classId: SrdClassId): Ability | null {
  return CLASS_SPELLCASTING[classId].ability;
}
