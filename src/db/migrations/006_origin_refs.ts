import type { Migration } from './index';

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

/** CHECK of a species, background or subclass ref: `srd:<2014|2024>:<slug>` or `custom:<id>` (see `originRefs.ts`). */
const plainRef = (column: string) => `(${column} IS NULL
  OR (${column} GLOB 'srd:20[12]4:[a-z0-9]*' AND substr(${column}, 10) NOT GLOB '*[^a-z0-9-]*')
  OR (${column} GLOB 'custom:[1-9]*' AND substr(${column}, 8) NOT GLOB '*[^0-9]*'))`;

/** CHECK of a species option ref: `srd:<edition>:<species>/<option>` or `custom:<id>`. */
const optionRef = (column: string) => `(${column} IS NULL
  OR (${column} GLOB 'srd:20[12]4:[a-z0-9]*/[a-z0-9]*' AND substr(${column}, 10) NOT GLOB '*[^a-z0-9/-]*'
      AND ${column} NOT GLOB '*/*/*')
  OR (${column} GLOB 'custom:[1-9]*' AND substr(${column}, 8) NOT GLOB '*[^0-9]*'))`;

/** Id of a `custom:<id>` value, compared with `custom_origins.id`. */
const customId = (value: string) => `CAST(substr(${value}, 8) AS INTEGER)`;
const isCustom = (value: string) => `${value} GLOB 'custom:*'`;

/** True when `value` is a custom ref that names no `custom_origins` row of that kind. */
const missingCustom = (value: string, kind: string, extra = '') => `(${isCustom(value)} AND NOT EXISTS (
  SELECT 1 FROM custom_origins WHERE id = ${customId(value)} AND kind = '${kind}' ${extra}))`;

/**
 * The species option of a character belongs to its species: an SRD option ref starts with the species ref,
 * a custom option's `parent_ref` is the species ref. No species, no option.
 */
const badOption = `(NEW.species_option_ref IS NOT NULL AND (NEW.species_ref IS NULL
  OR (NEW.species_option_ref GLOB 'srd:*'
      AND substr(NEW.species_option_ref, 1, instr(NEW.species_option_ref, '/') - 1) <> NEW.species_ref)
  OR (${isCustom('NEW.species_option_ref')} AND NOT EXISTS (
      SELECT 1 FROM custom_origins
      WHERE id = ${customId('NEW.species_option_ref')} AND kind = 'species_option' AND parent_ref = NEW.species_ref))))`;

const characterRefsInvalid = `${missingCustom('NEW.species_ref', 'species')}
  OR ${missingCustom('NEW.background_ref', 'background')}
  OR ${badOption}`;

const subclassRefInvalid = missingCustom('NEW.subclass_ref', 'subclass', 'AND class_id = NEW.class');

const usedBy = (id: string) => `EXISTS (
    SELECT 1 FROM characters
    WHERE species_ref = 'custom:' || ${id} OR species_option_ref = 'custom:' || ${id} OR background_ref = 'custom:' || ${id})
  OR EXISTS (SELECT 1 FROM character_classes WHERE subclass_ref = 'custom:' || ${id})
  OR EXISTS (SELECT 1 FROM custom_origins WHERE parent_ref = 'custom:' || ${id})`;

/**
 * Schema v6: references to the origin catalog and the user's own options.
 *
 * Additive only. New nullable columns, so every v5 character keeps all its values and gets NULL refs:
 * - `characters.species_ref`, `species_option_ref`, `background_ref`;
 * - `character_classes.subclass_ref`.
 * The free-text columns `species`, `background` and `subclass` stay: they are the display fallback and the
 * only value of every imported (2014) sheet. When a ref is set, the label comes from the catalog (or the
 * custom row) in the current language; the text is a snapshot kept for when the ref cannot be resolved.
 *
 * `character_original_texts` keeps what the sheet really said, apart from that text, which a choice
 * replaces. Written once: by this migration (every v5 text was typed or imported, no ref existed), when a
 * character is created, or later for a field that has none: the name kept when a custom option is deleted,
 * or a free text about to be replaced by a choice. Never a catalog label, and never updated or replaced
 * (triggers). One row per field; a subclass has one per class, keyed by the class and not by the
 * `character_classes` row, so that removing a class or replacing it by another loses nothing: the text is
 * there again if the class comes back.
 *
 * `custom_origins`: options the user creates for what the SRD does not have (never embedded), reusable by
 * every character. One row per option, names and descriptions in two columns per language (the app has
 * exactly two languages; at least one name is required, the other language falls back to it):
 * - `kind`: species | species_option | background | subclass;
 * - `class_id`: the class of a subclass (required for subclasses, NULL otherwise);
 * - `parent_ref`: the species a species option belongs to, an SRD (`srd:2014:elf`) or custom ref. A ref
 *   rather than a `parent_id`, so that a user lineage can extend an SRD species (a lineage of your own
 *   under the SRD Elf) as well as a custom one;
 * - `edition`: 2014 or 2024, NULL for both.
 * `id`, `kind`, `class_id` and `parent_ref` cannot change once created (a character using it would no longer
 * fit), an existing row cannot be replaced by an insert, and an id is never reused (AUTOINCREMENT).
 *
 * Integrity of the custom half of the refs, as a foreign key would give it (the SRD half has none, see
 * `originRefs.ts`):
 * - a character can only point to an existing custom row of the right kind (a subclass of its class row,
 *   an option of its species);
 * - a custom row used by a character, or the parent of another custom row, cannot be deleted. The
 *   repository can first replace the refs by the option's name as text (`deleteCustomOrigin`).
 */
const SQL = `
ALTER TABLE characters ADD COLUMN species_ref TEXT CHECK ${plainRef('species_ref')};
ALTER TABLE characters ADD COLUMN species_option_ref TEXT CHECK ${optionRef('species_option_ref')};
ALTER TABLE characters ADD COLUMN background_ref TEXT CHECK ${plainRef('background_ref')};
ALTER TABLE character_classes ADD COLUMN subclass_ref TEXT CHECK ${plainRef('subclass_ref')};

CREATE TABLE character_original_texts (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  field TEXT NOT NULL CHECK (field IN ('species', 'background', 'subclass')),
  -- Class of a subclass, '' for the other fields.
  class_id TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL CHECK (trim(text) <> ''),
  PRIMARY KEY (character_id, field, class_id),
  CHECK ((field = 'subclass') = (class_id <> ''))
) WITHOUT ROWID;

INSERT INTO character_original_texts (character_id, field, class_id, text)
SELECT id, 'species', '', trim(species) FROM characters WHERE trim(species) <> ''
UNION ALL
SELECT id, 'background', '', trim(background) FROM characters WHERE trim(background) <> ''
UNION ALL
SELECT character_id, 'subclass', class, trim(subclass) FROM character_classes WHERE trim(COALESCE(subclass, '')) <> '';

CREATE TRIGGER character_original_texts_immutable
BEFORE UPDATE ON character_original_texts
BEGIN
  SELECT RAISE(ABORT, 'an original text is never replaced');
END;

CREATE TRIGGER character_original_texts_insert_existing
BEFORE INSERT ON character_original_texts
WHEN EXISTS (
  SELECT 1 FROM character_original_texts
  WHERE character_id = NEW.character_id AND field = NEW.field AND class_id = NEW.class_id)
BEGIN
  SELECT RAISE(ABORT, 'an original text is never replaced');
END;

CREATE TABLE custom_origins (
  -- Never reused: a draft may still hold the ref of a deleted row. Positive, see custom_origins_insert_existing.
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL CHECK (id > 0),
  kind TEXT NOT NULL CHECK (kind IN ('species', 'species_option', 'background', 'subclass')),
  class_id TEXT CHECK (class_id IN (
    'barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk',
    'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard')),
  parent_ref TEXT CHECK ${plainRef('parent_ref')},
  edition TEXT CHECK (edition IN ('2024', '2014')),
  name_fr TEXT NOT NULL DEFAULT '',
  name_en TEXT NOT NULL DEFAULT '',
  description_fr TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ${NOW},
  updated_at TEXT NOT NULL DEFAULT ${NOW},
  CHECK (trim(name_fr) <> '' OR trim(name_en) <> ''),
  CHECK ((kind = 'subclass') = (class_id IS NOT NULL)),
  CHECK ((kind = 'species_option') = (parent_ref IS NOT NULL)),
  CHECK (parent_ref IS NULL OR parent_ref <> 'custom:' || id)
);
CREATE INDEX custom_origins_kind_idx ON custom_origins (kind, class_id);
CREATE INDEX custom_origins_parent_idx ON custom_origins (parent_ref) WHERE parent_ref IS NOT NULL;

-- No column list: "UPDATE OF id" does not see an update that names the column "rowid".
CREATE TRIGGER custom_origins_shape_immutable
BEFORE UPDATE ON custom_origins
WHEN NEW.id IS NOT OLD.id OR NEW.kind IS NOT OLD.kind OR NEW.class_id IS NOT OLD.class_id OR NEW.parent_ref IS NOT OLD.parent_ref
BEGIN
  SELECT RAISE(ABORT, 'custom_origins id, kind, class_id and parent_ref are immutable');
END;

-- REPLACE deletes the old row without firing its DELETE trigger. An automatic id is -1 here, which no row has.
CREATE TRIGGER custom_origins_insert_existing
BEFORE INSERT ON custom_origins
WHEN EXISTS (SELECT 1 FROM custom_origins WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'custom_origins id already exists');
END;

-- A custom species option hangs under a species (SRD or custom), never under an option or a background.
CREATE TRIGGER custom_origins_parent_insert
BEFORE INSERT ON custom_origins
WHEN ${missingCustom('NEW.parent_ref', 'species')}
BEGIN
  SELECT RAISE(ABORT, 'custom_origins.parent_ref must name a species');
END;

CREATE TRIGGER custom_origins_in_use
BEFORE DELETE ON custom_origins
WHEN ${usedBy('OLD.id')}
BEGIN
  SELECT RAISE(ABORT, 'custom origin in use');
END;

CREATE TRIGGER characters_origin_refs_insert
BEFORE INSERT ON characters
WHEN ${characterRefsInvalid}
BEGIN
  SELECT RAISE(ABORT, 'invalid origin reference');
END;

CREATE TRIGGER characters_origin_refs_update
BEFORE UPDATE OF species_ref, species_option_ref, background_ref ON characters
WHEN ${characterRefsInvalid}
BEGIN
  SELECT RAISE(ABORT, 'invalid origin reference');
END;

CREATE TRIGGER character_classes_subclass_ref_insert
BEFORE INSERT ON character_classes
WHEN ${subclassRefInvalid}
BEGIN
  SELECT RAISE(ABORT, 'invalid subclass reference');
END;

CREATE TRIGGER character_classes_subclass_ref_update
BEFORE UPDATE OF class, subclass_ref ON character_classes
WHEN ${subclassRefInvalid}
BEGIN
  SELECT RAISE(ABORT, 'invalid subclass reference');
END;
`;

/**
 * Frozen once shipped: the helpers above only build this one string, they are not shared with the
 * repositories (a later change of `originRefs.ts` must not change what v6 created).
 */
export const migration006OriginRefs: Migration = {
  version: 6,
  name: 'origin refs',
  async up(db) {
    await db.execAsync(SQL);
  },
};
