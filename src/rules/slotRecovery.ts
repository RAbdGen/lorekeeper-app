import type { RulesEdition } from './spellcasting';

/** Arcane Recovery (Wizard) and Natural Recovery (Circle of the Land): no slot of level 6 or higher. */
export const MAX_RECOVERED_SLOT_LEVEL = 5;

/** Combined level of the slots they give back: half the class level, rounded up (SRD 5.2.1 and 5.1). */
export const recoveryBudget = (classLevel: number): number => Math.ceil(classLevel / 2);

/**
 * "Creating Spell Slots" table of the Sorcerer, the same cost in the SRD 5.2.1 and 5.1. The minimum Sorcerer
 * level is only in the 5.2.1.
 */
const SLOT_CREATION = [
  { level: 1, cost: 2, minLevel: 2 },
  { level: 2, cost: 3, minLevel: 3 },
  { level: 3, cost: 5, minLevel: 5 },
  { level: 4, cost: 6, minLevel: 7 },
  { level: 5, cost: 7, minLevel: 9 },
] as const;

/** The slots a Sorcerer of that level can make from Sorcery Points, with their cost. */
export const creatableSlots = (edition: RulesEdition, sorcererLevel: number): { level: number; cost: number }[] =>
  SLOT_CREATION.filter((s) => sorcererLevel >= (edition === '2024' ? s.minLevel : 2)).map(({ level, cost }) => ({ level, cost }));
