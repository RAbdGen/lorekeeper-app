export const ABILITIES = [
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma',
] as const;

export type Ability = (typeof ABILITIES)[number];

export type AbilityScores = Record<Ability, number>;

export const DEFAULT_ABILITY_SCORES: AbilityScores = {
  strength: 10,
  dexterity: 10,
  constitution: 10,
  intelligence: 10,
  wisdom: 10,
  charisma: 10,
};

/** Scores covered by the SRD 5.2.1 "Ability Modifiers" table (PDF p. 6): 1 to 30. */
export const MIN_ABILITY_SCORE = 1;
export const MAX_ABILITY_SCORE = 30;

/**
 * Ability modifier, SRD 5.2.1 "Ability Modifiers" table (PDF p. 6):
 * 1 → −5, 8–9 → −1, 10–11 → +0, 20–21 → +5, 30 → +10,
 * i.e. floor((score − 10) / 2).
 */
export function abilityModifier(score: number): number {
  if (!Number.isInteger(score) || score < MIN_ABILITY_SCORE || score > MAX_ABILITY_SCORE) {
    throw new RangeError(`Invalid ability score: ${score}`);
  }
  return Math.floor((score - 10) / 2);
}
