import type { CustomClass } from '../db/customClasses';
import { CLASS_SPELLCASTING, isSrdClassId, type ClassId, type ClassSpellcasting } from './classes';

/**
 * The user's own classes, by class id. The rules read them synchronously, so they are kept here in memory: the
 * repository (`src/db/customClasses.ts`) fills this when the database opens and after each write or import.
 */
export type CustomClasses = ReadonlyMap<ClassId, CustomClass>;

let classes: CustomClasses = new Map();
const listeners = new Set<() => void>();

/** A new map after each change, never one that is edited in place. */
export const getCustomClasses = (): CustomClasses => classes;

export function setCustomClasses(list: readonly CustomClass[]): void {
  classes = new Map(list.map((c) => [c.classId, c]));
  for (const listener of [...listeners]) listener();
}

const NO_SPELLCASTING: ClassSpellcasting = { progression: 'none', ability: null };

/** Spellcasting of any class; none for one of the user's own that no longer exists. */
export function spellcastingOf(classId: ClassId): ClassSpellcasting {
  return isSrdClassId(classId) ? CLASS_SPELLCASTING[classId] : (getCustomClasses().get(classId)?.spellcasting ?? NO_SPELLCASTING);
}

export function onCustomClassesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
