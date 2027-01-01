import { ABILITIES, abilityModifier, type Ability, type AbilityScores } from './abilities';
import { findDice, type DiceFormula } from './dice';

export const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];

export const DAMAGE_DICE = [4, 6, 8, 10, 12] as const;
export const MAX_DAMAGE_DICE = 10;
export const MAX_FLAT_DAMAGE = 10;

export interface DamageDice {
  count: number;
  /** 1: no die, a damage that is always the same (Unarmed Strike, Blowgun). */
  sides: (typeof DAMAGE_DICE)[number] | 1;
  type: DamageType | null;
}

/** What an attack is made of, so that its numbers follow the abilities and the level of the character. */
export interface AttackBuild {
  /** Added to the attack roll and to the damage; null for none. */
  ability: Ability | null;
  /** Adds the Proficiency Bonus to the attack roll. */
  proficient: boolean;
  dice: DamageDice;
  /** Magic bonus to the attack roll. */
  attackBonus: number;
  /** Magic bonus to the damage. */
  damageBonus: { kind: 'flat'; value: number } | ({ kind: 'dice' } & DamageDice) | null;
  /** The weapon of the SRD it was made from (`rules/weapons.ts`): says what can be added to it. */
  weapon?: string;
}

export const DEFAULT_ATTACK_BUILD: AttackBuild = {
  ability: 'strength',
  proficient: true,
  dice: { count: 1, sides: 6, type: null },
  attackBonus: 0,
  damageBonus: null,
};

export interface DamagePart {
  formula: DiceFormula;
  type: DamageType | null;
}

/** The attack roll and the damage, one part per damage type: resistances apply to each. */
export function attackNumbers(build: AttackBuild, scores: AbilityScores, proficiency: number): { bonus: number; damage: DamagePart[] } {
  const modifier = build.ability === null ? 0 : abilityModifier(scores[build.ability]);
  const { dice, damageBonus } = build;
  const term = ({ count, sides }: DamageDice) => ({ count, sides, sign: 1 as const });
  const fixed = dice.sides === 1 ? dice.count : 0;
  const base: DamagePart = {
    formula: { terms: fixed ? [] : [term(dice)], constant: fixed + modifier + (damageBonus?.kind === 'flat' ? damageBonus.value : 0) },
    type: dice.type,
  };
  const damage = [base];
  if (damageBonus?.kind === 'dice') {
    if (damageBonus.type === null || damageBonus.type === dice.type) base.formula.terms.push(term(damageBonus));
    else damage.push({ formula: { terms: [term(damageBonus)], constant: 0 }, type: damageBonus.type });
  }
  return { bonus: modifier + (build.proficient ? proficiency : 0) + build.attackBonus, damage };
}

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const among = (list: readonly unknown[], v: unknown) => list.includes(v);

const isDamageDice = (v: unknown): boolean =>
  isObject(v) && isInt(v.count, 1, MAX_DAMAGE_DICE) && (v.sides === 1 || among(DAMAGE_DICE, v.sides)) && (v.type === null || among(DAMAGE_TYPES, v.type));

export function isAttackBuild(v: unknown): v is AttackBuild {
  if (!isObject(v)) return false;
  const bonus = v.damageBonus;
  return (
    (v.ability === null || among(ABILITIES, v.ability)) &&
    typeof v.proficient === 'boolean' &&
    isDamageDice(v.dice) &&
    isInt(v.attackBonus, -99, 99) &&
    (v.weapon === undefined || (typeof v.weapon === 'string' && /^[a-z-]+$/.test(v.weapon))) &&
    (bonus === null ||
      (isObject(bonus) && (bonus.kind === 'flat' ? isInt(bonus.value, 1, MAX_FLAT_DAMAGE) : bonus.kind === 'dice' && isDamageDice(bonus))))
  );
}

/** English and French, as typed or read from a sheet. */
const TYPE_WORDS: Record<DamageType, string> = {
  acid: 'acid',
  bludgeoning: 'bludgeon|contondant',
  cold: 'cold|froid',
  fire: 'fire|feu',
  force: 'force',
  lightning: 'lightning|foudre',
  necrotic: 'n[eé]crot',
  piercing: 'pierc|perforant',
  poison: 'poison',
  psychic: 'psych',
  radiant: 'radiant',
  slashing: 'slash|tranchant',
  thunder: 'thunder|tonnerre',
};

/** The damage types named in a free text, in its order. */
function findDamageTypes(text: string): DamageType[] {
  return DAMAGE_TYPES.map((type) => ({ type, at: text.search(new RegExp(TYPE_WORDS[type], 'i')) }))
    .filter((found) => found.at !== -1)
    .sort((a, b) => a.at - b.at)
    .map((found) => found.type);
}

/**
 * A build that gives back the numbers of an attack typed by hand. The ability is the first one whose modifier and
 * Proficiency Bonus explain both numbers (Strength, then Dexterity); else Strength, and the rest is a magic bonus.
 */
export function inferAttackBuild(
  attack: { attackBonus: number | null; damage: string; damageType: string },
  scores: AbilityScores,
  proficiency: number,
): AttackBuild {
  const [first, second] = findDice(attack.damage);
  const types = findDamageTypes(`${attack.damage} ${attack.damageType}`);
  const diceOf = (term: { count: number; sides: number; sign: number } | undefined, type: DamageType | null): DamageDice | null => {
    const dice = term && term.sign === 1 ? { count: term.count, sides: term.sides, type } : null;
    return dice && isDamageDice(dice) ? (dice as DamageDice) : null;
  };
  const dice = diceOf(first?.terms[0], types[0] ?? null) ?? { ...DEFAULT_ATTACK_BUILD.dice, type: types[0] ?? null };
  const extra = first?.terms[1] ? diceOf(first.terms[1], types[0] ?? null) : diceOf(second?.terms[0], types[1] ?? null);

  const constant = first?.constant ?? null;
  const explains = (ability: Ability, proficient: boolean) => {
    const modifier = abilityModifier(scores[ability]);
    return (
      (constant === null || constant === modifier) &&
      (attack.attackBonus === null || attack.attackBonus === modifier + (proficient ? proficiency : 0))
    );
  };
  const exact = [true, false].flatMap((proficient) => ABILITIES.map((ability) => ({ ability, proficient }))).find((c) => explains(c.ability, c.proficient));
  const { ability, proficient } = exact ?? { ability: 'strength' as const, proficient: true };
  const modifier = abilityModifier(scores[ability]);
  const flat = constant === null ? 0 : constant - modifier;
  return {
    ability,
    proficient,
    dice,
    attackBonus: attack.attackBonus === null ? 0 : attack.attackBonus - modifier - (proficient ? proficiency : 0),
    damageBonus: extra ? { kind: 'dice', ...extra } : isInt(flat, 1, MAX_FLAT_DAMAGE) ? { kind: 'flat', value: flat } : null,
  };
}
