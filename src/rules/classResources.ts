import { loadSrdClass } from '../data/classes';
import { loadSrdOrigins, type LocalizedText } from '../data/origins';
import { isCustomClassId, type ClassId, type CustomClassId, type SrdClassId } from './classes';
import { getCustomClasses } from './customClasses';
import { MAX_CHARACTER_LEVEL } from './proficiency';
import type { RulesEdition } from './spellcasting';

/** Resources a class spends and recovers (a class is listed once per character). */
export const RESOURCE_IDS = [
  'focus_points',
  'sorcery_points',
  'rage',
  'lay_on_hands',
  'wild_shape',
  'arcane_recovery',
  'natural_recovery',
  'channel_divinity',
  'paladin_channel_divinity',
] as const;
export type SrdResourceId = (typeof RESOURCE_IDS)[number];
/** The resource of one of the user's own classes has the id of the class: each has one at most. */
export type ResourceId = SrdResourceId | CustomClassId;

export const isResourceId = (value: string): value is ResourceId =>
  (RESOURCE_IDS as readonly string[]).includes(value) || isCustomClassId(value);

/** Points that one of the user's own classes gives to spend. */
export interface CustomResource {
  /** At least one of the two is not empty. */
  name: LocalizedText;
  /** Points at every level, or for each level of the class when `perLevel`. */
  amount: number;
  perLevel: boolean;
  /** Level in the class that gives it. */
  level: number;
  /** The rest that gives everything back; a Long Rest always does. */
  recovery: 'short_rest' | 'long_rest';
}

/** Above this, the points are spent by any amount rather than shown one by one. */
const MAX_PIPS = MAX_CHARACTER_LEVEL;

export interface ClassResource {
  id: ResourceId;
  classId: ClassId;
  /** SRD name in both languages (the column or feature of the class table, or the SRD 5.1 name). */
  name: LocalizedText;
  max: number;
  /**
   * `pips`: a few uses, one at a time. `pool`: points to spend by any amount (Lay on Hands). `slots`: one use that
   * gives back spell slots (`slotRecovery.ts`).
   */
  kind: 'pips' | 'pool' | 'slots';
  recovery: {
    /** `one`: a Short Rest gives back one use. */
    short: 'all' | 'one' | 'none';
    long: 'all';
  };
}

/** Where the SRD 5.2.1 gives the maximum: a column of the class table, or a rule of the feature. */
interface Spec {
  id: SrdResourceId;
  classId: SrdClassId;
  column?: string;
  feature?: string;
  kind: ClassResource['kind'];
  /** SRD subclass that gives it (same id in both editions). */
  subclass?: string;
  /** Level in the class → maximum, 2014 (SRD 5.1). 0 = none. */
  max2014: (level: number) => number;
  /** 2024, when the class table has no column for it. Default: as in 2014. */
  max2024?: (level: number) => number;
  recovery: Record<RulesEdition, ClassResource['recovery']>;
}

const long = 'all';

const SPECS: readonly Spec[] = [
  {
    id: 'focus_points',
    classId: 'monk',
    column: 'focus-points',
    kind: 'pips',
    // SRD 5.1, Monk, "Ki": the Ki points equal the monk level, from level 2.
    max2014: (level) => (level >= 2 ? level : 0),
    recovery: { 2024: { short: 'all', long }, 2014: { short: 'all', long } },
  },
  {
    id: 'sorcery_points',
    classId: 'sorcerer',
    column: 'sorcery-points',
    kind: 'pips',
    // SRD 5.1, Sorcerer, "Sorcery Points": equal to the sorcerer level, from level 2.
    max2014: (level) => (level >= 2 ? level : 0),
    // Not modeled: Sorcerous Restoration (level 5, 2024), half the points on a Short Rest.
    recovery: { 2024: { short: 'none', long }, 2014: { short: 'none', long } },
  },
  {
    id: 'rage',
    classId: 'barbarian',
    column: 'rages',
    feature: 'rage',
    kind: 'pips',
    // SRD 5.1, Barbarian table, "Rages": 2, 3 (3), 4 (6), 5 (12), 6 (17), unlimited at 20 (no counter).
    max2014: (level) => (level >= 20 ? 0 : level >= 17 ? 6 : level >= 12 ? 5 : level >= 6 ? 4 : level >= 3 ? 3 : 2),
    recovery: { 2024: { short: 'one', long }, 2014: { short: 'none', long } },
  },
  {
    id: 'lay_on_hands',
    classId: 'paladin',
    feature: 'lay-on-hands',
    kind: 'pool',
    // SRD 5.2.1 and 5.1, Paladin, "Lay on Hands": a pool of 5 × the paladin level.
    max2014: (level) => 5 * level,
    recovery: { 2024: { short: 'none', long }, 2014: { short: 'none', long } },
  },
  {
    id: 'wild_shape',
    classId: 'druid',
    column: 'wild-shape',
    kind: 'pips',
    // SRD 5.1, Druid, "Wild Shape": two uses from level 2 (the number is not in the table).
    max2014: (level) => (level >= 2 ? 2 : 0),
    recovery: { 2024: { short: 'one', long }, 2014: { short: 'all', long } },
  },
  {
    id: 'arcane_recovery',
    classId: 'wizard',
    feature: 'arcane-recovery',
    kind: 'slots',
    max2014: () => 1,
    recovery: { 2024: { short: 'none', long }, 2014: { short: 'none', long } },
  },
  {
    id: 'natural_recovery',
    classId: 'druid',
    subclass: 'circle-of-the-land',
    feature: 'natural-recovery',
    kind: 'slots',
    max2014: (level) => (level >= 2 ? 1 : 0),
    max2024: (level) => (level >= 6 ? 1 : 0),
    recovery: { 2024: { short: 'none', long }, 2014: { short: 'none', long } },
  },
  // shortcut: a 2014 Cleric/Paladin gets both counters, where the SRD 5.1 (Multiclassing) gives no additional use;
  // merge them if someone plays it. In 2024 each class has its own uses.
  {
    id: 'channel_divinity',
    classId: 'cleric',
    column: 'channel-divinity',
    kind: 'pips',
    // SRD 5.1, Cleric, "Channel Divinity": once between rests from level 2, twice from 6, three times from 18.
    max2014: (level) => (level >= 18 ? 3 : level >= 6 ? 2 : level >= 2 ? 1 : 0),
    recovery: { 2024: { short: 'one', long }, 2014: { short: 'all', long } },
  },
  {
    id: 'paladin_channel_divinity',
    classId: 'paladin',
    column: 'channel-divinity',
    kind: 'pips',
    // SRD 5.1, Paladin, "Sacred Oath": once between rests, from level 3.
    max2014: (level) => (level >= 3 ? 1 : 0),
    recovery: { 2024: { short: 'one', long }, 2014: { short: 'all', long } },
  },
];

/** SRD 5.1 names that differ from the 5.2.1 ones. */
const NAMES_2014: Partial<Record<SrdResourceId, LocalizedText>> = {
  focus_points: { en: 'Ki Points', fr: 'Points de ki' },
  arcane_recovery: { en: 'Arcane Recovery', fr: 'Restauration arcanique' },
};

function max2024(spec: Spec, level: number): number {
  if (!spec.column) return (spec.max2024 ?? spec.max2014)(level);
  const value = loadSrdClass(spec.classId).levels[level - 1]?.values[spec.column];
  return typeof value === 'number' ? value : 0;
}

const subclassOf = (spec: Spec, edition: RulesEdition) =>
  loadSrdOrigins().subclasses.find((s) => s.edition === edition && s.id === spec.subclass);

function nameOf(spec: Spec, edition: RulesEdition): LocalizedText {
  const old = edition === '2014' ? NAMES_2014[spec.id] : undefined;
  if (old) return old;
  if (spec.subclass) return subclassOf(spec, edition)!.features.find((f) => f.id === spec.feature)!.name;
  const cls = loadSrdClass(spec.classId);
  // The Barbarian column is "Rages": the feature name reads better as a label.
  return (spec.feature ? cls.features.find((f) => f.id === spec.feature)?.name : undefined) ?? cls.columns.find((c) => c.id === spec.column)!.name;
}

/**
 * The class resources of a character, those its classes and SRD subclasses have at their level (nothing at level 1 for the Monk,
 * Sorcerer and Druid), then those of the user's own classes. 2024 maximums come from the SRD class tables; 2014 ones from the
 * SRD 5.1 rules above.
 */
export function classResources(
  edition: RulesEdition,
  classes: readonly { classId: ClassId; level: number; subclassRef?: string | null }[],
): ClassResource[] {
  const found: ClassResource[] = [];
  for (const spec of SPECS) {
    const entry = classes.find((c) => c.classId === spec.classId);
    if (!entry || (spec.subclass && entry.subclassRef !== `srd:${edition}:${spec.subclass}`)) continue;
    const level = Math.min(Math.max(entry.level, 1), MAX_CHARACTER_LEVEL);
    const max = edition === '2014' ? spec.max2014(level) : max2024(spec, level);
    if (max <= 0) continue;
    found.push({ id: spec.id, classId: spec.classId, name: nameOf(spec, edition), max, kind: spec.kind, recovery: spec.recovery[edition] });
  }
  for (const { classId, level } of classes) {
    const own = isCustomClassId(classId) ? getCustomClasses().get(classId)?.resource : null;
    if (!own || level < own.level) continue;
    const max = own.perLevel ? own.amount * level : own.amount;
    const { fr, en } = own.name;
    found.push({
      id: classId as CustomClassId,
      classId,
      name: { fr: fr || en, en: en || fr },
      max,
      kind: max > MAX_PIPS ? 'pool' : 'pips',
      recovery: { short: own.recovery === 'short_rest' ? 'all' : 'none', long },
    });
  }
  return found;
}
