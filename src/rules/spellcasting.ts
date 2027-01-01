import type { ClassId, SlotTable } from './classes';
import { spellcastingOf } from './customClasses';
import { MAX_CHARACTER_LEVEL, assertCharacterLevel } from './proficiency';

export const MAX_SPELL_LEVEL = 9;
export const SPELL_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type SlotLevel = (typeof SPELL_LEVELS)[number];

/** Nine counts, index 0 = level 1 slots … index 8 = level 9 slots. */
export type SlotCounts = readonly [number, number, number, number, number, number, number, number, number];

/**
 * SRD 5.2.1 "Multiclass Spellcaster: Spell Slots per Spell Level" table
 * (PDF p. 26). Row n = spellcaster level n.
 *
 * It is identical, row for row, to the "Spell Slots per Spell Level" columns of
 * the Bard (p. 36), Cleric, Druid, Sorcerer and Wizard features tables, and the
 * Paladin (p. 53) and Ranger (p. 58) tables equal its row ceil(level / 2).
 * Both facts are checked in `__tests__/spellcasting.test.ts`.
 */
export const MULTICLASS_SPELLCASTER_TABLE: readonly SlotCounts[] = [
  [2, 0, 0, 0, 0, 0, 0, 0, 0], // 1
  [3, 0, 0, 0, 0, 0, 0, 0, 0], // 2
  [4, 2, 0, 0, 0, 0, 0, 0, 0], // 3
  [4, 3, 0, 0, 0, 0, 0, 0, 0], // 4
  [4, 3, 2, 0, 0, 0, 0, 0, 0], // 5
  [4, 3, 3, 0, 0, 0, 0, 0, 0], // 6
  [4, 3, 3, 1, 0, 0, 0, 0, 0], // 7
  [4, 3, 3, 2, 0, 0, 0, 0, 0], // 8
  [4, 3, 3, 3, 1, 0, 0, 0, 0], // 9
  [4, 3, 3, 3, 2, 0, 0, 0, 0], // 10
  [4, 3, 3, 3, 2, 1, 0, 0, 0], // 11
  [4, 3, 3, 3, 2, 1, 0, 0, 0], // 12
  [4, 3, 3, 3, 2, 1, 1, 0, 0], // 13
  [4, 3, 3, 3, 2, 1, 1, 0, 0], // 14
  [4, 3, 3, 3, 2, 1, 1, 1, 0], // 15
  [4, 3, 3, 3, 2, 1, 1, 1, 0], // 16
  [4, 3, 3, 3, 2, 1, 1, 1, 1], // 17
  [4, 3, 3, 3, 3, 1, 1, 1, 1], // 18
  [4, 3, 3, 3, 3, 2, 1, 1, 1], // 19
  [4, 3, 3, 3, 3, 2, 2, 1, 1], // 20
];

export interface PactMagicRow {
  slots: number;
  slotLevel: SlotLevel;
}

/** SRD 5.2.1 "Warlock Features" table, "Spell Slots" and "Slot Level" columns (PDF p. 71). */
export const PACT_MAGIC_TABLE: readonly PactMagicRow[] = [
  { slots: 1, slotLevel: 1 }, // 1
  { slots: 2, slotLevel: 1 }, // 2
  { slots: 2, slotLevel: 2 }, // 3
  { slots: 2, slotLevel: 2 }, // 4
  { slots: 2, slotLevel: 3 }, // 5
  { slots: 2, slotLevel: 3 }, // 6
  { slots: 2, slotLevel: 4 }, // 7
  { slots: 2, slotLevel: 4 }, // 8
  { slots: 2, slotLevel: 5 }, // 9
  { slots: 2, slotLevel: 5 }, // 10
  { slots: 3, slotLevel: 5 }, // 11
  { slots: 3, slotLevel: 5 }, // 12
  { slots: 3, slotLevel: 5 }, // 13
  { slots: 3, slotLevel: 5 }, // 14
  { slots: 3, slotLevel: 5 }, // 15
  { slots: 3, slotLevel: 5 }, // 16
  { slots: 4, slotLevel: 5 }, // 17
  { slots: 4, slotLevel: 5 }, // 18
  { slots: 4, slotLevel: 5 }, // 19
  { slots: 4, slotLevel: 5 }, // 20
];

const NO_SLOTS: SlotCounts = [0, 0, 0, 0, 0, 0, 0, 0, 0];

export interface ClassLevel {
  classId: ClassId;
  level: number;
  /** A subclass of the user may give spellcasting to a class that has none. */
  subclassRef?: string | null;
}

export function totalCharacterLevel(classes: readonly ClassLevel[]): number {
  return classes.reduce((sum, c) => sum + c.level, 0);
}

function assertClassLevels(classes: readonly ClassLevel[]): void {
  const seen = new Set<ClassId>();
  for (const c of classes) {
    if (!Number.isInteger(c.level) || c.level < 1 || c.level > MAX_CHARACTER_LEVEL) {
      throw new RangeError(`Invalid level ${c.level} for class ${c.classId}`);
    }
    if (seen.has(c.classId)) {
      throw new RangeError(`Class listed twice: ${c.classId}`);
    }
    seen.add(c.classId);
  }
  if (classes.length > 0) {
    assertCharacterLevel(totalCharacterLevel(classes));
  }
}

/** Class level from which a subclass that gives spellcasting has spell slots. */
const THIRD_CASTER_LEVEL = 3;

/** Rules edition that drives the spell slot tables (a character carries one, see `CharacterEdition`). */
export type RulesEdition = '2014' | '2024';

/**
 * Spellcaster level used to read the Multiclass Spellcaster table.
 *
 * 2024 (SRD 5.2.1, Multiclassing, "Spell Slots", PDF p. 25): all levels in
 * Bard, Cleric, Druid, Sorcerer and Wizard, plus half the levels (rounded up)
 * in Paladin and Ranger. Warlock levels never count (Pact Magic is separate).
 * The SRD wording is ambiguous on rounding with several half-caster classes.
 * Project decision: add the Paladin and Ranger levels first, then halve and
 * round up once ("sum then round"): Paladin 1 / Ranger 1 gives ceil(2 / 2) = 1,
 * Paladin 3 / Ranger 2 gives ceil(5 / 2) = 3. With a single half-caster class
 * this is ceil(level / 2), which reproduces the Paladin / Ranger tables.
 *
 * 2014 (SRD 5.1, PDF p. 58, "Spell Slots"): with a single Spellcasting class
 * the slots follow the table of that class: a full caster reads its own level,
 * a Paladin or Ranger has nothing at level 1 and ceil(level / 2) afterwards
 * (SRD 5.1 Paladin PDF p. 31, Ranger p. 36, which equal the multiclass table
 * rows). With two or more Spellcasting classes (Pact Magic does not count, nor
 * do classes without Spellcasting), the multiclass rule applies: all full
 * caster levels plus half the Paladin and Ranger levels, rounded down. Same
 * project decision as 2024: the levels are added first, then halved once.
 *
 * A subclass of the user that gives spellcasting follows, in both editions, the
 * subclasses that cast with a third of their levels: nothing before class level
 * 3, its own table alone (row ceil(level / 3)), and a third of the levels rounded
 * down with another Spellcasting class, added first then divided once as above.
 */
export function spellcasterLevel(classes: readonly ClassLevel[], edition: RulesEdition): number {
  assertClassLevels(classes);
  let full = 0;
  let half = 0;
  let third = 0;
  let casterClasses = 0;
  for (const c of classes) {
    const { progression, slots } = spellcastingOf(c.classId, c.subclassRef);
    // 2014: a half caster has no Spellcasting feature before level 2 (no slots, not a caster class).
    if (edition === '2014' && progression === 'half' && !slots && c.level < 2) continue;
    if (progression === 'full') full += c.level;
    // With a table of its own, half the levels count rounded up, as for the Artificer, which has slots from level 1.
    else if (progression === 'half' && slots) full += Math.ceil(c.level / 2);
    else if (progression === 'half') half += c.level;
    else if (progression === 'third' && c.level >= THIRD_CASTER_LEVEL) third += c.level;
    else continue;
    casterClasses += 1;
  }
  if (casterClasses === 1 && third > 0) return Math.ceil(third / 3);
  full += Math.floor(third / 3);
  if (edition === '2024') return full + Math.ceil(half / 2);
  if (casterClasses >= 2) return full + Math.floor(half / 2);
  // 2014, one Spellcasting class: its own table (half casters below level 2 were skipped above).
  return full + Math.ceil(half / 2);
}

/** The table a class of the user starts from before it is edited: in 2024, a half caster has slots from level 1. */
export const defaultSlotTable = (progression: 'half' | 'full'): SlotTable =>
  MULTICLASS_SPELLCASTER_TABLE.map((_, i) =>
    MULTICLASS_SPELLCASTER_TABLE[progression === 'full' ? i : Math.floor(i / 2)].join('').replace(/0+$/, ''),
  );

/** The slots of the only class that casts with slots, when it has its own table. The multiclass table applies to several. */
function ownSlots(classes: readonly ClassLevel[], edition: RulesEdition): SlotCounts | null {
  const casters = classes.filter((c) => spellcasterLevel([c], edition) > 0);
  const table = classes.map((c) => ({ level: c.level, slots: spellcastingOf(c.classId).slots })).find((c) => c.slots);
  if (!table?.slots || casters.length > 1) return null;
  const digits = table.slots[table.level - 1] ?? '';
  return NO_SLOTS.map((_, i) => Number(digits[i] ?? 0)) as unknown as SlotCounts;
}

export interface PactSlots {
  max: number;
  slotLevel: SlotLevel;
}

export interface MaxSpellSlots {
  /** Spellcasting feature slots, index 0 = level 1. */
  slots: SlotCounts;
  /** Pact Magic slots, null without levels in a class that has it (Warlock). */
  pact: PactSlots | null;
}

/**
 * Maximum spell slots of a character from its classes. Spellcasting slots come
 * from the Multiclass Spellcaster table (which also covers single-class
 * casters, see the table comment); Pact Magic slots come from the Warlock level
 * alone and are tracked separately (SRD 5.2.1, Multiclassing, "Pact Magic");
 * they are the same in both editions. The edition only changes the Spellcasting
 * slots of Paladin and Ranger (see `spellcasterLevel`). A class of the user with
 * its own table follows it, unless another class also has spell slots.
 */
export function maxSpellSlots(classes: readonly ClassLevel[], edition: RulesEdition): MaxSpellSlots {
  const casterLevel = spellcasterLevel(classes, edition);
  const slots = ownSlots(classes, edition) ?? (casterLevel === 0 ? NO_SLOTS : MULTICLASS_SPELLCASTER_TABLE[casterLevel - 1]);
  // One Pact Magic pool: a class of the user with Pact Magic and the Warlock add their levels (no SRD rule, only one SRD class has it).
  const pactLevel = classes.reduce((sum, c) => sum + (spellcastingOf(c.classId).progression === 'pact' ? c.level : 0), 0);
  const pactRow = pactLevel > 0 ? PACT_MAGIC_TABLE[pactLevel - 1] : null;
  return {
    slots,
    pact: pactRow ? { max: pactRow.slots, slotLevel: pactRow.slotLevel } : null,
  };
}

export function isSlotLevel(value: number): value is SlotLevel {
  return Number.isInteger(value) && value >= 1 && value <= MAX_SPELL_LEVEL;
}

/** SRD 5.2.1 "Spellcasting" (PDF p. 23): Spell save DC = 8 + ability modifier + Proficiency Bonus. */
export function spellSaveDc(abilityMod: number, profBonus: number): number {
  return 8 + abilityMod + profBonus;
}

/** SRD 5.2.1 "Spellcasting" (PDF p. 23): Spell attack bonus = ability modifier + Proficiency Bonus. */
export function spellAttackBonus(abilityMod: number, profBonus: number): number {
  return abilityMod + profBonus;
}

/**
 * Manual maximums, for sheets whose slots do not follow the tables of their
 * edition (a homebrew class, a hand-corrected sheet…). `slots[i]` replaces
 * the computed maximum of level i + 1 when it is not null. The Pact Magic
 * override replaces count and level together; a pact override without Warlock
 * levels still gives Pact Magic slots (imported sheet).
 */
export interface SlotOverrides {
  slots: readonly (number | null)[];
  pact: PactSlots | null;
}

export const NO_SLOT_OVERRIDES: SlotOverrides = {
  slots: [null, null, null, null, null, null, null, null, null],
  pact: null,
};

export interface EffectiveSpellSlots extends MaxSpellSlots {
  /** For each level 1–9, whether the maximum comes from an override. */
  overridden: readonly boolean[];
  pactOverridden: boolean;
}

export function effectiveSpellSlots(
  classes: readonly ClassLevel[],
  edition: RulesEdition,
  overrides: SlotOverrides = NO_SLOT_OVERRIDES,
): EffectiveSpellSlots {
  const computed = maxSpellSlots(classes, edition);
  const slots = computed.slots.map((max, i) => overrides.slots[i] ?? max) as unknown as SlotCounts;
  return {
    slots,
    pact: overrides.pact ?? computed.pact,
    overridden: computed.slots.map((_, i) => overrides.slots[i] != null),
    pactOverridden: overrides.pact !== null,
  };
}
