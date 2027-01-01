import { loadSrdClass } from '../data/classes';
import { loadSrd51Class } from '../data/classes51';
import { loadSrdEquipment, type Weapon } from '../data/equipment';
import { abilityModifier, type Ability, type AbilityScores } from './abilities';
import { DEFAULT_ATTACK_BUILD, type AttackBuild, type DamageDice } from './attacks';
import type { RulesEdition } from './spellcasting';

/** Dice that the SRD 5.1 prints otherwise; the weapons are those of the SRD 5.2.1. */
const DICE_2014: Record<string, Partial<Pick<Weapon, 'versatile'>> & { dice?: string }> = {
  lance: { dice: '1d12' },
  trident: { dice: '1d6', versatile: '1d8' },
  'war-pick': { versatile: null },
};

const UNARMED_ID = 'unarmed-strike';

/** SRD 5.1 and 5.2.1: 1 + Strength, bludgeoning. Not a weapon of the table, but attacked with as one. */
const UNARMED: Weapon = {
  id: UNARMED_ID,
  name: { en: 'Unarmed Strike', fr: 'Attaque à mains nues' },
  category: 'simple',
  kind: 'melee',
  damage: { dice: '1', type: 'bludgeoning' },
  properties: [],
  range: null,
  ammunition: null,
  versatile: null,
  twoHandedUnlessMounted: false,
  mastery: '',
  weight: { lb: null, kind: 'none', text: { en: '—', fr: '—' } },
  cost: { amount: 0, coin: 'cp' },
};

export const isUnarmed = (weapon: Pick<Weapon, 'id'> | null): boolean => weapon?.id === UNARMED_ID;

/** The Martial Arts die of a Monk of this level, as the class table gives it; null for anyone else. */
export function martialArtsDie(edition: RulesEdition, level: number): DamageDice['sides'] | null {
  if (level < 1) return null;
  const { levels } = edition === '2024' ? loadSrdClass('monk') : loadSrd51Class('monk');
  return Number(/\d+$/.exec(String(levels[level - 1]?.values['martial-arts']))?.[0] ?? 0) as DamageDice['sides'] || null;
}

/**
 * The Unarmed Strike of a Monk follows its level, so its numbers are not those stored: the Martial Arts die when it is
 * the better one, and the better of Strength and Dexterity. Any other attack as it is.
 */
export function withMartialArts(
  build: AttackBuild,
  { edition, classes, abilities }: { edition: RulesEdition; classes: readonly { classId: string; level: number }[]; abilities: AbilityScores },
): AttackBuild {
  const sides = build.weapon === UNARMED_ID ? martialArtsDie(edition, classes.find((c) => c.classId === 'monk')?.level ?? 0) : null;
  if (sides === null) return build;
  const physical = build.ability === 'strength' || build.ability === 'dexterity';
  return {
    ...build,
    ability: physical ? (abilityModifier(abilities.dexterity) > abilityModifier(abilities.strength) ? 'dexterity' : 'strength') : build.ability,
    dice: sides > build.dice.count * build.dice.sides ? { ...build.dice, count: 1, sides } : build.dice,
  };
}

const parseDice = (dice: string): Pick<DamageDice, 'count' | 'sides'> | null => {
  const m = /^(\d+)(?:d(4|6|8|10|12))?$/.exec(dice);
  return m && { count: Number(m[1]), sides: Number(m[2] ?? 1) as DamageDice['sides'] };
};

const inEdition = (weapon: Weapon, edition: RulesEdition): Weapon => {
  const old = edition === '2014' ? DICE_2014[weapon.id] : undefined;
  return old ? { ...weapon, damage: { ...weapon.damage, dice: old.dice ?? weapon.damage.dice }, versatile: old.versatile === undefined ? weapon.versatile : old.versatile } : weapon;
};

const allWeapons = (): Weapon[] => [UNARMED, ...loadSrdEquipment().weapons];

/** The weapons an attack can be made from, and the Unarmed Strike. */
export const weaponsOf = (edition: RulesEdition): Weapon[] => allWeapons().map((w) => inEdition(w, edition));

/** As the SRD table sorts them. */
export const WEAPON_GROUPS = ['simple_melee', 'simple_ranged', 'martial_melee', 'martial_ranged'] as const;
export type WeaponGroup = (typeof WEAPON_GROUPS)[number];
export const weaponGroup = ({ category, kind }: Pick<Weapon, 'category' | 'kind'>): WeaponGroup => `${category}_${kind}`;

export const findWeapon = (id: string | undefined): Weapon | null => (id === undefined ? null : (allWeapons().find((w) => w.id === id) ?? null));

/** Strength for a melee weapon, Dexterity for a ranged one, the better of the two with Finesse (Strength when equal: Rage needs it). */
function weaponAbility(weapon: Weapon, scores: AbilityScores): Ability {
  if (weapon.properties.includes('finesse')) return abilityModifier(scores.dexterity) > abilityModifier(scores.strength) ? 'dexterity' : 'strength';
  return weapon.kind === 'ranged' ? 'dexterity' : 'strength';
}

/** The attack of a weapon held in one hand, for a character proficient with it. */
export const weaponBuild = (weapon: Weapon, scores: AbilityScores): AttackBuild => ({
  ...DEFAULT_ATTACK_BUILD,
  ability: weaponAbility(weapon, scores),
  dice: { ...DEFAULT_ATTACK_BUILD.dice, ...parseDice(weapon.damage.dice), type: weapon.damage.type },
  weapon: weapon.id,
});
