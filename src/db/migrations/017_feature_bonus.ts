import type { Migration } from './index';

/**
 * Schema v17: `character_features.bonus`, what a feature typed on the sheet adds to the attacks: JSON of `FeatureBonus`
 * (`src/rules/featureBonus.ts`), `null` for nothing. Those of the user's own options are in their `features` already.
 * Additive only.
 */
export const migration017FeatureBonus: Migration = {
  version: 17,
  name: 'feature bonus',
  async up(db) {
    await db.execAsync("ALTER TABLE character_features ADD COLUMN bonus TEXT NOT NULL DEFAULT 'null';");
  },
};
