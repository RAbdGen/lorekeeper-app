import type { Migration } from './index';

/**
 * Schema v3: a full character sheet, able to hold both a 2024 character built
 * in the app and a 2014 character imported from an AideDD sheet.
 *
 * Additive only (ADD COLUMN with a default, new tables): every v2 row keeps
 * its values, and gets `edition = '2024'` and neutral defaults.
 *
 * Computed values and their overrides. A value the rules can compute is not
 * stored; a nullable `*_override` (or an override table) holds a total typed
 * by the user or read from an imported sheet, which wins over the rules when
 * it is not NULL. This covers sheets that only give totals (AideDD) and 2014
 * characters whose numbers do not follow the 2024 tables:
 * - `characters.ac_override`: Armor Class (computed: 10 + DEX, no armor model yet);
 * - `characters.passive_perception_override`;
 * - `character_classes.spell_save_dc_override` / `spell_attack_override`:
 *   per class, as each class has its own spellcasting ability;
 * - `character_skills.bonus_override`, `character_saving_throws.bonus_override`;
 * - `character_spell_slot_overrides` (max per slot level) and
 *   `characters.pact_slots_max_override` / `pact_slot_level_override`.
 * Hit Point maximum is not computed: `hp_max` (v1) stays the stored value,
 * since rolled Hit Points cannot be derived; the rules only suggest the fixed
 * value.
 *
 * Speed is stored in feet (`speed_ft`): the rules of both editions use
 * multiples of 5 ft, integers, while the French 1.5 m steps are not. The UI
 * converts (1 ft = 0.3 m, the French books' convention).
 */
const SQL = `
ALTER TABLE characters ADD COLUMN edition TEXT NOT NULL DEFAULT '2024' CHECK (edition IN ('2024', '2014'));
ALTER TABLE characters ADD COLUMN xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0);
ALTER TABLE characters ADD COLUMN ac_override INTEGER CHECK (ac_override BETWEEN 0 AND 99);
ALTER TABLE characters ADD COLUMN speed_ft INTEGER NOT NULL DEFAULT 30 CHECK (speed_ft BETWEEN 0 AND 999);
-- Added to the DEX modifier (Alert, items…). Not an override: it follows DEX.
ALTER TABLE characters ADD COLUMN initiative_bonus INTEGER NOT NULL DEFAULT 0 CHECK (initiative_bonus BETWEEN -99 AND 99);
ALTER TABLE characters ADD COLUMN passive_perception_override INTEGER CHECK (passive_perception_override BETWEEN 0 AND 99);
ALTER TABLE characters ADD COLUMN inspiration INTEGER NOT NULL DEFAULT 0 CHECK (inspiration IN (0, 1));
ALTER TABLE characters ADD COLUMN death_save_successes INTEGER NOT NULL DEFAULT 0 CHECK (death_save_successes BETWEEN 0 AND 3);
ALTER TABLE characters ADD COLUMN death_save_failures INTEGER NOT NULL DEFAULT 0 CHECK (death_save_failures BETWEEN 0 AND 3);
ALTER TABLE characters ADD COLUMN pact_slots_max_override INTEGER CHECK (pact_slots_max_override BETWEEN 0 AND 9);
ALTER TABLE characters ADD COLUMN pact_slot_level_override INTEGER CHECK (pact_slot_level_override BETWEEN 1 AND 9);
ALTER TABLE characters ADD COLUMN cp INTEGER NOT NULL DEFAULT 0 CHECK (cp >= 0);
ALTER TABLE characters ADD COLUMN sp INTEGER NOT NULL DEFAULT 0 CHECK (sp >= 0);
ALTER TABLE characters ADD COLUMN ep INTEGER NOT NULL DEFAULT 0 CHECK (ep >= 0);
ALTER TABLE characters ADD COLUMN gp INTEGER NOT NULL DEFAULT 0 CHECK (gp >= 0);
ALTER TABLE characters ADD COLUMN pp INTEGER NOT NULL DEFAULT 0 CHECK (pp >= 0);
-- Free text until the structured inventory slice.
ALTER TABLE characters ADD COLUMN equipment TEXT NOT NULL DEFAULT '';
ALTER TABLE characters ADD COLUMN appearance TEXT NOT NULL DEFAULT '';
ALTER TABLE characters ADD COLUMN personality TEXT NOT NULL DEFAULT '';
ALTER TABLE characters ADD COLUMN backstory TEXT NOT NULL DEFAULT '';

-- Hit Point Dice are per class (a d10 and a d6 are spent separately).
ALTER TABLE character_classes ADD COLUMN hit_dice_used INTEGER NOT NULL DEFAULT 0 CHECK (hit_dice_used BETWEEN 0 AND 20);
ALTER TABLE character_classes ADD COLUMN spell_save_dc_override INTEGER CHECK (spell_save_dc_override BETWEEN 0 AND 99);
ALTER TABLE character_classes ADD COLUMN spell_attack_override INTEGER CHECK (spell_attack_override BETWEEN -99 AND 99);

-- A row only for a skill with proficiency, Expertise or an override.
CREATE TABLE character_skills (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  skill TEXT NOT NULL CHECK (skill IN (
    'acrobatics', 'animal-handling', 'arcana', 'athletics', 'deception', 'history',
    'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception',
    'performance', 'persuasion', 'religion', 'sleight-of-hand', 'stealth', 'survival')),
  -- Times the Proficiency Bonus is added: 0 none, 1 proficiency, 2 Expertise.
  proficiency INTEGER NOT NULL DEFAULT 0 CHECK (proficiency IN (0, 1, 2)),
  bonus_override INTEGER CHECK (bonus_override BETWEEN -99 AND 99),
  PRIMARY KEY (character_id, skill)
) WITHOUT ROWID;

-- A row only for a proficient save or an override.
CREATE TABLE character_saving_throws (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  ability TEXT NOT NULL CHECK (ability IN (
    'strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma')),
  proficient INTEGER NOT NULL DEFAULT 0 CHECK (proficient IN (0, 1)),
  bonus_override INTEGER CHECK (bonus_override BETWEEN -99 AND 99),
  PRIMARY KEY (character_id, ability)
) WITHOUT ROWID;

-- Languages, weapon / armor / tool proficiencies: free text (imports give text).
CREATE TABLE character_proficiencies (
  id INTEGER PRIMARY KEY NOT NULL,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('language', 'weapon', 'armor', 'tool')),
  name TEXT NOT NULL CHECK (name <> ''),
  position INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX character_proficiencies_unique_idx
  ON character_proficiencies (character_id, kind, name COLLATE NOCASE);

-- Traits and features. Uses are optional; uses_spent is session state.
CREATE TABLE character_features (
  id INTEGER PRIMARY KEY NOT NULL,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (name <> ''),
  description TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'other' CHECK (source IN ('class', 'species', 'background', 'feat', 'other')),
  max_uses INTEGER CHECK (max_uses BETWEEN 1 AND 99),
  uses_spent INTEGER NOT NULL DEFAULT 0 CHECK (uses_spent >= 0),
  -- NULL: no recovery rule (or no uses). short_rest also recovers on a long rest.
  recovery TEXT CHECK (recovery IN ('short_rest', 'long_rest')),
  position INTEGER NOT NULL DEFAULT 0,
  CHECK (max_uses IS NOT NULL OR (uses_spent = 0 AND recovery IS NULL))
);
CREATE INDEX character_features_character_idx ON character_features (character_id, position);

-- Attacks as written on the sheet. attack_bonus NULL: no attack roll (save, auto hit).
CREATE TABLE character_attacks (
  id INTEGER PRIMARY KEY NOT NULL,
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (name <> ''),
  attack_bonus INTEGER CHECK (attack_bonus BETWEEN -99 AND 99),
  damage TEXT NOT NULL DEFAULT '',
  damage_type TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX character_attacks_character_idx ON character_attacks (character_id, position);

-- Manual slot maximums (2014 sheets, homebrew). Usage stays in character_spell_slots.
CREATE TABLE character_spell_slot_overrides (
  character_id INTEGER NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  slot_level INTEGER NOT NULL CHECK (slot_level BETWEEN 1 AND 9),
  max INTEGER NOT NULL CHECK (max BETWEEN 0 AND 9),
  PRIMARY KEY (character_id, slot_level)
) WITHOUT ROWID;
`;

export const migration003CharacterSheet: Migration = {
  version: 3,
  name: 'character sheet',
  async up(db) {
    await db.execAsync(SQL);
  },
};
