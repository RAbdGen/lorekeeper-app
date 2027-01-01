import { DEFAULT_ABILITY_SCORES } from '../abilities';
import { attackNumbers, isAttackBuild, type AttackBuild } from '../attacks';
import { addFormulas, attackRiders, smiteDamage } from '../attackRiders';
import { formatFormula } from '../dice';
import { findWeapon, weaponBuild, weaponsOf } from '../weapons';

const scores = { ...DEFAULT_ABILITY_SCORES, strength: 16, dexterity: 14 };
const build = (id: string, over = scores): AttackBuild => weaponBuild(weaponsOf('2024').find((w) => w.id === id)!, over);
const ids = (edition: '2024' | '2014', classId: string, level: number, attack: AttackBuild | null) => attackRiders(edition, [{ classId, level }], attack).riders.map((r) => r.id);
const formulas = (edition: '2024' | '2014', classId: string, levels: number[], attack: AttackBuild | null) =>
  levels.map((level) => formatFormula(attackRiders(edition, [{ classId, level }], attack).riders[0].formula));

describe('weapons', () => {
  it('all give an attack that can be stored', () => {
    for (const edition of ['2024', '2014'] as const) {
      expect(weaponsOf(edition)).toHaveLength(37);
      for (const w of weaponsOf(edition)) expect(isAttackBuild(JSON.parse(JSON.stringify(weaponBuild(w, scores))))).toBe(true);
    }
    expect(findWeapon('blowgun')).not.toBeNull();
    expect(isAttackBuild({ ...build('dagger'), weapon: 3 })).toBe(false);
  });

  it('use Strength, Dexterity at range, the better one with Finesse', () => {
    expect([build('longsword').ability, build('longbow').ability, build('dagger').ability, build('dagger', { ...scores, dexterity: 18 }).ability]).toEqual([
      'strength', 'dexterity', 'strength', 'dexterity',
    ]);
    const { bonus, damage } = attackNumbers(build('greatsword'), scores, 2);
    expect([bonus, formatFormula(damage[0].formula), damage[0].type]).toEqual([5, '2d6 + 3', 'slashing']);
  });

  it('keep the dice of the SRD 5.1 where they differ', () => {
    const dice = (edition: '2024' | '2014') => ['lance', 'trident'].map((id) => weaponsOf(edition).find((w) => w.id === id)!.damage.dice);
    expect([dice('2014'), dice('2024')]).toEqual([['1d12', '1d6'], ['1d10', '1d8']]);
  });
});

describe('what the classes add', () => {
  it('Sneak Attack: one die more at each odd level, with a Finesse or ranged weapon', () => {
    for (const edition of ['2024', '2014'] as const) {
      expect(formulas(edition, 'rogue', [1, 2, 3, 4, 5, 19, 20], build('dagger'))).toEqual(['1d6', '1d6', '2d6', '2d6', '3d6', '10d6', '10d6']);
      expect(ids(edition, 'rogue', 3, build('shortbow'))).toEqual(['sneak_attack']);
      expect(ids(edition, 'rogue', 3, build('mace'))).toEqual([]);
      // Typed by hand: the player knows.
      expect(ids(edition, 'rogue', 3, null)).toEqual(['sneak_attack']);
    }
  });

  it('Rage: grows with the level, with Strength, and not at range', () => {
    for (const edition of ['2024', '2014'] as const) {
      expect(formulas(edition, 'barbarian', [1, 8, 9, 15, 16, 20], build('greataxe'))).toEqual(['2', '2', '3', '3', '4', '4']);
      expect(ids(edition, 'barbarian', 1, build('longbow'))).toEqual([]);
      expect(ids(edition, 'barbarian', 1, { ...build('dagger'), ability: 'dexterity' })).toEqual([]);
    }
  });

  it('Divine Smite: by slot, and the strikes of level 11', () => {
    const smite = (edition: '2024' | '2014', fiend = false) => ([1, 2, 4, 5] as const).map((l) => formatFormula(smiteDamage(edition, l, fiend)));
    expect(smite('2014')).toEqual(['2d8', '3d8', '5d8', '5d8']);
    expect(smite('2014', true)).toEqual(['3d8', '4d8', '6d8', '6d8']);
    expect(smite('2024')).toEqual(['2d8', '3d8', '5d8', '6d8']);
    for (const edition of ['2024', '2014'] as const) {
      const at = (level: number, id: string) => attackRiders(edition, [{ classId: 'paladin', level }], build(id));
      expect([at(1, 'longsword').smite, at(2, 'longbow').smite]).toEqual([null, null]);
      expect(at(2, 'longsword').smite?.fr).toBe('Châtiment divin');
      expect(at(11, 'longsword').riders).toMatchObject([{ id: 'radiant_strikes', type: 'radiant', always: true }]);
      expect(at(11, 'longbow').riders).toEqual([]);
    }
  });

  it('adds up in one formula', () => {
    const rider = (classId: string, level: number) => attackRiders('2024', [{ classId, level }], build('rapier')).riders[0].formula;
    const base = attackNumbers(build('rapier'), scores, 2).damage[0].formula;
    expect(formatFormula(addFormulas(base, [rider('rogue', 3), rider('barbarian', 9)]))).toBe('1d8 + 2d6 + 6');
    expect(formatFormula(addFormulas(base, [rider('rogue', 3), rider('barbarian', 9)]), true)).toBe('2d8 + 4d6 + 6');
  });
});
