import { ABILITIES, abilityModifier, type Ability, type AbilityScores } from './abilities';
import { DAMAGE_DICE, DAMAGE_TYPES, type DamageDice, type DamageType } from './attacks';
import type { DiceFormula } from './dice';

export const BONUS_WEAPONS = ['any', 'melee', 'ranged', 'sneak'] as const;
/** `sneak`: with Finesse or ranged, as Sneak Attack. */
export type BonusWeapons = (typeof BONUS_WEAPONS)[number];

/** What a feature typed by the user adds to an attack. */
export interface FeatureBonus {
  target: 'damage' | 'attack';
  /** `count` 0: no dice. */
  count: number;
  sides: DamageDice['sides'];
  flat: number;
  /** Its modifier is added as well. */
  ability: Ability | null;
  /** One more die (or point, without dice) each time this many levels are gained. 0: never. */
  every: number;
  /** Null: the type of the weapon. */
  type: DamageType | null;
  weapons: BonusWeapons;
  /** On every attack; otherwise the player says so as it is rolled. */
  always: boolean;
}

export const DEFAULT_BONUS: FeatureBonus = { target: 'damage', count: 1, sides: 6, flat: 0, ability: null, every: 0, type: null, weapons: 'any', always: false };
export const MAX_BONUS_DICE = 20;
export const MAX_BONUS_FLAT = 20;

const isInt = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export function isFeatureBonus(value: unknown): value is FeatureBonus {
  if (typeof value !== 'object' || value === null) return false;
  const b = value as FeatureBonus;
  return (
    (b.target === 'damage' || b.target === 'attack') &&
    isInt(b.count, 0, MAX_BONUS_DICE) &&
    (DAMAGE_DICE as readonly number[]).includes(b.sides) &&
    isInt(b.flat, -MAX_BONUS_FLAT, MAX_BONUS_FLAT) &&
    (b.ability === null || ABILITIES.includes(b.ability)) &&
    isInt(b.every, 0, 20) &&
    (b.type === null || DAMAGE_TYPES.includes(b.type)) &&
    BONUS_WEAPONS.includes(b.weapons) &&
    typeof b.always === 'boolean'
  );
}

/** The stored bonus or null, undefined when the text is neither. */
export function parseFeatureBonus(json: string | undefined): FeatureBonus | null | undefined {
  try {
    const value: unknown = JSON.parse(json ?? 'null');
    return value === null || isFeatureBonus(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Only the fields of a bonus, in a fixed order, as stored. */
export const bonusFields = ({ target, count, sides, flat, ability, every, type, weapons, always }: FeatureBonus): FeatureBonus => ({
  target, count, sides, flat, ability, every, type, weapons, always,
});

/** What it adds `gained` levels after the one that gives it. */
export function bonusFormula({ count, sides, flat, ability, every }: FeatureBonus, gained: number, scores: AbilityScores): DiceFormula {
  const steps = every > 0 ? Math.floor(Math.max(0, gained) / every) : 0;
  const dice = count > 0 ? count + steps : 0;
  return {
    terms: dice > 0 ? [{ count: dice, sides, sign: 1 }] : [],
    constant: flat + (count > 0 ? 0 : steps) + (ability ? abilityModifier(scores[ability]) : 0),
  };
}
