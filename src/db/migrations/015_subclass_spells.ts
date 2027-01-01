import type { Migration } from './index';

/**
 * Schema v15: what a subclass of the user gives to cast, in `custom_origins`. Both are JSON checked by `customOrigins.ts`.
 *
 * - `spells`: the spells always prepared, each with the class level that gives it, named by slug (`SubclassSpell`);
 * - `spellcasting`: the ability and the class whose spells it picks from (`SubclassSpellcasting`), or `null`.
 *
 * Additive only.
 */
export const migration015SubclassSpells: Migration = {
  version: 15,
  name: 'subclass spells',
  async up(db) {
    await db.execAsync(`
      ALTER TABLE custom_origins ADD COLUMN spells TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE custom_origins ADD COLUMN spellcasting TEXT NOT NULL DEFAULT 'null';
    `);
  },
};
