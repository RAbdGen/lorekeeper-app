import { abilityModifier, type AbilityScores } from './abilities';
import { withOverride, type ComputedValue } from './skills';

/**
 * Initiative = Dexterity modifier (SRD 5.2.1 "Character Creation", PDF p. 22:
 * "Write your Dexterity modifier in the Initiative space") plus a stored
 * adjustment for whatever else applies (Alert feat, magic item…).
 */
export function initiativeBonus(scores: AbilityScores, adjustment: number): number {
  return abilityModifier(scores.dexterity) + adjustment;
}

/**
 * Armor Class without armor or shield: 10 + Dexterity modifier (SRD 5.2.1,
 * PDF p. 22). Armor is not modeled yet, so a real sheet almost always sets the
 * override; the computed value is the fallback and the hint.
 */
export function armorClass(scores: AbilityScores, override?: number | null): ComputedValue {
  return withOverride(10 + abilityModifier(scores.dexterity), override);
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
