import type { Migration } from './index';

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

/**
 * Schema v2: `app_meta`, a small key / value table for facts about the
 * database itself that are not user data. First use: the version of the
 * embedded SRD data last written into `spells` (key `srd_spells_version`), so
 * that the seed runs once per data version instead of at every start.
 *
 * Additive only: a new table, nothing existing is touched.
 */
const SQL = `
CREATE TABLE app_meta (
  key TEXT PRIMARY KEY NOT NULL CHECK (key <> ''),
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT ${NOW}
) WITHOUT ROWID;
`;

export const migration002AppMeta: Migration = {
  version: 2,
  name: 'app metadata',
  async up(db) {
    await db.execAsync(SQL);
  },
};
