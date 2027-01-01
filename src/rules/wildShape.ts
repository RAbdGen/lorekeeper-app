import { loadSrdBeasts, type Beast } from '../data/beasts';
import { ABILITIES, abilityModifier, type Ability, type AbilityScores } from './abilities';
import type { Defenses } from './defenses';
import { proficiencyBonus } from './proficiency';
import { SKILL_ABILITY, SKILL_IDS, checkBonus, type ProficiencyRank, type SkillId } from './skills';
import type { RulesEdition } from './spellcasting';
import { applyDamage, applyHealing, type Vitals } from './vitals';

/** The animal a druid is now. Stored with the character as JSON. */
export interface WildShape {
  /** `<edition>:<id>` of `data/beasts.ts`. */
  beast: string;
  /** Hit Points of the animal (2014). Null in 2024: the druid keeps its own. */
  hp: number | null;
}

export const beastKey = (beast: Pick<Beast, 'edition' | 'id'>): string => `${beast.edition}:${beast.id}`;

export const findBeast = (key: string | undefined): Beast | null =>
  key === undefined ? null : (loadSrdBeasts().find((b) => beastKey(b) === key) ?? null);

/** The stored shape; null for none, undefined when the text is neither. */
export function parseWildShape(json: string | undefined): WildShape | null | undefined {
  try {
    const value = JSON.parse(json ?? 'null') as WildShape | null;
    if (value === null) return null;
    const ok =
      typeof value === 'object' &&
      typeof value.beast === 'string' &&
      /^20(14|24):[a-z0-9-]+$/.test(value.beast) &&
      (value.hp === null || (Number.isInteger(value.hp) && value.hp >= 1 && value.hp <= 999));
    return ok ? { beast: value.beast, hp: value.hp } : undefined;
  } catch {
    return undefined;
  }
}

/** "1/4" → 0.25. */
export function challenge(cr: string): number {
  const [n, d] = cr.split('/').map(Number);
  return d ? n / d : n;
}

interface ShapeLimits {
  maxCr: number;
  fly: boolean;
  swim: boolean;
}

/** SRD 5.1 and 5.2.1, Druid, "Beast Shapes" tables. Null before level 2. Only 2014 forbids a Swim Speed, until level 4. */
export function shapeLimits(edition: RulesEdition, druidLevel: number): ShapeLimits | null {
  if (druidLevel < 2) return null;
  return {
    maxCr: druidLevel >= 8 ? 1 : druidLevel >= 4 ? 0.5 : 0.25,
    fly: druidLevel >= 8,
    swim: edition === '2024' || druidLevel >= 4,
  };
}

const allows = (limits: ShapeLimits, beast: Beast): boolean =>
  challenge(beast.cr) <= limits.maxCr &&
  (limits.fly || (beast.speeds.fly === undefined && !beast.speeds.climbOrFly)) &&
  (limits.swim || beast.speeds.swim === undefined);

/** The animals of the edition: those the level allows, or all of them (a subclass or a DM may allow more). Never a swarm. */
export function shapesFor(edition: RulesEdition, druidLevel: number, all: boolean): Beast[] {
  const limits = shapeLimits(edition, druidLevel);
  return loadSrdBeasts().filter((b) => b.edition === edition && !b.swarm && (all || (limits !== null && allows(limits, b))));
}

interface ShapedSheet {
  level: number;
  abilities: AbilityScores;
  armorClassOverride: number | null;
  defenses: Defenses;
  skills: Record<SkillId, { rank: ProficiencyRank; override: number | null }>;
  savingThrows: Record<Ability, { proficient: boolean; override: number | null }>;
}

const MENTAL: readonly Ability[] = ['intelligence', 'wisdom', 'charisma'];

/**
 * The sheet while in the form (same rule in both editions): the scores and the Armor Class of the animal, but the
 * Intelligence, Wisdom and Charisma of the druid, who keeps its proficiencies; a skill or a save of the animal is used
 * when it is higher.
 */
export function shapedSheet<T extends ShapedSheet>(sheet: T, beast: Beast): T {
  const abilities = Object.fromEntries(ABILITIES.map((a) => [a, (MENTAL.includes(a) ? sheet : beast).abilities[a]])) as AbilityScores;
  const pb = proficiencyBonus(Math.max(1, sheet.level));
  // A total typed for the body of the druid says nothing about the one of the animal.
  const best = (ability: Ability, rank: ProficiencyRank, typed: number | null, ofBeast: number | undefined): number | null => {
    const kept = MENTAL.includes(ability) ? typed : null;
    const own = kept ?? checkBonus(abilityModifier(abilities[ability]), pb, rank);
    return ofBeast !== undefined && ofBeast > own ? ofBeast : kept;
  };
  return {
    ...sheet,
    abilities,
    armorClassOverride: beast.ac,
    // What is worn melds into the form; the spells stay.
    defenses: { ...sheet.defenses, armor: null, shield: false },
    skills: Object.fromEntries(
      SKILL_IDS.map((s) => [s, { ...sheet.skills[s], override: best(SKILL_ABILITY[s], sheet.skills[s].rank, sheet.skills[s].override, beast.skills[s]) }]),
    ) as T['skills'],
    savingThrows: Object.fromEntries(
      ABILITIES.map((a) => [a, { ...sheet.savingThrows[a], override: best(a, sheet.savingThrows[a].proficient ? 1 : 0, sheet.savingThrows[a].override, beast.saves[a]) }]),
    ) as T['savingThrows'],
  };
}

interface ShapedVitals {
  vitals: Vitals;
  shape: WildShape | null;
}

/**
 * Damage in the form. 2014: temporary Hit Points, then those of the animal; at 0 the druid is back, and what is left
 * over goes through. 2024: the druid's own, and the form ends at 0.
 */
export function damageShaped(v: Vitals, shape: WildShape, amount: number, critical = false): ShapedVitals {
  if (shape.hp === null) {
    const vitals = applyDamage(v, amount, critical);
    return { vitals, shape: vitals.hpCurrent > 0 ? shape : null };
  }
  const absorbed = Math.min(v.hpTemp, Math.max(0, Math.trunc(amount)));
  const through = Math.max(0, Math.trunc(amount)) - absorbed;
  const vitals = { ...v, hpTemp: v.hpTemp - absorbed };
  if (through < shape.hp) return { vitals, shape: { ...shape, hp: shape.hp - through } };
  return { vitals: through === shape.hp ? vitals : applyDamage(vitals, through - shape.hp, critical), shape: null };
}

export function healShaped(v: Vitals, shape: WildShape, amount: number): ShapedVitals {
  if (shape.hp === null) return { vitals: applyHealing(v, amount), shape };
  const max = findBeast(shape.beast)?.hp.average ?? shape.hp;
  return { vitals: v, shape: { ...shape, hp: Math.max(shape.hp, Math.min(max, shape.hp + Math.max(0, Math.trunc(amount)))) } };
}
