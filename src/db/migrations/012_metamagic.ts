import type { Migration } from './index';

/**
 * Schema v12: `characters.metamagic`, JSON list of the Metamagic options the character knows (ids of the
 * `metamagic-options` list of the SRD, the same in both editions). Names, costs and texts are read from the SRD.
 * Additive only.
 */
export const migration012Metamagic: Migration = {
  version: 12,
  name: 'metamagic',
  async up(db) {
    await db.execAsync("ALTER TABLE characters ADD COLUMN metamagic TEXT NOT NULL DEFAULT '[]';");
  },
};
