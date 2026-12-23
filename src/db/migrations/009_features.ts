import type { Migration } from './index';

/**
 * Schema v9: features of the user's own options, skills of the user's own backgrounds, features pinned to the
 * play screen, and features that cost points of a class resource (Metamagic).
 *
 * Additive only: every new column has a default, no row is rewritten and no table rebuilt (the v6 triggers stay).
 * - `custom_origins.features`: JSON list of `CustomFeature` (level, name and text in both languages);
 * - `custom_origins.skills`: JSON list of skill ids (backgrounds only);
 * - `characters.pinned_features`: JSON list of keys of the features worked out from the rules (`featureKeys.ts`);
 *   they have no row of their own;
 * - `character_features.pinned`: the same for a feature typed on the sheet;
 * - `character_features.resource_id` and `resource_cost`: the points it spends, both or none.
 *
 * JSON rather than tables: each list is always read and written whole with its row. `customOrigins.ts` and
 * `featureKeys.ts` check the content, and so does a backup.
 */
const SQL = `
ALTER TABLE custom_origins ADD COLUMN features TEXT NOT NULL DEFAULT '[]';
ALTER TABLE custom_origins ADD COLUMN skills TEXT NOT NULL DEFAULT '[]';
ALTER TABLE characters ADD COLUMN pinned_features TEXT NOT NULL DEFAULT '[]';
ALTER TABLE character_features ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1));
ALTER TABLE character_features ADD COLUMN resource_id TEXT CHECK (resource_id <> '');
ALTER TABLE character_features ADD COLUMN resource_cost INTEGER
  CHECK ((resource_cost IS NULL) = (resource_id IS NULL) AND (resource_cost IS NULL OR resource_cost BETWEEN 1 AND 99));
`;

export const migration009Features: Migration = {
  version: 9,
  name: 'features',
  async up(db) {
    await db.execAsync(SQL);
  },
};
