import { abilityModifier, type Ability, type AbilityScores } from './abilities';

/**
 * The 18 skills, SRD 5.2.1 "Skills" table (PDF p. 9; French SRD 5.2.1 p. 9,
 * table « Compétences »), with the ability each one is usually checked with.
 * Codes are language-neutral; the UI translates them. The list and the
 * abilities are identical in the 2014 rules.
 */
export const SKILL_ABILITY = {
  acrobatics: 'dexterity',
  'animal-handling': 'wisdom',
  arcana: 'intelligence',
  athletics: 'strength',
  deception: 'charisma',
  history: 'intelligence',
  insight: 'wisdom',
  intimidation: 'charisma',
  investigation: 'intelligence',
  medicine: 'wisdom',
  nature: 'intelligence',
  perception: 'wisdom',
  performance: 'charisma',
  persuasion: 'charisma',
  religion: 'intelligence',
  'sleight-of-hand': 'dexterity',
  stealth: 'dexterity',
  survival: 'wisdom',
} as const satisfies Record<string, Ability>;

export type SkillId = keyof typeof SKILL_ABILITY;

/** Alphabetical order of the English codes. Screens sort by translated name. */
export const SKILL_IDS = Object.keys(SKILL_ABILITY) as SkillId[];

export function isSkillId(value: string): value is SkillId {
  return Object.prototype.hasOwnProperty.call(SKILL_ABILITY, value);
}

export function skillAbility(skill: SkillId): Ability {
  return SKILL_ABILITY[skill];
}

/**
 * How many times the Proficiency Bonus is added: 0 (none), 1 (proficiency),
 * 2 (Expertise, SRD 5.2.1 Rules Glossary: "Expertise ... doubles the
 * Proficiency Bonus"). Stored as such in SQLite.
 */
export const PROFICIENCY_RANKS = [0, 1, 2] as const;
export type ProficiencyRank = (typeof PROFICIENCY_RANKS)[number];

export function isProficiencyRank(value: number): value is ProficiencyRank {
  return value === 0 || value === 1 || value === 2;
}

/**
 * Bonus of a d20 Test: ability modifier + Proficiency Bonus × rank
 * (SRD 5.2.1 "Proficiency": the bonus can be multiplied once, never added twice).
 */
export function checkBonus(abilityMod: number, profBonus: number, rank: ProficiencyRank): number {
  return abilityMod + profBonus * rank;
}

/** A value that is computed by the rules unless a manual (imported) total replaces it. */
export interface ComputedValue {
  value: number;
  /** The rules' result, shown as a hint next to an override. */
  computed: number;
  overridden: boolean;
}

export function withOverride(computed: number, override: number | null | undefined): ComputedValue {
  return override == null
    ? { value: computed, computed, overridden: false }
    : { value: override, computed, overridden: true };
}

export function skillBonus(
  scores: AbilityScores,
  profBonus: number,
  skill: SkillId,
  rank: ProficiencyRank,
  override?: number | null,
): ComputedValue {
  return withOverride(checkBonus(abilityModifier(scores[skillAbility(skill)]), profBonus, rank), override);
}

/** Saving throws: proficiency only (no Expertise), SRD 5.2.1 "Saving Throws". */
export function savingThrowBonus(
  scores: AbilityScores,
  profBonus: number,
  ability: Ability,
  proficient: boolean,
  override?: number | null,
): ComputedValue {
  return withOverride(checkBonus(abilityModifier(scores[ability]), profBonus, proficient ? 1 : 0), override);
}

/**
 * Passive Perception = 10 + Wisdom (Perception) check modifier
 * (SRD 5.2.1 "Character Creation", PDF p. 22). Uses the Perception bonus as
 * shown on the sheet, so a Perception override flows into it; Advantage
 * (+5) is not modeled and goes through `override`.
 */
export function passivePerception(perceptionBonus: number, override?: number | null): ComputedValue {
  return withOverride(10 + perceptionBonus, override);
}
