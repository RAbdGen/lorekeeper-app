import { NO_DEFENSES } from '../defenses';
import { loadSrdBeasts } from '../../data/beasts';
import { DEFAULT_ABILITY_SCORES, ABILITIES, type Ability } from '../abilities';
import { SKILL_IDS, type SkillId } from '../skills';
import { type Vitals } from '../vitals';
import { beastKey, challenge, damageShaped, findBeast, healShaped, parseWildShape, shapedSheet, shapesFor } from '../wildShape';

const vitals: Vitals = { hpMax: 20, hpCurrent: 15, hpTemp: 0, deathSuccesses: 0, deathFailures: 0 };
const wolf = (edition: '2024' | '2014') => findBeast(`${edition}:wolf`)!;

describe('the forms of a level', () => {
  const names = (edition: '2024' | '2014', level: number, all = false) => shapesFor(edition, level, all);

  it('follow the Beast Shapes tables', () => {
    for (const edition of ['2024', '2014'] as const) {
      expect(names(edition, 1)).toEqual([]);
      for (const [level, cr] of [[2, 0.25], [4, 0.5], [8, 1]] as const) {
        const found = names(edition, level);
        expect(found.map((b) => b.id)).toContain('wolf');
        expect(Math.max(...found.map((b) => challenge(b.cr)))).toBe(cr);
        expect(found.some((b) => b.speeds.fly !== undefined)).toBe(level === 8);
        expect(found.every((b) => b.edition === edition && !b.swarm)).toBe(true);
      }
      expect(names(edition, 2, true).some((b) => challenge(b.cr) > 1)).toBe(true);
    }
    // Only 2014 forbids a Swim Speed, until level 4.
    const swims = (edition: '2024' | '2014', level: number) => names(edition, level).some((b) => b.speeds.swim !== undefined);
    expect([swims('2014', 2), swims('2014', 4), swims('2024', 2)]).toEqual([false, true, true]);
  });

  it('are found again by their key, and a broken text is refused', () => {
    for (const b of loadSrdBeasts()) {
      expect(findBeast(beastKey(b))).toBe(b);
      expect(parseWildShape(JSON.stringify({ beast: beastKey(b), hp: b.hp.average }))).toEqual({ beast: beastKey(b), hp: b.hp.average });
    }
    expect([parseWildShape(undefined), parseWildShape('null')]).toEqual([null, null]);
    for (const bad of ['x', '3', '{}', '{"beast":"wolf","hp":3}', '{"beast":"2014:wolf","hp":0}', '{"beast":"2014:wolf"}']) expect(parseWildShape(bad)).toBeUndefined();
  });
});

it('takes the body of the animal, keeps the mind and the proficiencies of the druid', () => {
  const skills = Object.fromEntries(SKILL_IDS.map((s) => [s, { rank: 0, override: null }])) as Record<SkillId, { rank: 0 | 1 | 2; override: number | null }>;
  skills.athletics = { rank: 1, override: 9 };
  skills.nature = { rank: 1, override: 7 };
  const savingThrows = Object.fromEntries(ABILITIES.map((a) => [a, { proficient: a === 'wisdom', override: null }])) as Record<Ability, { proficient: boolean; override: number | null }>;
  const sheet = { level: 4, abilities: { ...DEFAULT_ABILITY_SCORES, strength: 8, wisdom: 18 }, armorClassOverride: 15, defenses: { ...NO_DEFENSES, armor: 'hide-armor', shield: true, spells: ['barkskin' as const] }, skills, savingThrows };
  for (const edition of ['2024', '2014'] as const) {
    const beast = wolf(edition);
    const shaped = shapedSheet(sheet, beast);
    expect(shaped.abilities).toEqual({ ...beast.abilities, intelligence: 10, wisdom: 18, charisma: 10 });
    expect(shaped.armorClassOverride).toBe(beast.ac);
    // What is worn melds into the form, a spell stays.
    expect(shaped.defenses).toEqual({ ...NO_DEFENSES, spells: ['barkskin'] });
    // The total typed for the body of the druid no longer counts, the one of its mind does.
    expect([shaped.skills.athletics, shaped.skills.nature.override]).toEqual([{ rank: 1, override: null }, 7]);
    // The wolf is stealthier than the druid; the druid is the more perceptive unless the stat block is higher.
    expect(shaped.skills.stealth.override).toBe(beast.skills.stealth);
    expect(shaped.skills.perception.override).toBe(beast.skills.perception! > 4 ? beast.skills.perception : null);
  }
  expect(sheet.abilities.strength).toBe(8);
});

describe('Hit Points in the form', () => {
  const shape = { beast: '2014:wolf', hp: 11 };

  it('2014: those of the animal, and what is left over goes through', () => {
    expect(damageShaped(vitals, shape, 4)).toEqual({ vitals, shape: { ...shape, hp: 7 } });
    expect(damageShaped({ ...vitals, hpTemp: 3 }, shape, 4)).toEqual({ vitals, shape: { ...shape, hp: 10 } });
    expect(damageShaped(vitals, shape, 11)).toEqual({ vitals, shape: null });
    expect(damageShaped(vitals, shape, 16)).toEqual({ vitals: { ...vitals, hpCurrent: 10 }, shape: null });
    expect(damageShaped({ ...vitals, hpTemp: 2 }, shape, 15).vitals).toMatchObject({ hpTemp: 0, hpCurrent: 13 });
    expect(healShaped(vitals, { ...shape, hp: 5 }, 100)).toEqual({ vitals, shape });
  });

  it('2024: those of the druid, whose form ends at 0', () => {
    const own = { beast: '2024:wolf', hp: null };
    expect(damageShaped(vitals, own, 5)).toEqual({ vitals: { ...vitals, hpCurrent: 10 }, shape: own });
    expect(damageShaped(vitals, own, 15)).toMatchObject({ vitals: { hpCurrent: 0 }, shape: null });
    expect(healShaped(vitals, own, 3).vitals.hpCurrent).toBe(18);
  });
});
