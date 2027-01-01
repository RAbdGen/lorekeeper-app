import type { Migration } from './index';

/**
 * Schema v14: `custom_classes.spell_slots`, the spell slots of a class of the user that follows no table of the SRD: JSON
 * of `SlotTable` (`src/rules/classes.ts`), checked by `customClasses.ts`; `null`: those of its `progression`.
 * Additive only.
 */
export const migration014ClassSpellSlots: Migration = {
  version: 14,
  name: 'class spell slots',
  async up(db) {
    await db.execAsync("ALTER TABLE custom_classes ADD COLUMN spell_slots TEXT NOT NULL DEFAULT 'null';");
  },
};
