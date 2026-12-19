import type { Migration } from './index';

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

/**
 * Schema v1: spells (language-neutral data + one row per locale), characters,
 * multiclass levels, spells known / prepared, used spell slots.
 *
 * Booleans are INTEGER 0/1. Codes (school, class, locale, alignment, status)
 * are language-neutral; the UI translates them. Timestamps are ISO 8601 UTC.
 */
const SQL = `
CREATE TABLE spells (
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
  -- srd: embedded SRD 5.2.1 data (read-only); custom: created or copied by the
  -- user; imported: fetched by the user from an external site. custom and
  -- imported are editable.
  source TEXT NOT NULL CHECK (source IN ('srd', 'custom', 'imported')),
  -- Rules edition of the text. SRD 5.2.1 is 2024; imports may be 2014 or 2024.
  -- The same spell in both editions is two rows with distinct slugs.
  edition TEXT NOT NULL CHECK (edition IN ('2024', '2014')),
  -- Spell this one was copied from (custom), or its SRD equivalent (imported).
  base_spell_id INTEGER REFERENCES spells (id) ON DELETE SET NULL,
  source_url TEXT,
  imported_at TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW},
  updated_at TEXT NOT NULL DEFAULT ${NOW},
  CHECK (source <> 'srd' OR base_spell_id IS NULL),
  CHECK (source <> 'srd' OR edition = '2024'),
  CHECK (source = 'imported' OR (source_url IS NULL AND imported_at IS NULL)),
  CHECK (source <> 'imported' OR imported_at IS NOT NULL),
  -- One global slug namespace; user spells carry a prefix so that neither an
  -- SRD import nor a user import can ever collide with the other.
  CHECK (CASE source
    WHEN 'custom' THEN substr(slug, 1, 7) = 'custom-'
    WHEN 'imported' THEN substr(slug, 1, 9) = 'imported-'
    ELSE substr(slug, 1, 7) <> 'custom-' AND substr(slug, 1, 9) <> 'imported-'
  END)
);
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

CREATE TABLE spell_classes (
  spell_id INTEGER NOT NULL REFERENCES spells (id) ON DELETE CASCADE,
  class TEXT NOT NULL CHECK (class <> ''),
  PRIMARY KEY (spell_id, class)
) WITHOUT ROWID;
CREATE INDEX spell_classes_class_idx ON spell_classes (class, spell_id);

CREATE TABLE spell_translations (
  spell_id INTEGER NOT NULL REFERENCES spells (id) ON DELETE CASCADE,
  locale TEXT NOT NULL CHECK (locale IN ('fr', 'en')),
  name TEXT NOT NULL CHECK (name <> ''),
  casting_time TEXT NOT NULL,
  spell_range TEXT NOT NULL,
  material TEXT,
  duration TEXT NOT NULL,
  description TEXT NOT NULL,
  higher_levels TEXT,
  PRIMARY KEY (spell_id, locale)
);
CREATE INDEX spell_translations_name_idx ON spell_translations (name COLLATE NOCASE);

CREATE TABLE characters (
  id INTEGER PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (name <> ''),
  species TEXT NOT NULL DEFAULT '',
  background TEXT NOT NULL DEFAULT '',
  alignment TEXT CHECK (alignment IN (
    'lawful-good', 'neutral-good', 'chaotic-good',
    'lawful-neutral', 'neutral', 'chaotic-neutral',
    'lawful-evil', 'neutral-evil', 'chaotic-evil')),
  strength INTEGER NOT NULL DEFAULT 10 CHECK (strength BETWEEN 1 AND 30),
  dexterity INTEGER NOT NULL DEFAULT 10 CHECK (dexterity BETWEEN 1 AND 30),
  constitution INTEGER NOT NULL DEFAULT 10 CHECK (constitution BETWEEN 1 AND 30),
  intelligence INTEGER NOT NULL DEFAULT 10 CHECK (intelligence BETWEEN 1 AND 30),
  wisdom INTEGER NOT NULL DEFAULT 10 CHECK (wisdom BETWEEN 1 AND 30),
  charisma INTEGER NOT NULL DEFAULT 10 CHECK (charisma BETWEEN 1 AND 30),
  hp_max INTEGER NOT NULL DEFAULT 1 CHECK (hp_max >= 0),
  hp_current INTEGER NOT NULL DEFAULT 1 CHECK (hp_current >= 0),
  hp_temp INTEGER NOT NULL DEFAULT 0 CHECK (hp_temp >= 0),
  notes TEXT NOT NULL DEFAULT '',
  portrait_uri TEXT,
  pact_slots_used INTEGER NOT NULL DEFAULT 0 CHECK (pact_slots_used >= 0),
  created_at TEXT NOT NULL DEFAULT ${NOW},
  updated_at TEXT NOT NULL DEFAULT ${NOW}
);

CREATE TABLE character_classes (
  id INTEGER PRIMARY KEY NOT NULL,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  class TEXT NOT NULL CHECK (class <> ''),
  subclass TEXT,
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 20),
  -- 0 = starting class (matters for multiclass proficiencies).
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (character_id, class)
);

CREATE TABLE character_spells (
  id INTEGER PRIMARY KEY NOT NULL,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  spell_id INTEGER NOT NULL REFERENCES spells (id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('known', 'prepared', 'always_prepared')),
  -- Class whose spellcasting ability applies; NULL = other source (feat, species…).
  source_class TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE UNIQUE INDEX character_spells_unique_idx
  ON character_spells (character_id, spell_id, COALESCE(source_class, ''));
CREATE INDEX character_spells_spell_idx ON character_spells (spell_id);

-- Only used slots are stored; maximums are computed from the classes (src/rules).
CREATE TABLE character_spell_slots (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  slot_level INTEGER NOT NULL CHECK (slot_level BETWEEN 1 AND 9),
  used INTEGER NOT NULL DEFAULT 0 CHECK (used >= 0),
  PRIMARY KEY (character_id, slot_level)
) WITHOUT ROWID;
`;

export const migration001Initial: Migration = {
  version: 1,
  name: 'initial schema',
  async up(db) {
    await db.execAsync(SQL);
  },
};
