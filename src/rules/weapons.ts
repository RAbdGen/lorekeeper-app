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

const parseDice = (dice: string): Pick<DamageDice, 'count' | 'sides'> | null => {
  const m = /^(\d+)d(4|6|8|10|12)$/.exec(dice);
  return m && { count: Number(m[1]), sides: Number(m[2]) as DamageDice['sides'] };
};

const inEdition = (weapon: Weapon, edition: RulesEdition): Weapon => {
  const old = edition === '2014' ? DICE_2014[weapon.id] : undefined;
  return old ? { ...weapon, damage: { ...weapon.damage, dice: old.dice ?? weapon.damage.dice }, versatile: old.versatile === undefined ? weapon.versatile : old.versatile } : weapon;
};

/** The weapons an attack can be made from. Not the Blowgun: its damage has no die. */
export const weaponsOf = (edition: RulesEdition): Weapon[] =>
  loadSrdEquipment().weapons.filter((w) => parseDice(w.damage.dice) !== null).map((w) => inEdition(w, edition));

/** As the SRD table sorts them. */
export const WEAPON_GROUPS = ['simple_melee', 'simple_ranged', 'martial_melee', 'martial_ranged'] as const;
export type WeaponGroup = (typeof WEAPON_GROUPS)[number];
export const weaponGroup = ({ category, kind }: Pick<Weapon, 'category' | 'kind'>): WeaponGroup => `${category}_${kind}`;

export const findWeapon = (id: string | undefined): Weapon | null => (id === undefined ? null : (loadSrdEquipment().weapons.find((w) => w.id === id) ?? null));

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
