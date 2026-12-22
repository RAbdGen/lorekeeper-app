import { loadSrdClass } from '../data/classes';
import type { LocalizedText } from '../data/origins';
import type { ClassId } from './classes';
import { MAX_CHARACTER_LEVEL } from './proficiency';
import type { RulesEdition } from './spellcasting';

/** Resources a class spends and recovers: one per class (a class is listed once per character). */
export const RESOURCE_IDS = ['focus_points', 'sorcery_points', 'rage', 'lay_on_hands', 'wild_shape'] as const;
export type ResourceId = (typeof RESOURCE_IDS)[number];

export interface ClassResource {
  id: ResourceId;
  classId: ClassId;
  /** SRD name in both languages (the column or feature of the class table, or the SRD 5.1 name). */
  name: LocalizedText;
  max: number;
  /** `pips`: a few uses, one at a time. `pool`: points to spend by any amount (Lay on Hands). */
  kind: 'pips' | 'pool';
  recovery: {
    /** `one`: a Short Rest gives back one use. */
    short: 'all' | 'one' | 'none';
    long: 'all';
  };
}

/** Where the SRD 5.2.1 gives the maximum: a column of the class table, or a rule of the feature. */
interface Spec {
  id: ResourceId;
  classId: ClassId;
  column?: string;
  feature?: string;
  kind: ClassResource['kind'];
  /** Level in the class → maximum, 2014 (SRD 5.1). 0 = none. */
  max2014: (level: number) => number;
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
];

/** SRD 5.1 names that differ from the 5.2.1 ones. */
const NAMES_2014: Partial<Record<ResourceId, LocalizedText>> = {
  focus_points: { en: 'Ki Points', fr: 'Points de ki' },
};

function max2024(spec: Spec, level: number): number {
  if (spec.kind === 'pool') return spec.max2014(level);
  const value = loadSrdClass(spec.classId).levels[level - 1]?.values[spec.column!];
  return typeof value === 'number' ? value : 0;
}

function nameOf(spec: Spec, edition: RulesEdition): LocalizedText {
  const old = edition === '2014' ? NAMES_2014[spec.id] : undefined;
  if (old) return old;
  const cls = loadSrdClass(spec.classId);
  // The Barbarian column is "Rages": the feature name reads better as a label.
  return (spec.feature ? cls.features.find((f) => f.id === spec.feature)?.name : undefined) ?? cls.columns.find((c) => c.id === spec.column)!.name;
}

/**
 * The class resources of a character, one per class that has one at its level (nothing at level 1 for the Monk,
 * Sorcerer and Druid). 2024 maximums come from the SRD class tables; 2014 ones from the SRD 5.1 rules above.
 */
export function classResources(
  edition: RulesEdition,
  classes: readonly { classId: ClassId; level: number }[],
): ClassResource[] {
  const found: ClassResource[] = [];
  for (const spec of SPECS) {
    const entry = classes.find((c) => c.classId === spec.classId);
    if (!entry) continue;
    const level = Math.min(Math.max(entry.level, 1), MAX_CHARACTER_LEVEL);
    const max = edition === '2014' ? spec.max2014(level) : max2024(spec, level);
    if (max <= 0) continue;
    found.push({ id: spec.id, classId: spec.classId, name: nameOf(spec, edition), max, kind: spec.kind, recovery: spec.recovery[edition] });
  }
  return found;
}
