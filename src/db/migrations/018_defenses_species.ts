import type { Migration } from './index';

/**
 * Schema v18. Both are JSON. Additive only.
 *
 * - `characters.defenses`: the armor, the shield and the effects on the Armor Class (`src/rules/defenses.ts`), `null` for none;
 * - `custom_origins.ability_bonuses`: what a species or an option of the user adds to the scores (2014), by ability.
 *
 * `custom_origins.spells` (v15) now also holds the spells of a species or an option, by character level.
 */
export const migration018DefensesSpecies: Migration = {
  version: 18,
  name: 'defenses and species bonuses',
  async up(db) {
    await db.execAsync(`
      ALTER TABLE characters ADD COLUMN defenses TEXT NOT NULL DEFAULT 'null';
      ALTER TABLE custom_origins ADD COLUMN ability_bonuses TEXT NOT NULL DEFAULT '{}';
    `);
  },
};
