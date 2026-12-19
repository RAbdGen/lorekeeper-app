import type { Migration } from './index';

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

/**
 * Schema v5: SRD 5.1 spells (2014 rules) next to the SRD 5.2.1 ones.
 *
 * Schema v1 forbids it: `CHECK (source <> 'srd' OR edition = '2024')`. SQLite cannot drop a CHECK, so
 * `spells` is rebuilt with the procedure of https://www.sqlite.org/lang_altertable.html#otheralter
 * (hence `disableForeignKeys`; the runner switches the foreign keys off outside the transaction and runs
 * `PRAGMA foreign_key_check` before the commit):
 * - same columns, same order, **same `id`s**, so `spell_classes`, `spell_translations`, `character_spells`
 *   and `base_spell_id` stay valid; no row is changed;
 * - the indexes and the `spells_source_immutable` trigger of v1 are recreated;
 * - the CHECK on SRD rows becomes a namespace rule: a 2014 SRD spell has a slug starting with `srd51-`
 *   and a 2024 one does not, so the two editions of a spell are two rows with distinct slugs and the
 *   link between them is that prefix (see `srdCounterpartSlug`). `srd51-` can never collide with the
 *   `custom-` / `imported-` slugs of user spells (the slug CHECK keeps those prefixes apart).
 *
 * The 2014 spells themselves are written by the seed (`seedSrdSpells`), not by the migration.
 */
const SQL = `
CREATE TABLE spells_v5 (
  id INTEGER PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE CHECK (slug <> ''),
  level INTEGER NOT NULL CHECK (level BETWEEN 0 AND 9),
  school TEXT NOT NULL CHECK (school IN (
    'abjuration', 'conjuration', 'divination', 'enchantment',
    'evocation', 'illusion', 'necromancy', 'transmutation')),
  ritual INTEGER NOT NULL DEFAULT 0 CHECK (ritual IN (0, 1)),
  concentration INTEGER NOT NULL DEFAULT 0 CHECK (concentration IN (0, 1)),
  component_v INTEGER NOT NULL DEFAULT 0 CHECK (component_v IN (0, 1)),
  component_s INTEGER NOT NULL DEFAULT 0 CHECK (component_s IN (0, 1)),
  component_m INTEGER NOT NULL DEFAULT 0 CHECK (component_m IN (0, 1)),
  -- srd: embedded SRD data (5.2.1 = 2024, 5.1 = 2014), read-only; custom: created or copied by the
  -- user; imported: fetched by the user from an external site. custom and imported are editable.
  source TEXT NOT NULL CHECK (source IN ('srd', 'custom', 'imported')),
  -- Rules edition of the text. The same spell in both editions is two rows with distinct slugs.
  edition TEXT NOT NULL CHECK (edition IN ('2024', '2014')),
  -- Spell this one was copied from (custom), or its SRD equivalent (imported).
  base_spell_id INTEGER REFERENCES spells (id) ON DELETE SET NULL,
  source_url TEXT,
  imported_at TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW},
  updated_at TEXT NOT NULL DEFAULT ${NOW},
  CHECK (source <> 'srd' OR base_spell_id IS NULL),
  -- SRD rows: 2014 <=> slug starts with 'srd51-'.
  CHECK (source <> 'srd' OR ((edition = '2014') = (substr(slug, 1, 6) = 'srd51-'))),
  CHECK (source = 'imported' OR (source_url IS NULL AND imported_at IS NULL)),
  CHECK (source <> 'imported' OR imported_at IS NOT NULL),
  CHECK (CASE source
    WHEN 'custom' THEN substr(slug, 1, 7) = 'custom-'
    WHEN 'imported' THEN substr(slug, 1, 9) = 'imported-'
    ELSE substr(slug, 1, 7) <> 'custom-' AND substr(slug, 1, 9) <> 'imported-'
  END)
);

INSERT INTO spells_v5
  (id, slug, level, school, ritual, concentration, component_v, component_s, component_m,
   source, edition, base_spell_id, source_url, imported_at, created_at, updated_at)
SELECT
  id, slug, level, school, ritual, concentration, component_v, component_s, component_m,
  source, edition, base_spell_id, source_url, imported_at, created_at, updated_at
FROM spells;

DROP TABLE spells;
ALTER TABLE spells_v5 RENAME TO spells;

CREATE INDEX spells_level_idx ON spells (level);
CREATE INDEX spells_school_idx ON spells (school);
CREATE INDEX spells_base_spell_idx ON spells (base_spell_id);
CREATE INDEX spells_source_url_idx ON spells (source_url) WHERE source_url IS NOT NULL;

-- The source of a spell never changes: user edits of an SRD spell go to a custom copy.
CREATE TRIGGER spells_source_immutable
BEFORE UPDATE OF source ON spells
WHEN NEW.source <> OLD.source
BEGIN
  SELECT RAISE(ABORT, 'spells.source is immutable');
END;
`;

export const migration005Srd2014Spells: Migration = {
  version: 5,
  name: 'srd 2014 spells',
  disableForeignKeys: true,
  async up(db) {
    await db.execAsync(SQL);
  },
};
