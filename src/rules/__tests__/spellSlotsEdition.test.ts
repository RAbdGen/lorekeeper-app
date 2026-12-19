import {
  MULTICLASS_SPELLCASTER_TABLE,
  effectiveSpellSlots,
  maxSpellSlots,
  spellcasterLevel,
  type ClassLevel,
  type SlotCounts,
} from '../spellcasting';

const levels = Array.from({ length: 20 }, (_, i) => i + 1);

/**
 * SRD 5.1 (2014) Paladin and Ranger tables, spell slot columns 1st to 5th
 * (PDF p. 31 and p. 36), written out by hand: row n = class level n + 1.
 */
const HALF_CASTER_2014: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0], // 1
  [2, 0, 0, 0, 0], // 2
  [3, 0, 0, 0, 0], // 3
  [3, 0, 0, 0, 0], // 4
  [4, 2, 0, 0, 0], // 5
  [4, 2, 0, 0, 0], // 6
  [4, 3, 0, 0, 0], // 7
  [4, 3, 0, 0, 0], // 8
  [4, 3, 2, 0, 0], // 9
  [4, 3, 2, 0, 0], // 10
  [4, 3, 3, 0, 0], // 11
  [4, 3, 3, 0, 0], // 12
  [4, 3, 3, 1, 0], // 13
  [4, 3, 3, 1, 0], // 14
  [4, 3, 3, 2, 0], // 15
  [4, 3, 3, 2, 0], // 16
  [4, 3, 3, 3, 1], // 17
  [4, 3, 3, 3, 1], // 18
  [4, 3, 3, 3, 2], // 19
  [4, 3, 3, 3, 2], // 20
];

/** SRD 5.2.1 Paladin and Ranger tables (PDF p. 53 and p. 58): the first row already has slots. */
const HALF_CASTER_2024: readonly (readonly number[])[] = [
  [2, 0, 0, 0, 0], // 1
  [2, 0, 0, 0, 0], // 2
  [3, 0, 0, 0, 0], // 3
  [3, 0, 0, 0, 0], // 4
  [4, 2, 0, 0, 0], // 5
  [4, 2, 0, 0, 0], // 6
  [4, 3, 0, 0, 0], // 7
  [4, 3, 0, 0, 0], // 8
  [4, 3, 2, 0, 0], // 9
  [4, 3, 2, 0, 0], // 10
  [4, 3, 3, 0, 0], // 11
  [4, 3, 3, 0, 0], // 12
  [4, 3, 3, 1, 0], // 13
  [4, 3, 3, 1, 0], // 14
  [4, 3, 3, 2, 0], // 15
  [4, 3, 3, 2, 0], // 16
  [4, 3, 3, 3, 1], // 17
  [4, 3, 3, 3, 1], // 18
  [4, 3, 3, 3, 2], // 19
  [4, 3, 3, 3, 2], // 20
];

const pad = (row: readonly number[]) => [...row, 0, 0, 0, 0];
const row = (casterLevel: number): number[] => [...MULTICLASS_SPELLCASTER_TABLE[casterLevel - 1]];
const slotsOf = (classes: ClassLevel[], edition: '2014' | '2024') => [...maxSpellSlots(classes, edition).slots];

describe('spell slots by edition: single class', () => {
  it('2014 Paladin and Ranger follow the SRD 5.1 tables (nothing at level 1)', () => {
    for (const classId of ['paladin', 'ranger'] as const) {
      for (const level of levels) {
        expect(slotsOf([{ classId, level }], '2014')).toEqual(pad(HALF_CASTER_2014[level - 1]));
      }
    }
  });

  it('2024 Paladin and Ranger follow the SRD 5.2.1 tables (slots from level 1)', () => {
    for (const classId of ['paladin', 'ranger'] as const) {
      for (const level of levels) {
        expect(slotsOf([{ classId, level }], '2024')).toEqual(pad(HALF_CASTER_2024[level - 1]));
      }
    }
  });

  it('full casters and Pact Magic are identical in both editions', () => {
    for (const classId of ['bard', 'cleric', 'druid', 'sorcerer', 'wizard', 'warlock'] as const) {
      for (const level of levels) {
        expect(maxSpellSlots([{ classId, level }], '2014')).toEqual(maxSpellSlots([{ classId, level }], '2024'));
      }
    }
    for (const level of levels) {
      expect(slotsOf([{ classId: 'wizard', level }], '2014')).toEqual(row(level));
    }
  });
});

describe('spell slots by edition: multiclass', () => {
  it('2014 Paladin 1 + Ranger 1: no Spellcasting feature yet, so no slots', () => {
    const classes: ClassLevel[] = [
      { classId: 'paladin', level: 1 },
      { classId: 'ranger', level: 1 },
    ];
    expect(spellcasterLevel(classes, '2014')).toBe(0);
    expect(maxSpellSlots(classes, '2014').slots).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('2014 Paladin + Ranger: levels added, then halved and rounded down', () => {
    for (const a of levels) {
      for (const b of levels) {
        if (a + b > 20 || a + b === 2) continue; // 1 + 1: see the test above
        const classes: ClassLevel[] = [
          { classId: 'paladin', level: a },
          { classId: 'ranger', level: b },
        ];
        expect(spellcasterLevel(classes, '2014')).toBe(Math.floor((a + b) / 2));
        expect(slotsOf(classes, '2014')).toEqual(row(Math.floor((a + b) / 2)));
      }
    }
  });

  it('2024 Paladin + Ranger: levels added, then halved and rounded up (unchanged decision)', () => {
    for (const a of levels) {
      for (const b of levels) {
        if (a + b > 20) continue;
        const classes: ClassLevel[] = [
          { classId: 'paladin', level: a },
          { classId: 'ranger', level: b },
        ];
        expect(spellcasterLevel(classes, '2024')).toBe(Math.ceil((a + b) / 2));
        expect(slotsOf(classes, '2024')).toEqual(row(Math.ceil((a + b) / 2)));
      }
    }
  });

  it('half caster + full caster: the 2014 half is rounded down, the 2024 half up', () => {
    for (const half of ['paladin', 'ranger'] as const) {
      for (const full of levels) {
        for (const h of levels) {
          if (full + h > 20) continue;
          const classes: ClassLevel[] = [
            { classId: half, level: h },
            { classId: 'wizard', level: full },
          ];
          expect(spellcasterLevel(classes, '2014')).toBe(full + Math.floor(h / 2));
          expect(spellcasterLevel(classes, '2024')).toBe(full + Math.ceil(h / 2));
        }
      }
    }
    // Ranger 3 / Wizard 2: 2014 gives level 3, 2024 gives level 4.
    const classes: ClassLevel[] = [
      { classId: 'ranger', level: 3 },
      { classId: 'wizard', level: 2 },
    ];
    expect(slotsOf(classes, '2014')).toEqual(row(3));
    expect(slotsOf(classes, '2024')).toEqual(row(4));
  });

  it('2014: one Spellcasting class beside non-casters or Pact Magic uses its own class table', () => {
    for (const level of levels.filter((l) => l <= 19)) {
      const classes: ClassLevel[] = [
        { classId: 'fighter', level: 1 },
        { classId: 'paladin', level },
      ];
      expect(slotsOf(classes, '2014')).toEqual(pad(HALF_CASTER_2014[level - 1]));
    }
    const classes: ClassLevel[] = [
      { classId: 'paladin', level: 1 },
      { classId: 'warlock', level: 3 },
    ];
    expect(slotsOf(classes, '2014')).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(maxSpellSlots(classes, '2014').pact).toEqual({ max: 2, slotLevel: 2 });
    expect(slotsOf(classes, '2024')).toEqual(row(1));
    expect(maxSpellSlots(classes, '2024').pact).toEqual({ max: 2, slotLevel: 2 });
  });

  it('Pact Magic is the same in both editions beside Spellcasting classes', () => {
    const classes: ClassLevel[] = [
      { classId: 'warlock', level: 5 },
      { classId: 'ranger', level: 4 },
      { classId: 'cleric', level: 2 },
    ];
    expect(maxSpellSlots(classes, '2014').pact).toEqual(maxSpellSlots(classes, '2024').pact);
    expect(spellcasterLevel(classes, '2014')).toBe(4);
    expect(spellcasterLevel(classes, '2024')).toBe(4);
  });
});

describe('spell slots by edition: overrides and used slots', () => {
  it('a hand-entered 2014 Paladin 1 has no slot, with no override', () => {
    const state = effectiveSpellSlots([{ classId: 'paladin', level: 1 }], '2014');
    expect([...state.slots]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(state.overridden.every((o) => !o)).toBe(true);
  });

  it('overrides still win over the 2014 computation', () => {
    const state = effectiveSpellSlots([{ classId: 'paladin', level: 5 }], '2014', {
      slots: [null, 1, null, null, null, null, null, null, null],
      pact: null,
    });
    expect([...state.slots].slice(0, 3)).toEqual([4, 1, 0]);
    expect(state.overridden.slice(0, 3)).toEqual([false, true, false]);
  });

  it('typed so that the slot counts stay a nine-tuple', () => {
    const slots: SlotCounts = maxSpellSlots([{ classId: 'paladin', level: 2 }], '2014').slots;
    expect(slots).toHaveLength(9);
  });
});
