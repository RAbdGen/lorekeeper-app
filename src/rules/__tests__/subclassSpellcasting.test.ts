import type { CustomClass } from '../../db/customClasses';
import type { CustomOrigin } from '../../db/customOrigins';
import { customClassInput } from '../../test-utils/backupFixture';
import type { ClassId } from '../classes';
import { setCustomClasses, setCustomOptions, spellcastingOf } from '../customClasses';
import { defaultSlotTable, maxSpellSlots, spellcasterLevel, type ClassLevel } from '../spellcasting';

const subclass = (id: number, classId: ClassId): CustomOrigin => ({
  id, ref: `custom:${id}`, kind: 'subclass', classId, parentRef: null, edition: null,
  name: { fr: 'Voie test', en: '' }, description: { fr: '', en: '' }, features: [], skills: [],
  spells: [], spellcasting: { ability: 'intelligence', list: 'wizard' }, abilityBonuses: {}, createdAt: '', updatedAt: '',
});
const own = (id: number, spellcasting: CustomClass['spellcasting']): CustomClass => ({
  ...customClassInput({ spellcasting }), id, classId: `custom-${id}`, createdAt: '', updatedAt: '',
});

beforeEach(() => {
  setCustomClasses([own(1, { progression: 'none', ability: null }), own(2, { progression: 'half', ability: 'wisdom', slots: defaultSlotTable('half') })]);
  setCustomOptions([subclass(1, 'fighter'), subclass(2, 'rogue'), subclass(3, 'custom-1'), subclass(4, 'paladin')]);
});
afterEach(() => {
  setCustomClasses([]);
  setCustomOptions([]);
});

const fighter = (level: number): ClassLevel => ({ classId: 'fighter', level, subclassRef: 'custom:1' });
const rogue = (level: number): ClassLevel => ({ classId: 'rogue', level, subclassRef: 'custom:2' });
const slots = (edition: '2014' | '2024', ...classes: ClassLevel[]) => maxSpellSlots(classes, edition).slots.join('').replace(/0+$/, '');

/** Slots of a third caster alone, class levels 1 to 20. */
const THIRD = ['', '', '2', '3', '3', '3', '42', '42', '42', '43', '43', '43', '432', '432', '432', '433', '433', '433', '4331', '4331'];

describe.each(['2014', '2024'] as const)('spellcasting given by a subclass (%s)', (edition) => {
  it('has the slots of a third caster at every level, alone', () => {
    for (let level = 1; level <= 20; level += 1) {
      expect([level, slots(edition, fighter(level))]).toEqual([level, THIRD[level - 1]]);
      expect(slots(edition, { classId: 'custom-1', level, subclassRef: 'custom:3' })).toBe(THIRD[level - 1]);
    }
    // Neither a class without spells nor Pact Magic is another Spellcasting class.
    expect(slots(edition, fighter(4), { classId: 'monk', level: 3 }, { classId: 'warlock', level: 2 })).toBe('3');
    expect(maxSpellSlots([fighter(4), { classId: 'warlock', level: 2 }], edition).pact).toEqual({ max: 2, slotLevel: 1 });
  });

  it('adds a third of its levels rounded down with another caster, nothing below level 3', () => {
    for (let level = 1; level <= 17; level += 1) {
      expect([level, spellcasterLevel([fighter(level), { classId: 'wizard', level: 3 }], edition)]).toEqual([level, 3 + Math.floor(level / 3)]);
    }
    // Two thirds are added first, as the halves are: (5 + 4) / 3.
    expect(spellcasterLevel([fighter(5), rogue(4)], edition)).toBe(3);
    expect(slots(edition, fighter(4), rogue(2))).toBe('3');
    // A class with slots of its own goes to the multiclass table: 3 + 1.
    expect(slots(edition, fighter(5), { classId: 'custom-2', level: 5 })).toBe('43');
    expect(slots(edition, fighter(2), { classId: 'custom-2', level: 5 })).toBe('42');
  });

  it('is ignored on a class that casts, on another class and once deleted', () => {
    expect(spellcastingOf('paladin', 'custom:4')).toEqual({ progression: 'half', ability: 'charisma' });
    expect(slots(edition, { classId: 'paladin', level: 5, subclassRef: 'custom:4' })).toBe('42');
    expect(spellcastingOf('rogue', 'custom:1').progression).toBe('none');
    expect(spellcastingOf('fighter', 'custom:1')).toEqual({ progression: 'third', ability: 'intelligence', list: 'wizard' });
    setCustomOptions([]);
    expect([spellcastingOf('fighter', 'custom:1').progression, slots(edition, fighter(9))]).toEqual(['none', '']);
  });
});

it('keeps the rounding of half casters in each edition: up in 2024, down in 2014 with several casters', () => {
  const classes = [fighter(3), { classId: 'paladin', level: 3 }] as const;
  expect([spellcasterLevel(classes, '2024'), spellcasterLevel(classes, '2014')]).toEqual([3, 2]);
  // 2014: a Paladin of level 1 does not cast yet, so the subclass is alone.
  const early = [fighter(4), { classId: 'paladin', level: 1 }] as const;
  expect([spellcasterLevel(early, '2024'), spellcasterLevel(early, '2014')]).toEqual([2, 2]);
});
