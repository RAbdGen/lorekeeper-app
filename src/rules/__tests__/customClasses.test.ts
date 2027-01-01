import type { CustomClass } from '../../db/customClasses';
import { className } from '../../features/characters/className';
import { castingClasses } from '../../features/characters/spellPicker';
import { customClassInput } from '../../test-utils/backupFixture';
import { customClassId, customClassNumber, isClassId, type CasterProgression } from '../classes';
import { getCustomClasses, onCustomClassesChange, setCustomClasses, spellcastingOf } from '../customClasses';
import { classResources } from '../classResources';
import { unarmoredDefenses } from '../combat';
import { NO_DEFENSES, armorClass } from '../defenses';
import { fixedHitPointMax, hitDie } from '../hitPoints';
import { defaultSlotTable, maxSpellSlots } from '../spellcasting';

const cls = (id: number, progression: CasterProgression): CustomClass => ({
  ...customClassInput({ spellcasting: { progression, ability: progression === 'none' ? null : 'wisdom' } }),
  id,
  classId: customClassId(id),
  createdAt: '',
  updatedAt: '',
});

beforeEach(() => setCustomClasses([cls(1, 'none'), cls(2, 'half'), cls(3, 'full'), cls(4, 'pact')]));
afterEach(() => setCustomClasses([]));

it('names a class by its id, and nothing else', () => {
  expect(['custom-1', 'custom-120', 'monk'].every(isClassId)).toBe(true);
  for (const bad of ['custom-0', 'custom-01', 'custom-', 'custom-1x', 'custom:1', 'artificer', '']) expect(isClassId(bad)).toBe(false);
  expect([customClassNumber('custom-12'), customClassNumber('monk')]).toEqual([12, null]);
});

it.each([
  ['custom-2', 'paladin'],
  ['custom-3', 'wizard'],
  ['custom-4', 'warlock'],
  ['custom-1', 'fighter'],
] as const)('%s has the slots of the %s, in both editions, alone and with others', (mine, srd) => {
  for (const edition of ['2024', '2014'] as const) {
    for (let level = 1; level <= 20; level += 1) expect(maxSpellSlots([{ classId: mine, level }], edition)).toEqual(maxSpellSlots([{ classId: srd, level }], edition));
    for (const other of ['cleric', 'ranger'] as const) {
      const classes = (classId: typeof mine | typeof srd) => [{ classId, level: 5 }, { classId: other, level: 3 }];
      expect(maxSpellSlots(classes(mine), edition)).toEqual(maxSpellSlots(classes(srd), edition));
    }
  }
});

it('follows its own slots alone, the multiclass table with another caster', () => {
  const own = (progression: 'half' | 'full', slots = defaultSlotTable(progression)) =>
    setCustomClasses([{ ...cls(2, progression), spellcasting: { progression, ability: 'intelligence', slots } }]);
  const first = (edition: '2024' | '2014', ...classes: Parameters<typeof maxSpellSlots>[0][number][]) => maxSpellSlots(classes, edition).slots;
  own('half');
  for (const edition of ['2024', '2014'] as const) {
    // The Artificer: two slots from level 1, where the 2014 Paladin has none.
    expect(first(edition, { classId: 'custom-2', level: 1 })[0]).toBe(2);
    for (let level = 2; level <= 20; level += 1) {
      expect(first(edition, { classId: 'custom-2', level })).toEqual(first(edition, { classId: 'paladin', level }));
    }
    // Half rounded up: 3 + 3.
    expect(first(edition, { classId: 'custom-2', level: 5 }, { classId: 'wizard', level: 3 })).toEqual(first(edition, { classId: 'wizard', level: 6 }));
  }
  own('full', defaultSlotTable('full').map((row, i) => (i === 2 ? '9004' : row)));
  expect(first('2014', { classId: 'custom-2', level: 3 }, { classId: 'fighter', level: 2 }, { classId: 'warlock', level: 1 })).toEqual([9, 0, 0, 4, 0, 0, 0, 0, 0]);
  expect(defaultSlotTable('full').slice(0, 5)).toEqual(['2', '3', '42', '43', '432']);
});

it('adds the levels of two classes with Pact Magic', () => {
  expect(maxSpellSlots([{ classId: 'warlock', level: 3 }, { classId: 'custom-4', level: 2 }], '2024').pact).toEqual({ max: 2, slotLevel: 3 });
});

it('gives its Hit Point Die', () => {
  expect(hitDie('custom-2')).toBe(10);
  // 10 + 2, then 6 + 2, then a wizard level: 4 + 2.
  expect(fixedHitPointMax([{ classId: 'custom-2', level: 2 }, { classId: 'wizard', level: 1 }], 2)).toBe(26);
});

it('takes an unknown class as a d8 without spellcasting, with a name of its own', () => {
  const t = ((key: string) => key) as never;
  expect([hitDie('custom-99'), spellcastingOf('custom-99').progression, castingClasses([{ classId: 'custom-99' }, { classId: 'custom-3' }])]).toEqual([8, 'none', [{ classId: 'custom-3', list: 'custom-3' }]]);
  expect(maxSpellSlots([{ classId: 'custom-99', level: 5 }], '2014').slots[0]).toBe(0);
  expect(className('custom-99', getCustomClasses(), t, 'fr')).toBe('customClass.unknown');
  expect(className('custom-2', getCustomClasses(), t, 'en')).toBe('Classe test');
  expect(className('monk', getCustomClasses(), t, 'fr')).toBe('class.monk');
});

it('tells its listeners, until they leave', () => {
  const seen = jest.fn();
  const leave = onCustomClassesChange(seen);
  setCustomClasses([]);
  leave();
  setCustomClasses([cls(1, 'none')]);
  expect(seen).toHaveBeenCalledTimes(1);
});

it('computes the Armor Class without armor from the classes, in both editions', () => {
  setCustomClasses([{ ...cls(1, 'none'), unarmoredDefense: { base: 12, abilities: ['charisma'] } }, cls(2, 'none')]);
  const scores = { strength: 10, dexterity: 16, constitution: 14, intelligence: 10, wisdom: 18, charisma: 20 };
  const ac = (edition: '2024' | '2014', ...classes: Parameters<typeof unarmoredDefenses>[1]) =>
    armorClass({ edition, scores, override: null, unarmored: unarmoredDefenses(edition, classes), defenses: NO_DEFENSES }).value;
  expect(ac('2014', { classId: 'fighter', level: 1 })).toBe(13);
  expect(ac('2014', { classId: 'monk', level: 4 })).toBe(17);
  expect(ac('2024', { classId: 'barbarian', level: 1 })).toBe(15);
  // SRD 5.1: 13 + Dex from level 1. SRD 5.2.1: 10 + Dex + Cha from level 3.
  expect(ac('2014', { classId: 'sorcerer', level: 1, subclassRef: 'srd:2014:draconic-bloodline' })).toBe(16);
  expect(ac('2024', { classId: 'sorcerer', level: 2, subclassRef: 'srd:2024:draconic-sorcery' })).toBe(13);
  expect(ac('2024', { classId: 'sorcerer', level: 3, subclassRef: 'srd:2024:draconic-sorcery' })).toBe(18);
  expect(ac('2024', { classId: 'sorcerer', level: 3 })).toBe(13);
  expect(ac('2024', { classId: 'custom-1', level: 1 })).toBe(17);
  expect(ac('2024', { classId: 'custom-2', level: 1 })).toBe(13);
  // The best one, and a total typed on the sheet wins.
  expect(ac('2024', { classId: 'barbarian', level: 1 }, { classId: 'monk', level: 1 })).toBe(17);
  expect(armorClass({ edition: '2024', scores, override: 12, unarmored: unarmoredDefenses('2024', [{ classId: 'monk', level: 1 }]), defenses: NO_DEFENSES })).toMatchObject({ value: 12, computed: 17, overridden: true });
});

it('gives the points of a class of the user from its level on', () => {
  const resource = { name: { fr: 'Élan', en: '' }, amount: 2, perLevel: true, level: 3, recovery: 'short_rest' } as const;
  setCustomClasses([{ ...cls(1, 'none'), resource }, { ...cls(2, 'none'), resource: { ...resource, amount: 30, perLevel: false, level: 1, recovery: 'long_rest' } }]);
  const of = (classId: 'custom-1' | 'custom-2', level: number) => classResources('2014', [{ classId, level }]);
  expect(of('custom-1', 2)).toEqual([]);
  expect(of('custom-1', 4)).toEqual([
    { id: 'custom-1', classId: 'custom-1', name: { fr: 'Élan', en: 'Élan' }, max: 8, kind: 'pips', recovery: { short: 'all', long: 'all' } },
  ]);
  expect(of('custom-2', 1)).toMatchObject([{ max: 30, kind: 'pool', recovery: { short: 'none' } }]);
});
