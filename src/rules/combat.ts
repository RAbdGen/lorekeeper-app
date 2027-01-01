import { abilityModifier, type Ability, type AbilityScores } from './abilities';
import { isSrdClassId, type ClassId } from './classes';
import { getCustomClasses } from './customClasses';
import { withOverride, type ComputedValue } from './skills';
import type { RulesEdition } from './spellcasting';

/**
 * Initiative = Dexterity modifier (SRD 5.2.1 "Character Creation", PDF p. 22:
 * "Write your Dexterity modifier in the Initiative space") plus a stored
 * adjustment for whatever else applies (Alert feat, magic item…).
 */
export function initiativeBonus(scores: AbilityScores, adjustment: number): number {
  return abilityModifier(scores.dexterity) + adjustment;
}

/** Armor Class without armor that a class gives: `base` plus the modifiers of `abilities`. */
export interface UnarmoredDefense {
  base: number;
  abilities: readonly Ability[];
}

const NO_ARMOR: UnarmoredDefense = { base: 10, abilities: ['dexterity'] };

/** What the classes of a character offer without armor: SRD "Unarmored Defense", "Draconic Resilience", and the user's own classes. */
export function unarmoredDefenses(
  edition: RulesEdition,
  classes: readonly { classId: ClassId; level: number; subclassRef?: string | null }[],
): UnarmoredDefense[] {
  return classes.flatMap(({ classId, level, subclassRef }): UnarmoredDefense[] => {
    if (!isSrdClassId(classId)) {
      const own = getCustomClasses().get(classId)?.unarmoredDefense;
      return own ? [own] : [];
    }
    if (classId === 'monk') return [{ base: 10, abilities: ['dexterity', 'wisdom'] }];
    if (classId === 'barbarian') return [{ base: 10, abilities: ['dexterity', 'constitution'] }];
    if (classId !== 'sorcerer') return [];
    if (edition === '2014') return subclassRef === 'srd:2014:draconic-bloodline' ? [{ base: 13, abilities: ['dexterity'] }] : [];
    return subclassRef === 'srd:2024:draconic-sorcery' && level >= 3 ? [{ base: 10, abilities: ['dexterity', 'charisma'] }] : [];
  });
}

/**
 * Armor Class without armor or shield: 10 + Dexterity modifier (SRD 5.2.1, PDF p. 22), or the best of `defenses`.
 * Armor is not modeled yet: a character who wears some sets the override.
 */
export function armorClass(scores: AbilityScores, override?: number | null, defenses: readonly UnarmoredDefense[] = []): ComputedValue {
  const totals = [NO_ARMOR, ...defenses].map((d) => d.abilities.reduce((sum, a) => sum + abilityModifier(scores[a]), d.base));
  return withOverride(Math.max(...totals), override);
}

/**
 * Speeds are stored in feet: the English rules (2014 and 2024) and every
 * Speed in the SRD are multiples of 5 ft, which stay integers, while the
 * French books use 1.5 m per 5 ft (9 m for 30 ft), which do not. The French
 * convention is exact both ways: 1 ft = 0.3 m.
 */
export const METERS_PER_FOOT = 0.3;

export function feetToMeters(feet: number): number {
  return Math.round(feet * METERS_PER_FOOT * 10) / 10;
}

/** Meters (as written on a French sheet) to stored feet, rounded to the nearest foot. */
export function metersToFeet(meters: number): number {
  return Math.round(meters / METERS_PER_FOOT);
}

/** Signed modifier as printed on a sheet: +3, +0, −1 (true minus sign). */
export function formatModifier(value: number): string {
  return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}
