import { DEFAULT_ABILITY_SCORES } from '../abilities';
import { attackNumbers, isAttackBuild } from '../attacks';
import { formatFormula } from '../dice';
import { findWeapon, weaponBuild, weaponsOf, withMartialArts } from '../weapons';

const scores = { ...DEFAULT_ABILITY_SCORES, strength: 16, dexterity: 14 };
const build = (id: string, over = scores) => weaponBuild(weaponsOf('2024').find((w) => w.id === id)!, over);

it('all give an attack that can be stored', () => {
  for (const edition of ['2024', '2014'] as const) {
    expect(weaponsOf(edition)).toHaveLength(39);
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

it('the Unarmed Strike deals 1 + Strength, and follows the level of a Monk', () => {
  const line = (edition: '2024' | '2014', classId: string, level: number, abilities = scores) => {
    const made = withMartialArts(build('unarmed-strike', abilities), { edition, classes: [{ classId, level }], abilities });
    const { bonus, damage } = attackNumbers(made, abilities, 2);
    return [bonus, formatFormula(damage[0].formula), damage[0].type];
  };
  const quick = { ...scores, dexterity: 18 };
  expect(line('2024', 'fighter', 5, quick)).toEqual([5, '4', 'bludgeoning']);
  expect(line('2024', 'fighter', 5, { ...scores, strength: 8 })).toEqual([1, '', 'bludgeoning']);
  expect([line('2024', 'monk', 1, quick), line('2024', 'monk', 17, quick)]).toEqual([[6, '1d6 + 4', 'bludgeoning'], [6, '1d12 + 4', 'bludgeoning']]);
  expect([line('2014', 'monk', 1), line('2014', 'monk', 5)]).toEqual([[5, '1d4 + 3', 'bludgeoning'], [5, '1d6 + 3', 'bludgeoning']]);
  // Another weapon stays as it is.
  const club = build('club');
  expect(withMartialArts(club, { edition: '2024', classes: [{ classId: 'monk', level: 20 }], abilities: quick })).toBe(club);
});
