import { ABILITIES } from '../../rules/abilities';
import { isResourceId } from '../../rules/classResources';
import { parseFeatureBonus } from '../../rules/featureBonus';
import { HIT_DICE } from '../../rules/hitPoints';
import { SKILL_IDS } from '../../rules/skills';
import { parseDefenses } from '../../rules/defenses';
import { parseWildShape } from '../../rules/wildShape';
import { CHARACTER_SPELL_STATUSES } from '../characterSpells';
import {
  ALIGNMENTS,
  CHARACTER_EDITIONS,
  COINS,
  FEATURE_RECOVERIES,
  FEATURE_SOURCES,
  PROFICIENCY_KINDS,
  SPELL_RULESETS,
  parseAttackBuild,
} from '../characters';
import { CASTER_PROGRESSIONS, MAX_CLASS_SAVES, parseAbilities, parseResource, parseSlotTable, parseUnarmoredDefense } from '../customClasses';
import {
  CUSTOM_ORIGIN_KINDS,
  ORIGIN_EDITIONS,
  parseCustomFeatures,
  parseSkills,
  parseSubclassSpellcasting,
  parseAbilityBonuses,
  parseSubclassSpells,
} from '../customOrigins';
import { isFeatureKey, parseFeatureKeys, parseMetamagic } from '../featureKeys';
import { LOCALES, SPELL_EDITIONS, SPELL_SCHOOLS } from '../spells';
import type { SqlValue } from '../types';

/**
 * What a backup holds, table by table. These lists are the only source of the column names that reach the
 * SQL, for reading and for writing: a key of the file that is not listed here goes nowhere.
 *
 * The bounds are those of the CHECKs of the schema (a round limit where it has none), not those of the
 * forms, so that whatever the database holds can be restored.
 *
 * A test compares them with `sqlite_schema`: a new table or column fails it until it is listed here or
 * excluded below with a reason.
 */
export type ColumnSpec =
  /** `among`: only these values. */
  | { type: 'int'; min: number; max: number; nullable?: boolean; among?: readonly number[] }
  /** `filled`: as `trim(x) <> ''` in SQL, which trims spaces only. */
  | { type: 'text'; nullable?: boolean; filled?: boolean }
  | { type: 'enum'; values: readonly string[]; nullable?: boolean }
  /** `strftime('%Y-%m-%dT%H:%M:%fZ')`. */
  | { type: 'time'; nullable?: boolean }
  /** An SRD class or `custom-<id>`; `empty`: or ''. */
  | { type: 'class'; nullable?: boolean; empty?: boolean }
  | { type: 'ref'; slot: 'plain' | 'option'; nullable: true }
  /** Any text the check accepts, most often JSON. */
  | { type: 'json'; nullable?: boolean; check: (json: string) => boolean }
  | { type: 'slug' }
  | { type: 'url'; nullable: true };

export type Columns = Readonly<Record<string, ColumnSpec>>;

export interface TableSpec {
  columns: Columns;
  /** Columns the import works out itself (new ids, references), never copied as they are. */
  links: readonly string[];
  /** Order of the rows of one parent, kept by the import. */
  orderBy: string;
  /** Two rows of one parent with the same key break a UNIQUE of the schema. */
  key?: (row: Row) => string;
}

export type Row = Record<string, SqlValue>;

const BIG = 1_000_000_000;
const int = (min: number, max: number): ColumnSpec => ({ type: 'int', min, max });
const intOrNull = (min: number, max: number): ColumnSpec => ({ type: 'int', min, max, nullable: true });
const oneOf = (values: readonly string[]): ColumnSpec => ({ type: 'enum', values });
const oneOfOrNull = (values: readonly string[]): ColumnSpec => ({ type: 'enum', values, nullable: true });
const ref = (slot: 'plain' | 'option'): ColumnSpec => ({ type: 'ref', slot, nullable: true });
const json = (check: (value: string) => boolean): ColumnSpec => ({ type: 'json', check });
const bool = int(0, 1);
const count = int(0, BIG);
const position = int(-BIG, BIG);
const text: ColumnSpec = { type: 'text' };
const textOrNull: ColumnSpec = { type: 'text', nullable: true };
const filled: ColumnSpec = { type: 'text', filled: true };
const time: ColumnSpec = { type: 'time' };
const classId: ColumnSpec = { type: 'class' };
const classIdOrNull: ColumnSpec = { type: 'class', nullable: true };

/** COLLATE NOCASE only folds ASCII. */
const noCase = (value: SqlValue) => String(value).replace(/[A-Z]/g, (c) => c.toLowerCase());
const keyOf = (...columns: string[]) => (row: Row) => JSON.stringify(columns.map((c) => row[c] ?? ''));

export const CHARACTERS: TableSpec = {
  links: ['id'],
  orderBy: 'id',
  columns: {
    name: filled,
    species: text,
    background: text,
    species_ref: ref('plain'),
    species_option_ref: ref('option'),
    background_ref: ref('plain'),
    alignment: oneOfOrNull(ALIGNMENTS),
    edition: oneOf(CHARACTER_EDITIONS),
    spell_ruleset: oneOf(SPELL_RULESETS),
    ...Object.fromEntries(ABILITIES.map((ability) => [ability, int(1, 30)])),
    hp_max: count,
    hp_current: count,
    hp_temp: count,
    xp: count,
    ac_override: intOrNull(0, 99),
    speed_ft: int(0, 999),
    initiative_bonus: int(-99, 99),
    passive_perception_override: intOrNull(0, 99),
    inspiration: bool,
    death_save_successes: int(0, 3),
    death_save_failures: int(0, 3),
    pact_slots_used: count,
    pact_slots_max_override: intOrNull(0, 9),
    pact_slot_level_override: intOrNull(1, 9),
    ...Object.fromEntries(COINS.map((coin) => [coin, count])),
    equipment: text,
    appearance: text,
    personality: text,
    backstory: text,
    notes: text,
    pinned_features: json((v) => parseFeatureKeys(v) !== null),
    metamagic: json((v) => parseMetamagic(v) !== null),
    defenses: json((v) => parseDefenses(v) !== undefined),
    wild_shape: json((v) => parseWildShape(v) !== undefined),
    created_at: time,
    updated_at: time,
  },
};

/** The tables that belong to one character (`character_id`). */
export const CHILDREN = {
  character_classes: {
    links: ['id', 'character_id'],
    orderBy: 'position, id',
    key: keyOf('class'),
    columns: {
      class: classId,
      subclass: textOrNull,
      subclass_ref: ref('plain'),
      level: int(1, 20),
      position,
      hit_dice_used: int(0, 20),
      spell_save_dc_override: intOrNull(0, 99),
      spell_attack_override: intOrNull(-99, 99),
    },
  },
  character_spells: {
    links: ['id', 'character_id', 'spell_id'],
    orderBy: 'id',
    key: keyOf('spell', 'source_class'),
    columns: {
      status: oneOf(CHARACTER_SPELL_STATUSES),
      source_class: classIdOrNull,
      created_at: time,
    },
  },
  character_spell_slots: {
    links: ['character_id'],
    orderBy: 'slot_level',
    key: keyOf('slot_level'),
    columns: { slot_level: int(1, 9), used: count },
  },
  character_spell_slot_overrides: {
    links: ['character_id'],
    orderBy: 'slot_level',
    key: keyOf('slot_level'),
    columns: { slot_level: int(1, 9), max: int(0, 9) },
  },
  character_resources: {
    links: ['character_id'],
    orderBy: 'resource_id',
    key: keyOf('resource_id'),
    // A class resource, or the key of a feature of the user's own options.
    columns: { resource_id: json((v) => isResourceId(v) || isFeatureKey(v)), used: count },
  },
  character_skills: {
    links: ['character_id'],
    orderBy: 'skill',
    key: keyOf('skill'),
    columns: { skill: oneOf(SKILL_IDS), proficiency: int(0, 2), bonus_override: intOrNull(-99, 99) },
  },
  character_saving_throws: {
    links: ['character_id'],
    orderBy: 'ability',
    key: keyOf('ability'),
    columns: { ability: oneOf(ABILITIES), proficient: bool, bonus_override: intOrNull(-99, 99) },
  },
  character_proficiencies: {
    links: ['id', 'character_id'],
    orderBy: 'position, id',
    key: (row) => JSON.stringify([row.kind, noCase(row.name)]),
    columns: { kind: oneOf(PROFICIENCY_KINDS), name: filled, position },
  },
  character_features: {
    links: ['id', 'character_id'],
    orderBy: 'position, id',
    columns: {
      name: filled,
      description: text,
      source: oneOf(FEATURE_SOURCES),
      max_uses: intOrNull(1, 99),
      uses_spent: count,
      recovery: oneOfOrNull(FEATURE_RECOVERIES),
      pinned: bool,
      resource_id: { type: 'json', nullable: true, check: isResourceId },
      resource_cost: intOrNull(1, 99),
      bonus: json((v) => parseFeatureBonus(v) !== undefined),
      position,
    },
  },
  character_attacks: {
    links: ['id', 'character_id'],
    orderBy: 'position, id',
    columns: {
      name: filled,
      attack_bonus: intOrNull(-99, 99),
      damage: text,
      damage_type: text,
      notes: text,
      build: json((v) => parseAttackBuild(v) !== undefined),
      position,
    },
  },
  character_original_texts: {
    links: ['character_id'],
    orderBy: 'field, class_id',
    key: keyOf('field', 'class_id'),
    columns: { field: oneOf(['species', 'background', 'subclass']), class_id: { type: 'class', empty: true }, text: filled },
  },
} as const satisfies Record<string, TableSpec>;

export type ChildTable = keyof typeof CHILDREN;
export const CHILD_TABLES = Object.keys(CHILDREN) as ChildTable[];
/** `CHILDREN`, seen as plain table specs. */
export const childSpec = (table: ChildTable): TableSpec => CHILDREN[table];

export const CUSTOM_CLASSES: TableSpec = {
  links: ['id'],
  orderBy: 'id',
  columns: {
    name_fr: text,
    name_en: text,
    description_fr: text,
    description_en: text,
    hit_die: { type: 'int', min: 6, max: 12, among: HIT_DICE },
    primary_abilities: json((v) => parseAbilities(v) !== null),
    saving_throws: json((v) => (parseAbilities(v)?.length ?? Infinity) <= MAX_CLASS_SAVES),
    skill_count: int(0, SKILL_IDS.length),
    skills: json((v) => parseSkills(v) !== null),
    weapons: text,
    armor: text,
    tools: text,
    progression: oneOf(CASTER_PROGRESSIONS),
    spell_ability: oneOfOrNull(ABILITIES),
    subclass_level: int(1, 20),
    features: json((v) => parseCustomFeatures(v) !== null),
    unarmored_defense: json((v) => parseUnarmoredDefense(v) !== undefined),
    resource: json((v) => parseResource(v) !== undefined),
    spell_slots: json((v) => parseSlotTable(v) !== undefined),
    created_at: time,
    updated_at: time,
  },
};

export const CUSTOM_ORIGINS: TableSpec = {
  links: ['id'],
  orderBy: 'id',
  columns: {
    kind: oneOf(CUSTOM_ORIGIN_KINDS),
    class_id: classIdOrNull,
    parent_ref: ref('plain'),
    edition: oneOfOrNull(ORIGIN_EDITIONS),
    name_fr: text,
    name_en: text,
    description_fr: text,
    description_en: text,
    features: json((v) => parseCustomFeatures(v) !== null),
    skills: json((v) => parseSkills(v) !== null),
    spells: json((v) => parseSubclassSpells(v) !== null),
    spellcasting: json((v) => parseSubclassSpellcasting(v) !== undefined),
    ability_bonuses: json((v) => parseAbilityBonuses(v) !== null),
    created_at: time,
    updated_at: time,
  },
};

/** The user's spells (`custom`, `imported`). SRD spells are never copied: they are named by their slug. */
export const SPELLS: TableSpec = {
  links: ['id', 'base_spell_id'],
  orderBy: 'id',
  columns: {
    slug: { type: 'slug' },
    level: int(0, 9),
    school: oneOf(SPELL_SCHOOLS),
    ritual: bool,
    concentration: bool,
    component_v: bool,
    component_s: bool,
    component_m: bool,
    source: oneOf(['custom', 'imported']),
    edition: oneOf(SPELL_EDITIONS),
    source_url: { type: 'url', nullable: true },
    imported_at: { type: 'time', nullable: true },
    created_at: time,
    updated_at: time,
  },
};

export const SPELL_CLASSES: TableSpec = {
  links: ['spell_id'],
  orderBy: 'class',
  key: keyOf('class'),
  columns: { class: classId },
};

export const SPELL_TRANSLATIONS: TableSpec = {
  links: ['spell_id'],
  orderBy: 'locale',
  key: keyOf('locale'),
  columns: {
    locale: oneOf(LOCALES),
    name: filled,
    casting_time: text,
    spell_range: text,
    material: textOrNull,
    duration: text,
    description: text,
    higher_levels: textOrNull,
  },
};

/** Every table a backup covers. */
export const BACKUP_TABLES: Readonly<Record<string, TableSpec>> = {
  characters: CHARACTERS,
  ...CHILDREN,
  custom_classes: CUSTOM_CLASSES,
  custom_origins: CUSTOM_ORIGINS,
  spells: SPELLS,
  spell_classes: SPELL_CLASSES,
  spell_translations: SPELL_TRANSLATIONS,
};

/** Tables left out on purpose, with the reason. */
export const EXCLUDED_TABLES: Readonly<Record<string, string>> = {
  character_drafts:
    'Unfinished characters. Their JSON names custom options by the ids of this database and follows its own version, so a copy could not be checked nor remapped like the rest. They stay on the phone: no import, not even a full replacement, changes or deletes them.',
  app_meta: 'Facts about this database (versions of the embedded SRD data), not user data: copying them would skip the seed.',
};

/** Columns left out on purpose (`table.column`), with the reason. */
export const EXCLUDED_COLUMNS: Readonly<Record<string, string>> = {
  'characters.portrait_uri':
    'Path of a file of this phone: meaningless elsewhere, and a file could point it anywhere. Nothing sets it yet; a portrait feature must back up the image itself.',
};

export interface BackupCharacter {
  /** Id in the database it comes from: only a name inside the file. */
  id: number;
  row: Row;
  /** Rows of `character_spells` also hold `spell`, the slug of the spell. */
  children: Record<ChildTable, Row[]>;
}

export interface BackupClass {
  /** The `<id>` of the `custom-<id>` classes of the file. */
  id: number;
  row: Row;
}

export interface BackupOrigin {
  /** The `<id>` of the `custom:<id>` refs of the file. */
  id: number;
  row: Row;
}

export interface BackupSpell {
  row: Row;
  /** Slug of `base_spell_id`. */
  base: string | null;
  classes: Row[];
  translations: Row[];
}

export interface BackupData {
  customClasses: BackupClass[];
  customOrigins: BackupOrigin[];
  spells: BackupSpell[];
  characters: BackupCharacter[];
}

/** A slug of a user spell, as opposed to an SRD one (the prefixes are enforced by the schema). */
export const isUserSlug = (slug: string): boolean => slug.startsWith('custom-') || slug.startsWith('imported-');
