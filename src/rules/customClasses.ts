import type { CustomClass } from '../db/customClasses';
import type { CustomOrigin } from '../db/customOrigins';
import { CLASS_SPELLCASTING, isSrdClassId, type CasterProgression, type ClassId, type ClassSpellcasting } from './classes';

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

let options: ReadonlyMap<string, CustomOrigin> = new Map();

/** The user's own subclasses, species and the like, by ref (`custom:<id>`), kept in memory as the classes are (`src/db/customOrigins.ts`). */
export const getCustomOptions = (): ReadonlyMap<string, CustomOrigin> => options;

export function setCustomOptions(list: readonly CustomOrigin[]): void {
  options = new Map(list.map((o) => [o.ref, o]));
}

/** Spellcasting of a class as a character has it, its subclass included. */
export interface CharacterSpellcasting extends Omit<ClassSpellcasting, 'progression'> {
  /** `third`: given by a subclass of the user to a class that does not cast. */
  progression: CasterProgression | 'third';
  /** The class whose spells it picks from, when it is another one. */
  list?: ClassId;
}

const NO_SPELLCASTING: ClassSpellcasting = { progression: 'none', ability: null };

/** Spellcasting of any class; none for one of the user's own that no longer exists. That of a subclass counts only when the class has none. */
export function spellcastingOf(classId: ClassId, subclassRef?: string | null): CharacterSpellcasting {
  const own = isSrdClassId(classId) ? CLASS_SPELLCASTING[classId] : (getCustomClasses().get(classId)?.spellcasting ?? NO_SPELLCASTING);
  const subclass = own.progression === 'none' && subclassRef ? options.get(subclassRef) : undefined;
  return subclass?.spellcasting && subclass.classId === classId ? { progression: 'third', ...subclass.spellcasting } : own;
}

export function onCustomClassesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
