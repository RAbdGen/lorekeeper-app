import type { Migration } from './index';

/**
 * Schema v16: `characters.wild_shape`, the animal a druid is now: JSON of `WildShape` (`src/rules/wildShape.ts`), `null`
 * in its normal form. Additive only.
 */
export const migration016WildShape: Migration = {
  version: 16,
  name: 'wild shape',
  async up(db) {
    await db.execAsync("ALTER TABLE characters ADD COLUMN wild_shape TEXT NOT NULL DEFAULT 'null';");
  },
};
