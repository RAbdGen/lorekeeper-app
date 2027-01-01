import { DEFAULT_ABILITY_SCORES } from '../abilities';
import { attackNumbers, isAttackBuild } from '../attacks';
import { formatFormula } from '../dice';
import { findWeapon, weaponBuild, weaponsOf } from '../weapons';

const scores = { ...DEFAULT_ABILITY_SCORES, strength: 16, dexterity: 14 };
const build = (id: string, over = scores) => weaponBuild(weaponsOf('2024').find((w) => w.id === id)!, over);

it('all give an attack that can be stored', () => {
  for (const edition of ['2024', '2014'] as const) {
    expect(weaponsOf(edition)).toHaveLength(37);
    for (const w of weaponsOf(edition)) expect(isAttackBuild(JSON.parse(JSON.stringify(weaponBuild(w, scores))))).toBe(true);
  }
  expect(findWeapon('blowgun')).not.toBeNull();
  expect(isAttackBuild({ ...build('dagger'), weapon: 3 })).toBe(false);
});

it('use Strength, Dexterity at range, the better one with Finesse', () => {
  const quick = { ...scores, dexterity: 18 };
  expect([build('longsword').ability, build('longbow').ability, build('dagger').ability, build('dagger', quick).ability]).toEqual(['strength', 'dexterity', 'strength', 'dexterity']);
  const { bonus, damage } = attackNumbers(build('greatsword'), scores, 2);
  expect([bonus, formatFormula(damage[0].formula), damage[0].type]).toEqual([5, '2d6 + 3', 'slashing']);
});

it('keep the dice of the SRD 5.1 where they differ', () => {
  const dice = (edition: '2024' | '2014') => ['lance', 'trident'].map((id) => weaponsOf(edition).find((w) => w.id === id)!.damage.dice);
  expect([dice('2014'), dice('2024')]).toEqual([['1d12', '1d6'], ['1d10', '1d8']]);
});
