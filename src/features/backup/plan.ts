import { matchUserData, readBackupData, readSrdSlugs, withoutUnknownSpells, type BackupCounts, type BackupData } from '../../db/backup';
import type { LocalizedPair } from '../../db/customOrigins';
import { customClassNumber, type ClassId } from '../../rules/classes';
import type { SqlDatabase } from '../../db/types';
import { countsOf, type Backup } from './format';

export interface PlannedCharacter {
  /** Id in the file. */
  id: number;
  name: string;
  /** `customName`: of a class of the file, whose id means nothing on this phone. */
  classes: { classId: ClassId; customName: LocalizedPair | null; level: number }[];
  /** `identical`: the same sheet is already here. `sameName`: another sheet of that name is. */
  status: 'new' | 'identical' | 'sameName';
  /** SRD spells of the sheet this app does not know. */
  missing: string[];
}

/** What the review screen shows. Nothing is written. */
export interface ImportPlan {
  characters: PlannedCharacter[];
  /** Classes, options and spells of the file, and those this phone already has. */
  customClasses: { total: number; known: number };
  customOrigins: { total: number; known: number };
  spells: { total: number; known: number };
  /** What "replace everything" would remove. */
  current: BackupCounts;
}

export function planFrom(file: BackupData, current: BackupData, srdSlugs: ReadonlySet<string>): ImportPlan {
  const { data, missing } = withoutUnknownSpells(file, srdSlugs);
  const matches = matchUserData(data, current);
  const customNames = new Map(data.customClasses.map(({ id, row }) => [id, { fr: String(row.name_fr), en: String(row.name_en) }]));
  const names = new Set(current.characters.map((c) => c.row.name));
  return {
    characters: data.characters.map(({ id, row, children }) => ({
      id,
      name: String(row.name),
      classes: children.character_classes.map((c) => ({
        classId: c.class as ClassId,
        customName: customNames.get(customClassNumber(String(c.class)) ?? -1) ?? null,
        level: Number(c.level),
      })),
      status: matches.identical.has(id) ? 'identical' : names.has(row.name) ? 'sameName' : 'new',
      missing: (missing.get(id) ?? []).map((m) => m.slug),
    })),
    customClasses: { total: data.customClasses.length, known: matches.classes.size },
    customOrigins: { total: data.customOrigins.length, known: matches.origins.size },
    spells: { total: data.spells.length, known: matches.spells.size },
    current: countsOf(current),
  };
}

export async function planImport(db: SqlDatabase, backup: Backup): Promise<ImportPlan> {
  return planFrom(backup.data, await readBackupData(db), await readSrdSlugs(db));
}

/** The characters checked at first: all but those already here. */
export const defaultSelection = (plan: ImportPlan): Set<number> =>
  new Set(plan.characters.filter((c) => c.status !== 'identical').map((c) => c.id));

/** False when "add" would write nothing. */
export const addsSomething = (plan: ImportPlan, selected: ReadonlySet<number>): boolean =>
  selected.size > 0 || [plan.customClasses, plan.customOrigins, plan.spells].some(({ known, total }) => known < total);
