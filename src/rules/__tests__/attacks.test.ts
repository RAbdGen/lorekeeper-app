import { DEFAULT_ABILITY_SCORES } from '../abilities';
import { attackNumbers, DEFAULT_ATTACK_BUILD, inferAttackBuild, isAttackBuild, type AttackBuild } from '../attacks';
import { formatFormula } from '../dice';

const scores = { ...DEFAULT_ABILITY_SCORES, strength: 18, dexterity: 14, charisma: 8 };
const read = (build: AttackBuild, s = scores, pb = 2) => {
  const { bonus, damage } = attackNumbers(build, s, pb);
  return [bonus, ...damage.map((d) => `${formatFormula(d.formula)} ${d.type}`)];
};
const sword: AttackBuild = { ...DEFAULT_ATTACK_BUILD, dice: { count: 1, sides: 8, type: 'slashing' } };

describe('attackNumbers', () => {
  it('follows the ability and the Proficiency Bonus', () => {
    expect(read(sword)).toEqual([6, '1d8 + 4 slashing']);
    expect(read(sword, { ...scores, strength: 20 }, 3)).toEqual([8, '1d8 + 5 slashing']);
    expect(read({ ...sword, proficient: false })).toEqual([4, '1d8 + 4 slashing']);
    expect(read({ ...sword, ability: null })).toEqual([2, '1d8 slashing']);
    expect(read({ ...sword, ability: 'charisma' })).toEqual([1, '1d8 − 1 slashing']);
  });

  it('adds the magic bonuses, dice of another type apart', () => {
    expect(read({ ...sword, attackBonus: 1, damageBonus: { kind: 'flat', value: 2 } })).toEqual([7, '1d8 + 6 slashing']);
    expect(read({ ...sword, damageBonus: { kind: 'dice', count: 2, sides: 6, type: 'fire' } })).toEqual([6, '1d8 + 4 slashing', '2d6 fire']);
    expect(read({ ...sword, damageBonus: { kind: 'dice', count: 1, sides: 6, type: null } })).toEqual([6, '1d8 + 1d6 + 4 slashing']);
  });
});

describe('inferAttackBuild', () => {
  const infer = (attackBonus: number | null, damage: string, damageType = '') => inferAttackBuild({ attackBonus, damage, damageType }, scores, 2);

  it('finds the ability behind the numbers', () => {
    expect(infer(6, '1d6+4', 'Contondants')).toEqual({ ...DEFAULT_ATTACK_BUILD, dice: { count: 1, sides: 6, type: 'bludgeoning' } });
    expect(infer(4, '1d4+2', 'perforant')).toMatchObject({ ability: 'dexterity', proficient: true, attackBonus: 0, damageBonus: null });
    expect(infer(4, '1d8+4')).toMatchObject({ ability: 'strength', proficient: false });
  });

  it('keeps the totals when a magic bonus explains the rest', () => {
    expect(read(infer(7, '1d8+5', 'slashing'))).toEqual([7, '1d8 + 5 slashing']);
    expect(read(infer(6, '1d8 + 4 tranchants + 2d6 feu'))).toEqual([6, '1d8 + 4 slashing', '2d6 fire']);
  });

  it('falls back on the default for an empty or unreadable attack', () => {
    expect(infer(null, '')).toEqual(DEFAULT_ATTACK_BUILD);
    expect(infer(null, '1d7')).toMatchObject({ dice: { count: 1, sides: 6 } });
  });
});

it('checks a stored build', () => {
  expect(isAttackBuild(sword)).toBe(true);
  expect(isAttackBuild({ ...sword, damageBonus: { kind: 'dice', count: 2, sides: 6, type: 'fire' } })).toBe(true);
  for (const bad of [
    null,
    [],
    {},
    { ...sword, ability: 'luck' },
    { ...sword, dice: { ...sword.dice, count: 0 } },
    { ...sword, dice: { ...sword.dice, sides: 7 } },
    { ...sword, dice: { ...sword.dice, type: 'x' } },
    { ...sword, attackBonus: 1.5 },
    { ...sword, damageBonus: { kind: 'flat', value: 0 } },
    { ...sword, damageBonus: { kind: 'other' } },
  ]) {
    expect(isAttackBuild(bad)).toBe(false);
  }
});
