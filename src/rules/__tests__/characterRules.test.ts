import { DEFAULT_ABILITY_SCORES, type AbilityScores } from '../abilities';
import { CLASS_IDS } from '../classes';
import { armorClass, feetToMeters, formatModifier, initiativeBonus, metersToFeet } from '../combat';
import { CLASS_HIT_DIE, fixedHitPointMax, hitDicePools } from '../hitPoints';
import { nextLevelXp, proficiencyBonus, xpForLevel } from '../proficiency';
import {
  SKILL_IDS,
  checkBonus,
  isSkillId,
  passivePerception,
  savingThrowBonus,
  skillAbility,
  skillBonus,
} from '../skills';
import { effectiveSpellSlots } from '../spellcasting';

const scores = (s: Partial<AbilityScores>): AbilityScores => ({ ...DEFAULT_ABILITY_SCORES, ...s });

describe('skills', () => {
  it('lists the 18 SRD 5.2.1 skills with their ability', () => {
    expect(SKILL_IDS).toHaveLength(18);
    // Transcribed separately from the SRD 5.2.1 "Skills" table (PDF p. 9).
    const table: Record<string, string> = {
      acrobatics: 'dexterity',
      'animal-handling': 'wisdom',
      arcana: 'intelligence',
      athletics: 'strength',
      deception: 'charisma',
      history: 'intelligence',
      insight: 'wisdom',
      intimidation: 'charisma',
      investigation: 'intelligence',
      medicine: 'wisdom',
      nature: 'intelligence',
      perception: 'wisdom',
      performance: 'charisma',
      persuasion: 'charisma',
      religion: 'intelligence',
      'sleight-of-hand': 'dexterity',
      stealth: 'dexterity',
      survival: 'wisdom',
    };
    expect(Object.fromEntries(SKILL_IDS.map((s) => [s, skillAbility(s)]))).toEqual(table);
    expect(isSkillId('stealth')).toBe(true);
    expect(isSkillId('toString')).toBe(false);
    expect(isSkillId('Stealth')).toBe(false);
  });

  it('adds the Proficiency Bonus 0, 1 or 2 times', () => {
    expect(checkBonus(3, 2, 0)).toBe(3);
    expect(checkBonus(3, 2, 1)).toBe(5);
    expect(checkBonus(3, 4, 2)).toBe(11);
    expect(checkBonus(-1, 3, 1)).toBe(2);
  });

  it('computes skill and save bonuses, with overrides', () => {
    const s = scores({ dexterity: 16, wisdom: 15, intelligence: 8 });
    expect(skillBonus(s, 2, 'stealth', 2)).toEqual({ value: 7, computed: 7, overridden: false });
    expect(skillBonus(s, 2, 'arcana', 0)).toEqual({ value: -1, computed: -1, overridden: false });
    expect(skillBonus(s, 2, 'arcana', 1, 9)).toEqual({ value: 9, computed: 1, overridden: true });
    expect(skillBonus(s, 2, 'arcana', 1, 0)).toMatchObject({ value: 0, overridden: true });
    expect(savingThrowBonus(s, 3, 'dexterity', true)).toMatchObject({ value: 6 });
    expect(savingThrowBonus(s, 3, 'intelligence', false)).toMatchObject({ value: -1 });
    expect(savingThrowBonus(s, 3, 'wisdom', true, 4)).toEqual({ value: 4, computed: 5, overridden: true });
  });

  it('computes Passive Perception (SRD example: WIS 15 + proficiency = 14)', () => {
    const perception = skillBonus(scores({ wisdom: 15 }), 2, 'perception', 1).value;
    expect(passivePerception(perception)).toMatchObject({ value: 14 });
    expect(passivePerception(perception, 17)).toEqual({ value: 17, computed: 14, overridden: true });
  });
});

describe('combat', () => {
  it('initiative is DEX modifier plus an adjustment', () => {
    expect(initiativeBonus(scores({ dexterity: 14 }), 0)).toBe(2);
    expect(initiativeBonus(scores({ dexterity: 8 }), 3)).toBe(2);
  });

  it('armor class falls back to 10 + DEX', () => {
    expect(armorClass(scores({ dexterity: 15 }))).toEqual({ value: 12, computed: 12, overridden: false });
    expect(armorClass(scores({ dexterity: 15 }), 18)).toEqual({ value: 18, computed: 12, overridden: true });
  });

  it('converts speeds with the French convention 5 ft = 1.5 m', () => {
    expect(feetToMeters(30)).toBe(9);
    expect(feetToMeters(25)).toBe(7.5);
    expect(feetToMeters(35)).toBe(10.5);
    expect(metersToFeet(9)).toBe(30);
    expect(metersToFeet(10.5)).toBe(35);
    for (let ft = 0; ft <= 120; ft += 5) expect(metersToFeet(feetToMeters(ft))).toBe(ft);
  });

  it('formats modifiers with a sign', () => {
    expect(formatModifier(3)).toBe('+3');
    expect(formatModifier(0)).toBe('+0');
    expect(formatModifier(-2)).toBe('−2');
  });
});

describe('hit points', () => {
  it('gives each class its SRD Hit Point Die', () => {
    expect(Object.keys(CLASS_HIT_DIE).sort()).toEqual([...CLASS_IDS].sort());
    expect(CLASS_HIT_DIE.barbarian).toBe(12);
    expect([CLASS_HIT_DIE.fighter, CLASS_HIT_DIE.paladin, CLASS_HIT_DIE.ranger]).toEqual([10, 10, 10]);
    expect(
      [CLASS_HIT_DIE.bard, CLASS_HIT_DIE.cleric, CLASS_HIT_DIE.druid, CLASS_HIT_DIE.monk, CLASS_HIT_DIE.rogue, CLASS_HIT_DIE.warlock],
    ).toEqual([8, 8, 8, 8, 8, 8]);
    expect([CLASS_HIT_DIE.sorcerer, CLASS_HIT_DIE.wizard]).toEqual([6, 6]);
  });

  it('pools Hit Point Dice by die size', () => {
    expect(
      hitDicePools([
        { classId: 'wizard', level: 2, hitDiceUsed: 1 },
        { classId: 'fighter', level: 3 },
        { classId: 'paladin', level: 1, hitDiceUsed: 1 },
      ]),
    ).toEqual([
      { die: 10, total: 4, used: 1, available: 3 },
      { die: 6, total: 2, used: 1, available: 1 },
    ]);
    expect(hitDicePools([{ classId: 'rogue', level: 1, hitDiceUsed: 5 }])).toEqual([
      { die: 8, total: 1, used: 1, available: 0 },
    ]);
  });

  it('computes the fixed Hit Point maximum', () => {
    // Wizard 1, CON +2: 6 + 2.
    expect(fixedHitPointMax([{ classId: 'wizard', level: 1 }], 2)).toBe(8);
    // Fighter 5, CON +3: 10 + 3 + 4 × (6 + 3).
    expect(fixedHitPointMax([{ classId: 'fighter', level: 5 }], 3)).toBe(49);
    // Fighter 1 / Wizard 2, CON +1: 11 + 2 × (4 + 1); the Wizard levels never take the level 1 value.
    expect(fixedHitPointMax([{ classId: 'fighter', level: 1 }, { classId: 'wizard', level: 2 }], 1)).toBe(21);
    // Minimum 1 per level: Wizard 3, CON −5.
    expect(fixedHitPointMax([{ classId: 'wizard', level: 3 }], -5)).toBe(3);
  });
});

describe('experience', () => {
  it('follows the SRD Character Advancement table', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(5)).toBe(6_500);
    expect(xpForLevel(20)).toBe(355_000);
    expect(nextLevelXp(4)).toBe(6_500);
    expect(nextLevelXp(20)).toBeNull();
    expect(proficiencyBonus(5)).toBe(3);
  });
});

describe('spell slot overrides', () => {
  it('replaces only the overridden levels', () => {
    const paladin2014 = effectiveSpellSlots([{ classId: 'paladin', level: 1 }], '2024', {
      slots: [0, null, null, null, null, null, null, null, null],
      pact: null,
    });
    expect(paladin2014.slots.slice(0, 2)).toEqual([0, 0]);
    expect(paladin2014.overridden.slice(0, 2)).toEqual([true, false]);
    const plain = effectiveSpellSlots([{ classId: 'wizard', level: 3 }], '2024');
    expect(plain.slots.slice(0, 3)).toEqual([4, 2, 0]);
    expect(plain.overridden.every((o) => !o)).toBe(true);
    expect(plain.pactOverridden).toBe(false);
  });

  it('overrides Pact Magic as a whole', () => {
    const state = effectiveSpellSlots([{ classId: 'warlock', level: 5 }], '2024', {
      slots: [null, null, null, null, null, null, null, null, null],
      pact: { max: 3, slotLevel: 3 },
    });
    expect(state.pact).toEqual({ max: 3, slotLevel: 3 });
    expect(state.pactOverridden).toBe(true);
  });
});
