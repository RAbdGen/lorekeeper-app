import { loadSrdClass } from '../data/classes';
import { loadSrd51Class } from '../data/classes51';
import type { LocalizedText } from '../data/origins';
import type { AttackBuild, DamageType } from './attacks';
import type { DiceFormula } from './dice';
import type { RulesEdition, SlotLevel } from './spellcasting';
import { findWeapon } from './weapons';

/** Damage that a class adds to an attack that hits, when the player says so (or always). */
export interface AttackRider {
  id: 'sneak_attack' | 'rage' | 'radiant_strikes';
  name: LocalizedText;
  formula: DiceFormula;
  /** Null: the type of the weapon. */
  type: DamageType | null;
  /** On every hit: nothing to choose. */
  always: boolean;
}

export interface AttackRiders {
  riders: AttackRider[];
  /** The character can spend a spell slot on a Divine Smite. */
  smite: LocalizedText | null;
}

type Classes = readonly { classId: string; level: number }[];

const dice = (count: number, sides: number): DiceFormula => ({ terms: [{ count, sides, sign: 1 }], constant: 0 });

/**
 * What the classes of the character can add to this attack. An attack typed by hand, or not made from a weapon of the
 * list, is not judged: everything it could have is offered. The numbers are those of the class at its level.
 */
export function attackRiders(edition: RulesEdition, classes: Classes, build: AttackBuild | null): AttackRiders {
  const levelOf = (id: string) => classes.find((c) => c.classId === id)?.level ?? 0;
  const weapon = findWeapon(build?.weapon);
  const melee = weapon === null || weapon.kind === 'melee';
  const nameOf = (classId: 'rogue' | 'barbarian' | 'paladin', feature: string): LocalizedText =>
    (edition === '2024' ? loadSrdClass(classId) : loadSrd51Class(classId)).features.find((f) => f.id === feature)!.name;
  const riders: AttackRider[] = [];

  const rogue = levelOf('rogue');
  // Both SRD, Rogue, "Sneak Attack": a Finesse or a Ranged weapon; 1d6, one more at each odd level.
  if (rogue > 0 && (weapon === null || weapon.kind === 'ranged' || weapon.properties.includes('finesse'))) {
    riders.push({ id: 'sneak_attack', name: nameOf('rogue', 'sneak-attack'), formula: dice(Math.ceil(rogue / 2), 6), type: null, always: false });
  }

  const barbarian = levelOf('barbarian');
  // Both SRD, Barbarian, "Rage": an attack using Strength, and a melee one in 2014. The bonus is a column of the table.
  if (barbarian > 0 && (build === null || build.ability === 'strength') && (melee || edition === '2024')) {
    const table = edition === '2024' ? loadSrdClass('barbarian') : loadSrd51Class('barbarian');
    const bonus = Number(table.levels[barbarian - 1]?.values['rage-damage'] ?? 0);
    riders.push({ id: 'rage', name: nameOf('barbarian', 'rage'), formula: { terms: [], constant: bonus }, type: null, always: false });
  }

  const paladin = levelOf('paladin');
  // SRD 5.2.1 "Radiant Strikes", SRD 5.1 "Improved Divine Smite".
  if (paladin >= 11 && melee) {
    const feature = edition === '2024' ? 'radiant-strikes' : 'improved-divine-smite';
    riders.push({ id: 'radiant_strikes', name: nameOf('paladin', feature), formula: dice(1, 8), type: 'radiant', always: true });
  }
  return { riders, smite: paladin >= 2 && melee ? SMITE_NAME : null };
}

const SMITE_NAME: LocalizedText = { en: 'Divine Smite', fr: 'Châtiment divin' };

/** SRD 5.1, Paladin: 2d8, 1d8 more for each slot level above 1, 5d8 at most. SRD 5.2.1, the spell: no maximum. */
export const smiteDamage = (edition: RulesEdition, slotLevel: SlotLevel, fiendOrUndead: boolean): DiceFormula =>
  dice((edition === '2014' ? Math.min(5, slotLevel + 1) : slotLevel + 1) + (fiendOrUndead ? 1 : 0), 8);

/** The formula with the dice and the bonus of the others. */
export const addFormulas = (base: DiceFormula, others: readonly DiceFormula[]): DiceFormula => ({
  terms: [base, ...others].flatMap((f) => f.terms),
  constant: [base, ...others].reduce((sum, f) => sum + f.constant, 0),
});
