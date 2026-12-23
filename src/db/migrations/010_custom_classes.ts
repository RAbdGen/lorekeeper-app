import { DataError } from '../errors';
import type { SqlDatabase } from '../types';
import type { Migration } from './index';

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

/** The CHECK of v6 on `custom_origins.class_id`, as it is in the stored definition of the table. */
const OLD_CLASS_CHECK = /class_id TEXT CHECK \(class_id IN \(([^)]*)\)\)/;

/** True when `value` names a class of the user (`custom-<id>`) that is not in `custom_classes`. */
const missingClass = (value: string) => `${value} GLOB 'custom-*'
  AND NOT EXISTS (SELECT 1 FROM custom_classes WHERE 'custom-' || id = ${value})`;

const classTrigger = (table: string, column: string, event: 'insert' | 'update') => `
CREATE TRIGGER ${table}_custom_class_${event}
BEFORE ${event === 'insert' ? 'INSERT' : `UPDATE OF ${column}`} ON ${table}
WHEN ${missingClass(`NEW.${column}`)}
BEGIN
  SELECT RAISE(ABORT, 'unknown custom class');
END;`;

/**
 * Schema v10: `custom_classes`, the classes the user creates.
 *
 * Such a class is named `custom-<id>` wherever an SRD class is named by its code: `character_classes.class`,
 * `character_spells.source_class`, `spell_classes.class`, `character_original_texts.class_id` (any text since v1)
 * and `custom_origins.class_id`, whose CHECK only knew the twelve codes: that table is rebuilt, with the same rows,
 * ids, indexes, triggers and next id.
 *
 * The lists are JSON, as in v9 (`customClasses.ts` checks the content, and so does a backup). `weapons`, `armor` and
 * `tools` are free texts. An id is never changed nor reused (AUTOINCREMENT).
 *
 * Integrity, as a foreign key would give it: a row can only name a class that exists, and a class named by a
 * character, a spell or a subclass cannot be deleted. `character_original_texts` is left out: it keeps the text of
 * a class the character no longer has, and it can never be edited, so it would lock the class for good.
 */
const SQL = `
CREATE TABLE custom_classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL CHECK (id > 0),
  name_fr TEXT NOT NULL DEFAULT '',
  name_en TEXT NOT NULL DEFAULT '',
  description_fr TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  hit_die INTEGER NOT NULL CHECK (hit_die IN (6, 8, 10, 12)),
  primary_abilities TEXT NOT NULL DEFAULT '[]',
  saving_throws TEXT NOT NULL DEFAULT '[]',
  skill_count INTEGER NOT NULL DEFAULT 0 CHECK (skill_count BETWEEN 0 AND 18),
  -- Skills to pick from, empty for any skill.
  skills TEXT NOT NULL DEFAULT '[]',
  weapons TEXT NOT NULL DEFAULT '',
  armor TEXT NOT NULL DEFAULT '',
  tools TEXT NOT NULL DEFAULT '',
  progression TEXT NOT NULL DEFAULT 'none' CHECK (progression IN ('none', 'half', 'full', 'pact')),
  spell_ability TEXT CHECK (spell_ability IN ('strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma')),
  subclass_level INTEGER NOT NULL DEFAULT 3 CHECK (subclass_level BETWEEN 1 AND 20),
  features TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT ${NOW},
  updated_at TEXT NOT NULL DEFAULT ${NOW},
  CHECK (trim(name_fr) <> '' OR trim(name_en) <> ''),
  CHECK ((progression = 'none') = (spell_ability IS NULL))
);

CREATE TRIGGER custom_classes_id_immutable
BEFORE UPDATE ON custom_classes
WHEN NEW.id IS NOT OLD.id
BEGIN
  SELECT RAISE(ABORT, 'custom_classes id is immutable');
END;

-- REPLACE deletes the old row without firing its DELETE trigger (see custom_origins_insert_existing, v6).
CREATE TRIGGER custom_classes_insert_existing
BEFORE INSERT ON custom_classes
WHEN EXISTS (SELECT 1 FROM custom_classes WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'custom_classes id already exists');
END;

CREATE TRIGGER custom_classes_in_use
BEFORE DELETE ON custom_classes
WHEN EXISTS (SELECT 1 FROM character_classes WHERE class = 'custom-' || OLD.id)
  OR EXISTS (SELECT 1 FROM character_spells WHERE source_class = 'custom-' || OLD.id)
  OR EXISTS (SELECT 1 FROM spell_classes WHERE class = 'custom-' || OLD.id)
  OR EXISTS (SELECT 1 FROM custom_origins WHERE class_id = 'custom-' || OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'custom class in use');
END;
${classTrigger('character_classes', 'class', 'insert')}
${classTrigger('character_classes', 'class', 'update')}
${classTrigger('character_spells', 'source_class', 'insert')}
${classTrigger('character_spells', 'source_class', 'update')}
${classTrigger('spell_classes', 'class', 'insert')}
${classTrigger('spell_classes', 'class', 'update')}
-- No update trigger: class_id never changes (custom_origins_shape_immutable, v6).
${classTrigger('custom_origins', 'class_id', 'insert')}
`;

/** Rebuilds `custom_origins` with the new CHECK, by the procedure of `migrate.ts`. */
async function rebuildCustomOrigins(db: SqlDatabase): Promise<void> {
  const objects = await db.getAllAsync<{ type: string; name: string; sql: string }>(
    `SELECT type, name, sql FROM sqlite_schema
     WHERE sql IS NOT NULL AND ((type = 'trigger' AND sql LIKE '%custom_origins%') OR (type = 'index' AND tbl_name = 'custom_origins'))`,
    [],
  );
  const table = await db.getFirstAsync<{ sql: string }>("SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = 'custom_origins'", []);
  const sequence = await db.getFirstAsync<{ seq: number }>("SELECT seq FROM sqlite_sequence WHERE name = 'custom_origins'", []);
  const next = (table?.sql ?? '')
    .replace(/^CREATE TABLE "?custom_origins"?/, 'CREATE TABLE custom_origins_new')
    .replace(
      OLD_CLASS_CHECK,
      `class_id TEXT CHECK (class_id IN ($1)
    OR (class_id GLOB 'custom-[1-9]*' AND substr(class_id, 8) NOT GLOB '*[^0-9]*'))`,
    );
  if (!next.startsWith('CREATE TABLE custom_origins_new') || !next.includes("GLOB 'custom-[1-9]*'")) {
    throw new DataError('migration_failed', 'Unexpected definition of custom_origins');
  }

  for (const { type, name } of objects) if (type === 'trigger') await db.execAsync(`DROP TRIGGER ${name}`);
  await db.execAsync(`${next};
    INSERT INTO custom_origins_new SELECT * FROM custom_origins;
    DROP TABLE custom_origins;
    ALTER TABLE custom_origins_new RENAME TO custom_origins;`);
  for (const { sql } of objects) await db.execAsync(sql);
  // The copy only restored the highest id still there.
  await db.runAsync("DELETE FROM sqlite_sequence WHERE name = 'custom_origins'", []);
  if (sequence) await db.runAsync("INSERT INTO sqlite_sequence (name, seq) VALUES ('custom_origins', ?)", [sequence.seq]);
}

export const migration010CustomClasses: Migration = {
  version: 10,
  name: 'custom classes',
  disableForeignKeys: true,
  async up(db) {
    await rebuildCustomOrigins(db);
    await db.execAsync(SQL);
  },
};
