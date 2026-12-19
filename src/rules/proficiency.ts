export const MIN_CHARACTER_LEVEL = 1;
export const MAX_CHARACTER_LEVEL = 20;

/**
 * Proficiency Bonus by total character level, SRD 5.2.1 "Character
 * Advancement" table (PDF p. 23). With multiclassing it depends on the total
 * character level, not on a single class level (SRD 5.2.1, "Multiclassing").
 */
const PROFICIENCY_BY_LEVEL = [
  2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
] as const;

export function proficiencyBonus(characterLevel: number): number {
  assertCharacterLevel(characterLevel);
  return PROFICIENCY_BY_LEVEL[characterLevel - 1];
}

export function assertCharacterLevel(level: number): void {
  if (!Number.isInteger(level) || level < MIN_CHARACTER_LEVEL || level > MAX_CHARACTER_LEVEL) {
    throw new RangeError(`Invalid character level: ${level}`);
  }
}

/**
 * Experience Points needed for each character level, SRD 5.2.1 "Character
 * Advancement" table (PDF p. 23). Index 0 = level 1.
 */
export const XP_BY_LEVEL = [
  0, 300, 900, 2_700, 6_500, 14_000, 23_000, 34_000, 48_000, 64_000, 85_000, 100_000, 120_000, 140_000,
  165_000, 195_000, 225_000, 265_000, 305_000, 355_000,
] as const;

export function xpForLevel(characterLevel: number): number {
  assertCharacterLevel(characterLevel);
  return XP_BY_LEVEL[characterLevel - 1];
}

/** XP of the next level, null at level 20. */
export function nextLevelXp(characterLevel: number): number | null {
  assertCharacterLevel(characterLevel);
  return characterLevel === MAX_CHARACTER_LEVEL ? null : XP_BY_LEVEL[characterLevel];
}
