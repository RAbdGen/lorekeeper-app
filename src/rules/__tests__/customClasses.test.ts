import type { CustomClass } from '../../db/customClasses';
import { className } from '../../features/characters/className';
import { castingClasses } from '../../features/characters/spellPicker';
import { customClassInput } from '../../test-utils/backupFixture';
import { customClassId, customClassNumber, isClassId, type CasterProgression } from '../classes';
import { getCustomClasses, onCustomClassesChange, setCustomClasses, spellcastingOf } from '../customClasses';
import { fixedHitPointMax, hitDie } from '../hitPoints';
import { maxSpellSlots } from '../spellcasting';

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
  expect([hitDie('custom-99'), spellcastingOf('custom-99').progression, castingClasses(['custom-99', 'custom-3'])]).toEqual([8, 'none', ['custom-3']]);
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
