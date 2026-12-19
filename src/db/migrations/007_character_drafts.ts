import type { Migration } from './index';

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

/**
 * Schema v7: `character_drafts`, the characters being created (guided creation), kept until the character
 * is saved or the user deletes the draft.
 *
 * Additive only: a new table, nothing existing is touched. The choices are one JSON text, whose shape is
 * numbered by `draft_version` and checked in full when it is read (`src/features/creation/draftJson.ts`):
 * the database does not look inside, so that a damaged draft can still be listed and deleted.
 *
 * AUTOINCREMENT: the id of a deleted draft is never given to another one, so a write that comes late
 * cannot overwrite a newer draft.
 */
const SQL = `
CREATE TABLE character_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL CHECK (id > 0),
  mode TEXT NOT NULL CHECK (mode IN ('guided', 'free')),
  edition TEXT NOT NULL CHECK (edition IN ('2024', '2014')),
  -- Where the user is. Not an enum: the steps change from one version of the app to the next.
  step TEXT NOT NULL CHECK (step <> ''),
  draft_version INTEGER NOT NULL CHECK (draft_version >= 1),
  json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT ${NOW},
  updated_at TEXT NOT NULL DEFAULT ${NOW}
);
`;

export const migration007CharacterDrafts: Migration = {
  version: 7,
  name: 'character drafts',
  async up(db) {
    await db.execAsync(SQL);
  },
};
