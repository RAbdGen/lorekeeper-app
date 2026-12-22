import type { Migration } from './index';

/**
 * Schema v8: `character_resources`, what a character has spent of its class resources (Ki / Focus Points,
 * Sorcery Points, Rage, Lay on Hands, Wild Shape).
 *
 * Additive only: a new table, nothing existing is touched. Like the spell slots, only the number used is
 * stored; the maximum is computed from the classes (`src/rules/classResources.ts`). `resource_id` is not an
 * enum here, so that a new resource needs no table rebuild; the backup checks it (`db/backup/schema.ts`).
 */
const SQL = `
CREATE TABLE character_resources (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  resource_id TEXT NOT NULL CHECK (resource_id <> ''),
  used INTEGER NOT NULL DEFAULT 0 CHECK (used >= 0),
  PRIMARY KEY (character_id, resource_id)
) WITHOUT ROWID;
`;

export const migration008ClassResources: Migration = {
  version: 8,
  name: 'class resources',
  async up(db) {
    await db.execAsync(SQL);
  },
};
