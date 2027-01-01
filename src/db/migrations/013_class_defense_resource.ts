import type { Migration } from './index';

/**
 * Schema v13: what a class of the user gives beyond its features, JSON checked by `customClasses.ts` (`null`: nothing).
 * - `custom_classes.unarmored_defense`: `UnarmoredDefense`, the Armor Class without armor;
 * - `custom_classes.resource`: `CustomResource`, points to spend as Ki. What a character spent is in `character_resources`,
 *   under the id of the class (`custom-<id>`).
 * Additive only.
 */
export const migration013ClassDefenseResource: Migration = {
  version: 13,
  name: 'class defense and resource',
  async up(db) {
    await db.execAsync(`
ALTER TABLE custom_classes ADD COLUMN unarmored_defense TEXT NOT NULL DEFAULT 'null';
ALTER TABLE custom_classes ADD COLUMN resource TEXT NOT NULL DEFAULT 'null';
`);
  },
};
