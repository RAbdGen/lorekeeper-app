import { abilityModifier } from '../abilities';
import { CLASS_IDS, spellcastingAbility } from '../classes';
import { proficiencyBonus } from '../proficiency';
import {
  MULTICLASS_SPELLCASTER_TABLE,
  maxSpellSlots,
  spellAttackBonus,
  spellSaveDc,
  spellcasterLevel,
  type ClassLevel,
} from '../spellcasting';

// Fixtures transcribed separately from the SRD 5.2.1 class tables (PDF p. 36,
// 53, 58, 71) so that the shared table in spellcasting.ts is checked against
// each class table instead of against itself.
const WIZARD_SLOTS = `
2 0 0 0 0 0 0 0 0
3 0 0 0 0 0 0 0 0
4 2 0 0 0 0 0 0 0
4 3 0 0 0 0 0 0 0
4 3 2 0 0 0 0 0 0
4 3 3 0 0 0 0 0 0
4 3 3 1 0 0 0 0 0
4 3 3 2 0 0 0 0 0
4 3 3 3 1 0 0 0 0
4 3 3 3 2 0 0 0 0
4 3 3 3 2 1 0 0 0
4 3 3 3 2 1 0 0 0
4 3 3 3 2 1 1 0 0
4 3 3 3 2 1 1 0 0
4 3 3 3 2 1 1 1 0
4 3 3 3 2 1 1 1 0
4 3 3 3 2 1 1 1 1
4 3 3 3 3 1 1 1 1
4 3 3 3 3 2 1 1 1
4 3 3 3 3 2 2 1 1`;

// Paladin and Ranger tables are identical (levels 1 to 5 columns).
const HALF_CASTER_SLOTS = `
2 0 0 0 0
2 0 0 0 0
3 0 0 0 0
3 0 0 0 0
4 2 0 0 0
4 2 0 0 0
4 3 0 0 0
4 3 0 0 0
4 3 2 0 0
4 3 2 0 0
4 3 3 0 0
4 3 3 0 0
4 3 3 1 0
4 3 3 1 0
4 3 3 2 0
4 3 3 2 0
4 3 3 3 1
4 3 3 3 1
4 3 3 3 2
4 3 3 3 2`;

// Warlock: "Spell Slots" and "Slot Level".
const WARLOCK_PACT = `
1 1
2 1
2 2
2 2
2 3
2 3
2 4
2 4
2 5
2 5
3 5
3 5
3 5
3 5
3 5
3 5
4 5
4 5
4 5
4 5`;

function parse(table: string, width: number): number[][] {
  return table
    .trim()
    .split('\n')
    .map((line) => {
      const row = line.trim().split(/\s+/).map(Number);
      return [...row, ...Array(9).fill(0)].slice(0, width);
    });
}

const levels = Array.from({ length: 20 }, (_, i) => i + 1);

describe('abilityModifier', () => {
  it.each([
    [1, -5],
    [3, -4],
    [8, -1],
    [9, -1],
    [10, 0],
    [11, 0],
    [12, 1],
    [15, 2],
    [18, 4],
    [20, 5],
    [30, 10],
  ])('score %i → %i', (score, mod) => {
    expect(abilityModifier(score)).toBe(mod);
  });

  it('rejects out-of-range or non-integer scores', () => {
    expect(() => abilityModifier(0)).toThrow(RangeError);
    expect(() => abilityModifier(31)).toThrow(RangeError);
    expect(() => abilityModifier(10.5)).toThrow(RangeError);
  });
});

describe('proficiencyBonus', () => {
  it('follows the Character Advancement table', () => {
    expect(levels.map(proficiencyBonus)).toEqual([
      2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
    ]);
  });

  it('rejects levels outside 1–20', () => {
    expect(() => proficiencyBonus(0)).toThrow(RangeError);
    expect(() => proficiencyBonus(21)).toThrow(RangeError);
  });
});

describe('spellcasting ability', () => {
  it('maps every SRD class', () => {
    expect(Object.fromEntries(CLASS_IDS.map((c) => [c, spellcastingAbility(c)]))).toEqual({
      barbarian: null,
      bard: 'charisma',
      cleric: 'wisdom',
      druid: 'wisdom',
      fighter: null,
      monk: null,
      paladin: 'charisma',
      ranger: 'wisdom',
      rogue: null,
      sorcerer: 'charisma',
      warlock: 'charisma',
      wizard: 'intelligence',
    });
  });
});

describe('save DC and spell attack', () => {
  it('uses 8 + mod + PB and mod + PB', () => {
    expect(spellSaveDc(3, 2)).toBe(13);
    expect(spellAttackBonus(3, 2)).toBe(5);
    expect(spellSaveDc(-1, 2)).toBe(9);
  });
});

describe('maxSpellSlots: single class', () => {
  it('full casters match their class tables', () => {
    const expected = parse(WIZARD_SLOTS, 9);
    expect(MULTICLASS_SPELLCASTER_TABLE.map((r) => [...r])).toEqual(expected);
    for (const classId of ['bard', 'cleric', 'druid', 'sorcerer', 'wizard'] as const) {
      for (const level of levels) {
        const result = maxSpellSlots([{ classId, level }], '2024');
        expect([...result.slots]).toEqual(expected[level - 1]);
        expect(result.pact).toBeNull();
      }
    }
  });

  it('Paladin and Ranger match their class tables (level 1 already casts in 2024)', () => {
    const expected = parse(HALF_CASTER_SLOTS, 5);
    for (const classId of ['paladin', 'ranger'] as const) {
      for (const level of levels) {
        const slots = maxSpellSlots([{ classId, level }], '2024').slots;
        expect(slots.slice(0, 5)).toEqual(expected[level - 1]);
        expect(slots.slice(5)).toEqual([0, 0, 0, 0]);
      }
    }
  });

  it('Warlock has only Pact Magic slots', () => {
    const expected = parse(WARLOCK_PACT, 2);
    for (const level of levels) {
      const result = maxSpellSlots([{ classId: 'warlock', level }], '2024');
      expect([...result.slots]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(result.pact).toEqual({ max: expected[level - 1][0], slotLevel: expected[level - 1][1] });
    }
  });

  it('non-casters have no slots', () => {
    for (const classId of ['barbarian', 'fighter', 'monk', 'rogue'] as const) {
      expect(maxSpellSlots([{ classId, level: 20 }], '2024')).toEqual({
        slots: [0, 0, 0, 0, 0, 0, 0, 0, 0],
        pact: null,
      });
    }
    expect(maxSpellSlots([], '2024').slots).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('maxSpellSlots: multiclass', () => {
  it('SRD example: Ranger 4 / Sorcerer 3 counts as level 5', () => {
    const classes: ClassLevel[] = [
      { classId: 'ranger', level: 4 },
      { classId: 'sorcerer', level: 3 },
    ];
    expect(spellcasterLevel(classes, '2024')).toBe(5);
    expect([...maxSpellSlots(classes, '2024').slots]).toEqual([4, 3, 2, 0, 0, 0, 0, 0, 0]);
  });

  it('sums half-caster levels, then halves and rounds up', () => {
    // Paladin 3 → 2, Cleric 2 → 2: spellcaster level 4.
    expect(
      spellcasterLevel([
        { classId: 'paladin', level: 3 },
        { classId: 'cleric', level: 2 },
      ], '2024'),
    ).toBe(4);
    // Paladin 1 / Ranger 1: ceil((1 + 1) / 2) = 1 (not 2).
    expect(
      spellcasterLevel([
        { classId: 'paladin', level: 1 },
        { classId: 'ranger', level: 1 },
      ], '2024'),
    ).toBe(1);
    // Paladin 3 / Ranger 2: ceil(5 / 2) = 3 (per-class rounding would give 3 too, via 2 + 1).
    expect(
      spellcasterLevel([
        { classId: 'paladin', level: 3 },
        { classId: 'ranger', level: 2 },
      ], '2024'),
    ).toBe(3);
    // Paladin 1 / Wizard 1: half-caster ceil(1 / 2) = 1, plus 1 full level.
    expect(
      spellcasterLevel([
        { classId: 'paladin', level: 1 },
        { classId: 'wizard', level: 1 },
      ], '2024'),
    ).toBe(2);
    // Paladin 5 alone: ceil(5 / 2) = 3, its own class table row.
    expect(spellcasterLevel([{ classId: 'paladin', level: 5 }], '2024')).toBe(3);
    expect([...maxSpellSlots([{ classId: 'paladin', level: 5 }], '2024').slots]).toEqual([4, 2, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('a single caster class among non-casters follows its own table', () => {
    // Paladin 3 / Fighter 5: Paladin table level 3 → three level 1 slots.
    expect([...maxSpellSlots([
      { classId: 'fighter', level: 5 },
      { classId: 'paladin', level: 3 },
    ], '2024').slots]).toEqual([3, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('keeps Pact Magic separate from Spellcasting slots', () => {
    const result = maxSpellSlots([
      { classId: 'warlock', level: 3 },
      { classId: 'wizard', level: 5 },
    ], '2024');
    expect([...result.slots]).toEqual([4, 3, 2, 0, 0, 0, 0, 0, 0]);
    expect(result.pact).toEqual({ max: 2, slotLevel: 2 });
  });

  it('Warlock levels do not count toward the spellcaster level', () => {
    expect(
      spellcasterLevel([
        { classId: 'warlock', level: 10 },
        { classId: 'sorcerer', level: 1 },
      ], '2024'),
    ).toBe(1);
  });

  it('rejects invalid class lists', () => {
    expect(() => maxSpellSlots([{ classId: 'wizard', level: 0 }], '2024')).toThrow(RangeError);
    expect(() =>
      maxSpellSlots([
        { classId: 'wizard', level: 15 },
        { classId: 'cleric', level: 6 },
      ], '2024'),
    ).toThrow(RangeError);
    expect(() =>
      maxSpellSlots([
        { classId: 'wizard', level: 2 },
        { classId: 'wizard', level: 3 },
      ], '2024'),
    ).toThrow(RangeError);
  });
});
