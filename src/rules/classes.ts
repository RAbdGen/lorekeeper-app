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

export type ClassId = (typeof CLASS_IDS)[number];

/**
 * - `full`: Spellcasting feature, every level counts for the Multiclass Spellcaster table.
 * - `half`: Spellcasting feature, half the levels (rounded up) count.
 * - `pact`: Pact Magic (Warlock), separate slots.
 * - `none`: no spellcasting from the class itself.
 */
export type CasterProgression = 'full' | 'half' | 'pact' | 'none';

export interface ClassSpellcasting {
  progression: CasterProgression;
  /** Spellcasting ability, null when the class does not cast spells. */
  ability: Ability | null;
}

/**
 * SRD 5.2.1: "Spellcasting Ability" paragraph of each class (Bard p. 36,
 * Cleric, Druid, Paladin, Ranger, Sorcerer, Warlock, Wizard), and the
 * Multiclassing "Spell Slots" rule (PDF p. 25) for full / half casters.
 */
export const CLASS_SPELLCASTING: Record<ClassId, ClassSpellcasting> = {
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
export function classIdsByName(nameOf: (id: ClassId) => string, locale: string): ClassId[] {
  return [...CLASS_IDS].sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale));
}

export function isClassId(value: string): value is ClassId {
  return (CLASS_IDS as readonly string[]).includes(value);
}

export function spellcastingAbility(classId: ClassId): Ability | null {
  return CLASS_SPELLCASTING[classId].ability;
}
