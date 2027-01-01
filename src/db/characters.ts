import {
  ABILITIES,
  DEFAULT_ABILITY_SCORES,
  MAX_ABILITY_SCORE,
  MIN_ABILITY_SCORE,
  abilityModifier,
  type Ability,
  type AbilityScores,
} from '../rules/abilities';
import { isAttackBuild, type AttackBuild } from '../rules/attacks';
import { bonusFields, isFeatureBonus, parseFeatureBonus, type FeatureBonus } from '../rules/featureBonus';
import { isResourceId, type ResourceId } from '../rules/classResources';
import { isClassId, type ClassId } from '../rules/classes';
import { fixedHitPointMax } from '../rules/hitPoints';
import { MAX_CHARACTER_LEVEL, proficiencyBonus, xpForLevel } from '../rules/proficiency';
import { parseDefenses, NO_DEFENSES, type Defenses } from '../rules/defenses';
import { parseWildShape, type WildShape } from '../rules/wildShape';
import { SKILL_IDS, isProficiencyRank, isSkillId, type ProficiencyRank, type SkillId } from '../rules/skills';
import { MAX_SPELL_LEVEL, NO_SLOT_OVERRIDES, isSlotLevel, type SlotOverrides } from '../rules/spellcasting';
import { DataError, invalid, notFound } from './errors';
import { parseFeatureKeys, parseMetamagic } from './featureKeys';
import { addMissingOriginal, type OriginalField } from './originalTexts';
import { customRefId, isValidOriginRef, srdOptionParent } from './originRefs';
import type { Locale } from './spells';
import { fromSqlBool, toSqlBool, transaction, type SqlDatabase, type SqlValue } from './types';

export const ALIGNMENTS = [
  'lawful-good',
  'neutral-good',
  'chaotic-good',
  'lawful-neutral',
  'neutral',
  'chaotic-neutral',
  'lawful-evil',
  'neutral-evil',
  'chaotic-evil',
] as const;
export type Alignment = (typeof ALIGNMENTS)[number];

/** Rules edition of a character: 2024 by default, 2014 for imported sheets (kept as is, never converted). */
export const CHARACTER_EDITIONS = ['2024', '2014'] as const;
export type CharacterEdition = (typeof CHARACTER_EDITIONS)[number];

/**
 * Which spells a character may pick: 2024 ones, 2014 ones, or both
 * ('homebrew'). Custom spells are always allowed. Distinct from `edition`.
 */
export const SPELL_RULESETS = ['2024', '2014', 'homebrew'] as const;
export type SpellRuleset = (typeof SPELL_RULESETS)[number];

export const FEATURE_SOURCES = ['class', 'species', 'background', 'feat', 'other'] as const;
export type FeatureSource = (typeof FEATURE_SOURCES)[number];

/** `short_rest` features also come back on a long rest. */
export const FEATURE_RECOVERIES = ['short_rest', 'long_rest'] as const;
export type FeatureRecovery = (typeof FEATURE_RECOVERIES)[number];

export const PROFICIENCY_KINDS = ['language', 'weapon', 'armor', 'tool'] as const;
export type ProficiencyKind = (typeof PROFICIENCY_KINDS)[number];

/** Copper, silver, electrum, gold, platinum (SRD 5.2.1 "Coin Values"). */
export const COINS = ['cp', 'sp', 'ep', 'gp', 'pp'] as const;
export type Coin = (typeof COINS)[number];
export type Coins = Record<Coin, number>;

export interface CharacterClass {
  id: number;
  classId: ClassId;
  /** Free text: the display fallback, and the only value of an imported sheet. */
  subclass: string | null;
  /** `srd:<edition>:<id>` or `custom:<id>` (see `originRefs.ts`); null = only the text. */
  subclassRef: string | null;
  level: number;
  hitDiceUsed: number;
  /** Imported totals; null = computed from the class's spellcasting ability. */
  spellSaveDcOverride: number | null;
  spellAttackOverride: number | null;
}

export interface CharacterClassInput {
  classId: ClassId;
  subclass?: string | null;
  subclassRef?: string | null;
  level: number;
  /** Default: kept from the existing row of the same class (clamped to the level), else 0. */
  hitDiceUsed?: number;
  spellSaveDcOverride?: number | null;
  spellAttackOverride?: number | null;
}

export interface SkillState {
  rank: ProficiencyRank;
  override: number | null;
}

export interface SaveState {
  proficient: boolean;
  override: number | null;
}

export type SkillStates = Record<SkillId, SkillState>;
export type SaveStates = Record<Ability, SaveState>;
export type ProficiencyLists = Record<ProficiencyKind, string[]>;

export interface FeatureCost {
  resource: ResourceId;
  amount: number;
}

export interface CharacterFeature {
  id: number;
  name: string;
  description: string;
  source: FeatureSource;
  maxUses: number | null;
  usesSpent: number;
  recovery: FeatureRecovery | null;
  /** Shown on the play screen. */
  pinned: boolean;
  /** The points of a class resource it spends (Metamagic), null for none. */
  cost: FeatureCost | null;
  /** What it adds to the attacks, null for nothing. */
  bonus: FeatureBonus | null;
}

/** With `id`, updates that feature (its spent uses are kept); without, adds one. `pinned`, `cost` and `bonus`: unchanged when left out. */
export interface CharacterFeatureInput {
  id?: number;
  name: string;
  description?: string;
  source?: FeatureSource;
  maxUses?: number | null;
  recovery?: FeatureRecovery | null;
  pinned?: boolean;
  cost?: FeatureCost | null;
  bonus?: FeatureBonus | null;
}

export interface CharacterAttack {
  id: number;
  name: string;
  /** null: no attack roll (saving throw, automatic hit). */
  attackBonus: number | null;
  damage: string;
  damageType: string;
  notes: string;
  /** Set: the numbers are worked out from the sheet, and the typed ones above are empty. */
  build: AttackBuild | null;
}

export interface CharacterAttackInput {
  id?: number;
  name: string;
  attackBonus?: number | null;
  damage?: string;
  damageType?: string;
  notes?: string;
  build?: AttackBuild | null;
}

/** A stored `character_attacks.build`: null for an attack typed by hand, undefined when the text is neither. */
export function parseAttackBuild(json: string): AttackBuild | null | undefined {
  try {
    const value: unknown = JSON.parse(json);
    return value === null || isAttackBuild(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * What the sheet said before any choice in the catalog: typed or imported text, never a catalog label.
 * Set when the character is created, or later for a field that has none, then never changed. A subclass
 * text belongs to its class, whether or not the character still has that class.
 */
export interface OriginalTexts {
  species: string | null;
  background: string | null;
  subclasses: Partial<Record<ClassId, string>>;
}

/** What the character list needs. */
export interface CharacterSummary {
  id: number;
  name: string;
  /** Free text: the display fallback when no ref is set or the ref cannot be resolved. */
  species: string;
  background: string;
  /** Origin refs (see `originRefs.ts`); null = only the text. */
  speciesRef: string | null;
  speciesOptionRef: string | null;
  backgroundRef: string | null;
  edition: CharacterEdition;
  hpMax: number;
  hpCurrent: number;
  hpTemp: number;
  portraitUri: string | null;
  /** Ordered: the first one is the starting class. */
  classes: CharacterClass[];
  /** Total character level (sum of class levels). */
  level: number;
  createdAt: string;
  updatedAt: string;
}

export interface Character extends CharacterSummary {
  originals: OriginalTexts;
  spellRuleset: SpellRuleset;
  alignment: Alignment | null;
  abilities: AbilityScores;
  xp: number;
  /** Total read from a sheet; null = 10 + DEX (rules). */
  armorClassOverride: number | null;
  speedFt: number;
  /** Added to the DEX modifier. */
  initiativeBonus: number;
  passivePerceptionOverride: number | null;
  inspiration: boolean;
  deathSaves: { successes: number; failures: number };
  coins: Coins;
  equipment: string;
  appearance: string;
  personality: string;
  backstory: string;
  notes: string;
  skills: SkillStates;
  savingThrows: SaveStates;
  proficiencies: ProficiencyLists;
  features: CharacterFeature[];
  attacks: CharacterAttack[];
  slotOverrides: SlotOverrides;
  /** Keys of the features of the rules shown on the play screen (`featureKeys.ts`). */
  pinnedFeatures: string[];
  /** Metamagic options it knows, by SRD id. */
  metamagic: string[];
  /** What it wears and the effects on its Armor Class. */
  defenses: Defenses;
  /** The animal a druid is now, null in its normal form. Changed by `db/play.ts` only. */
  wildShape: WildShape | null;
}

/** Scalar fields of a sheet, all optional in a patch. */
export interface CharacterFields {
  name: string;
  species: string;
  background: string;
  speciesRef: string | null;
  speciesOptionRef: string | null;
  backgroundRef: string | null;
  alignment: Alignment | null;
  edition: CharacterEdition;
  spellRuleset: SpellRuleset;
  hpMax: number;
  hpCurrent: number;
  hpTemp: number;
  xp: number;
  armorClassOverride: number | null;
  speedFt: number;
  initiativeBonus: number;
  passivePerceptionOverride: number | null;
  inspiration: boolean;
  deathSaveSuccesses: number;
  deathSaveFailures: number;
  equipment: string;
  appearance: string;
  personality: string;
  backstory: string;
  notes: string;
  portraitUri: string | null;
}

/** Collections; when given, each one replaces what is stored. */
export interface CharacterCollections {
  abilities: Partial<AbilityScores>;
  coins: Partial<Coins>;
  classes: CharacterClassInput[];
  /** Missing skills are "no proficiency, no override". */
  skills: Partial<Record<SkillId, Partial<SkillState>>>;
  savingThrows: Partial<Record<Ability, Partial<SaveState>>>;
  proficiencies: Partial<ProficiencyLists>;
  features: CharacterFeatureInput[];
  attacks: CharacterAttackInput[];
  slotOverrides: SlotOverrides;
  /** Metamagic options it knows, by SRD id. */
  metamagic: readonly string[];
  defenses: Defenses;
}

export type CharacterPatch = Partial<CharacterFields> & Partial<CharacterCollections>;

/**
 * `hpCurrent` defaults to `hpMax`. Without `originals`, the texts given without a ref are the originals;
 * the form always gives them, since its texts may be labels of the catalog.
 */
export type NewCharacterInput = { name: string; originals?: OriginalTexts } & CharacterPatch;

export interface DuplicateOptions {
  /** Default: "Name (copy)" / "Name (copie)" in `locale`. */
  name?: string;
  /** New level per class (classes not listed keep theirs). */
  levelChanges?: Partial<Record<ClassId, number>>;
  locale: Locale;
}

// ---------------------------------------------------------------------------
// Rows

interface CharacterRow {
  id: number;
  name: string;
  species: string;
  background: string;
  species_ref: string | null;
  species_option_ref: string | null;
  background_ref: string | null;
  alignment: Alignment | null;
  edition: CharacterEdition;
  spell_ruleset: SpellRuleset;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  hp_max: number;
  hp_current: number;
  hp_temp: number;
  xp: number;
  ac_override: number | null;
  speed_ft: number;
  initiative_bonus: number;
  passive_perception_override: number | null;
  inspiration: number;
  death_save_successes: number;
  death_save_failures: number;
  pact_slots_max_override: number | null;
  pact_slot_level_override: number | null;
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
  equipment: string;
  appearance: string;
  personality: string;
  backstory: string;
  notes: string;
  portrait_uri: string | null;
  /** Missing before schema 9 (tests of the older migrations). */
  pinned_features?: string;
  /** Missing before schema 12. */
  metamagic?: string;
  /** Missing before schema 16. */
  wild_shape?: string;
  /** Missing before schema 18. */
  defenses?: string;
  created_at: string;
  updated_at: string;
}

interface ClassRow {
  id: number;
  character_id: number;
  class: string;
  subclass: string | null;
  subclass_ref: string | null;
  level: number;
  hit_dice_used: number;
  spell_save_dc_override: number | null;
  spell_attack_override: number | null;
}

const SUMMARY_COLUMNS = `id, name, species, background, species_ref, species_option_ref, background_ref, edition,
  hp_max, hp_current, hp_temp, portrait_uri, created_at, updated_at`;

export const NOW_SQL = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

// ---------------------------------------------------------------------------
// Scalar fields: column and validation in one table

type FieldSpec =
  | { column: string; type: 'text' }
  | { column: string; type: 'nullableText' }
  | { column: string; type: 'name' }
  | { column: string; type: 'bool' }
  | { column: string; type: 'int'; min: number; max: number }
  | { column: string; type: 'nullableInt'; min: number; max: number }
  | { column: string; type: 'enum'; values: readonly string[]; nullable: boolean }
  | { column: string; type: 'ref'; slot: 'plain' | 'option' };

const INT_MAX = 1_000_000_000;

const FIELDS: Record<keyof CharacterFields, FieldSpec> = {
  name: { column: 'name', type: 'name' },
  species: { column: 'species', type: 'text' },
  background: { column: 'background', type: 'text' },
  speciesRef: { column: 'species_ref', type: 'ref', slot: 'plain' },
  speciesOptionRef: { column: 'species_option_ref', type: 'ref', slot: 'option' },
  backgroundRef: { column: 'background_ref', type: 'ref', slot: 'plain' },
  alignment: { column: 'alignment', type: 'enum', values: ALIGNMENTS, nullable: true },
  edition: { column: 'edition', type: 'enum', values: CHARACTER_EDITIONS, nullable: false },
  spellRuleset: { column: 'spell_ruleset', type: 'enum', values: SPELL_RULESETS, nullable: false },
  hpMax: { column: 'hp_max', type: 'int', min: 0, max: 9_999 },
  hpCurrent: { column: 'hp_current', type: 'int', min: 0, max: 9_999 },
  hpTemp: { column: 'hp_temp', type: 'int', min: 0, max: 9_999 },
  xp: { column: 'xp', type: 'int', min: 0, max: INT_MAX },
  armorClassOverride: { column: 'ac_override', type: 'nullableInt', min: 0, max: 99 },
  speedFt: { column: 'speed_ft', type: 'int', min: 0, max: 999 },
  initiativeBonus: { column: 'initiative_bonus', type: 'int', min: -99, max: 99 },
  passivePerceptionOverride: { column: 'passive_perception_override', type: 'nullableInt', min: 0, max: 99 },
  inspiration: { column: 'inspiration', type: 'bool' },
  deathSaveSuccesses: { column: 'death_save_successes', type: 'int', min: 0, max: 3 },
  deathSaveFailures: { column: 'death_save_failures', type: 'int', min: 0, max: 3 },
  equipment: { column: 'equipment', type: 'text' },
  appearance: { column: 'appearance', type: 'text' },
  personality: { column: 'personality', type: 'text' },
  backstory: { column: 'backstory', type: 'text' },
  notes: { column: 'notes', type: 'text' },
  portraitUri: { column: 'portrait_uri', type: 'nullableText' },
};

const FIELD_KEYS = Object.keys(FIELDS) as (keyof CharacterFields)[];

function assertInt(value: unknown, field: string, min: number, max: number): void {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw invalid(`${field} must be an integer between ${min} and ${max}`);
  }
}

function fieldValue(key: keyof CharacterFields, value: unknown): SqlValue {
  const spec = FIELDS[key];
  switch (spec.type) {
    case 'name':
      if (typeof value !== 'string' || value.trim() === '') throw invalid('Name is required');
      return value.trim();
    case 'text':
      if (typeof value !== 'string') throw invalid(`${key} must be a string`);
      return value;
    case 'nullableText':
      if (value !== null && typeof value !== 'string') throw invalid(`${key} must be a string or null`);
      return value as string | null;
    case 'bool':
      if (typeof value !== 'boolean') throw invalid(`${key} must be a boolean`);
      return toSqlBool(value);
    case 'int':
      assertInt(value, key, spec.min, spec.max);
      return value as number;
    case 'nullableInt':
      if (value === null) return null;
      assertInt(value, key, spec.min, spec.max);
      return value as number;
    case 'enum':
      if (value === null && spec.nullable) return null;
      if (typeof value !== 'string' || !spec.values.includes(value)) throw invalid(`Invalid ${key}: ${String(value)}`);
      return value;
    case 'ref':
      if (value === null) return null;
      if (typeof value !== 'string' || !isValidOriginRef(value, spec.slot)) throw invalid(`Invalid ${key}: ${String(value)}`);
      return value;
  }
}

function assertAbilities(abilities: Partial<AbilityScores>): void {
  for (const [ability, score] of Object.entries(abilities)) {
    if (!(ABILITIES as readonly string[]).includes(ability)) throw invalid(`Unknown ability: ${ability}`);
    assertInt(score, ability, MIN_ABILITY_SCORE, MAX_ABILITY_SCORE);
  }
}

function assertCoins(coins: Partial<Coins>): void {
  for (const [coin, amount] of Object.entries(coins)) {
    if (!(COINS as readonly string[]).includes(coin)) throw invalid(`Unknown coin: ${coin}`);
    assertInt(amount, coin, 0, INT_MAX);
  }
}

export function assertClassInputs(classes: readonly CharacterClassInput[]): void {
  const seen = new Set<string>();
  let total = 0;
  for (const c of classes) {
    if (!isClassId(c.classId)) throw invalid(`Invalid class: ${c.classId}`);
    if (seen.has(c.classId)) throw invalid(`Class listed twice: ${c.classId}`);
    seen.add(c.classId);
    if (!Number.isInteger(c.level) || c.level < 1 || c.level > MAX_CHARACTER_LEVEL) {
      throw invalid(`Invalid level ${c.level} for ${c.classId}`);
    }
    if (c.hitDiceUsed !== undefined) assertInt(c.hitDiceUsed, 'hitDiceUsed', 0, c.level);
    if (c.spellSaveDcOverride != null) assertInt(c.spellSaveDcOverride, 'spellSaveDcOverride', 0, 99);
    if (c.spellAttackOverride != null) assertInt(c.spellAttackOverride, 'spellAttackOverride', -99, 99);
    if (c.subclassRef != null && (typeof c.subclassRef !== 'string' || !isValidOriginRef(c.subclassRef, 'plain'))) {
      throw invalid(`Invalid subclassRef for ${c.classId}: ${String(c.subclassRef)}`);
    }
    total += c.level;
  }
  if (total > MAX_CHARACTER_LEVEL) throw invalid(`Total level ${total} exceeds ${MAX_CHARACTER_LEVEL}`);
}

function assertSkills(skills: CharacterCollections['skills']): void {
  for (const [skill, state] of Object.entries(skills)) {
    if (!isSkillId(skill)) throw invalid(`Unknown skill: ${skill}`);
    if (state?.rank !== undefined && !isProficiencyRank(state.rank)) throw invalid(`Invalid rank for ${skill}`);
    if (state?.override != null) assertInt(state.override, `${skill} override`, -99, 99);
  }
}

function assertSaves(saves: CharacterCollections['savingThrows']): void {
  for (const [ability, state] of Object.entries(saves)) {
    if (!(ABILITIES as readonly string[]).includes(ability)) throw invalid(`Unknown ability: ${ability}`);
    if (state?.proficient !== undefined && typeof state.proficient !== 'boolean') {
      throw invalid(`Invalid save proficiency for ${ability}`);
    }
    if (state?.override != null) assertInt(state.override, `${ability} save override`, -99, 99);
  }
}

function assertFeatures(features: readonly CharacterFeatureInput[]): void {
  for (const f of features) {
    if (typeof f.name !== 'string' || f.name.trim() === '') throw invalid('Feature name is required');
    if (f.source !== undefined && !(FEATURE_SOURCES as readonly string[]).includes(f.source)) {
      throw invalid(`Invalid feature source: ${f.source}`);
    }
    if (f.maxUses != null) assertInt(f.maxUses, 'maxUses', 1, 99);
    if (f.recovery != null) {
      if (!(FEATURE_RECOVERIES as readonly string[]).includes(f.recovery)) throw invalid(`Invalid recovery: ${f.recovery}`);
      if (f.maxUses == null) throw invalid('A recovery needs a number of uses');
    }
    if (f.cost != null) {
      if (!isResourceId(f.cost.resource)) throw invalid(`Invalid resource: ${f.cost.resource}`);
      assertInt(f.cost.amount, 'cost', 1, 99);
    }
    if (f.bonus != null && !isFeatureBonus(f.bonus)) throw invalid('Invalid bonus');
  }
}

function assertAttacks(attacks: readonly CharacterAttackInput[]): void {
  for (const a of attacks) {
    if (typeof a.name !== 'string' || a.name.trim() === '') throw invalid('Attack name is required');
    if (a.attackBonus != null) assertInt(a.attackBonus, 'attackBonus', -99, 99);
    if (a.build != null && !isAttackBuild(a.build)) throw invalid('Invalid attack build');
  }
}

function assertSlotOverrides(overrides: SlotOverrides): void {
  if (overrides.slots.length !== MAX_SPELL_LEVEL) throw invalid('Slot overrides need 9 levels');
  overrides.slots.forEach((max, i) => {
    if (max !== null) assertInt(max, `slot level ${i + 1}`, 0, 9);
  });
  if (overrides.pact) {
    assertInt(overrides.pact.max, 'pact slots', 0, 9);
    if (!isSlotLevel(overrides.pact.slotLevel)) throw invalid(`Invalid pact slot level: ${overrides.pact.slotLevel}`);
  }
}

function assertPatch(patch: CharacterPatch): void {
  for (const key of FIELD_KEYS) {
    if (patch[key] !== undefined) fieldValue(key, patch[key]);
  }
  if (patch.abilities) assertAbilities(patch.abilities);
  if (patch.coins) assertCoins(patch.coins);
  if (patch.classes) assertClassInputs(patch.classes);
  if (patch.skills) assertSkills(patch.skills);
  if (patch.savingThrows) assertSaves(patch.savingThrows);
  if (patch.features) assertFeatures(patch.features);
  if (patch.attacks) assertAttacks(patch.attacks);
  if (patch.slotOverrides) assertSlotOverrides(patch.slotOverrides);
  if (patch.metamagic && !parseMetamagic(JSON.stringify(patch.metamagic))) throw invalid('Invalid Metamagic options');
  if (patch.defenses && !parseDefenses(JSON.stringify(patch.defenses))) throw invalid('Invalid defenses');
}

// ---------------------------------------------------------------------------
// Mapping

function mapClass(row: ClassRow): CharacterClass {
  if (!isClassId(row.class)) {
    throw new DataError('invalid_input', `Unknown class in database: ${row.class}`);
  }
  return {
    id: row.id,
    classId: row.class,
    subclass: row.subclass,
    subclassRef: row.subclass_ref,
    level: row.level,
    hitDiceUsed: row.hit_dice_used,
    spellSaveDcOverride: row.spell_save_dc_override,
    spellAttackOverride: row.spell_attack_override,
  };
}

type SummaryRow = Pick<
  CharacterRow,
  | 'id'
  | 'name'
  | 'species'
  | 'background'
  | 'species_ref'
  | 'species_option_ref'
  | 'background_ref'
  | 'edition'
  | 'hp_max'
  | 'hp_current'
  | 'hp_temp'
  | 'portrait_uri'
  | 'created_at'
  | 'updated_at'
>;

function mapSummary(row: SummaryRow, classes: CharacterClass[]): CharacterSummary {
  return {
    id: row.id,
    name: row.name,
    species: row.species,
    background: row.background,
    speciesRef: row.species_ref,
    speciesOptionRef: row.species_option_ref,
    backgroundRef: row.background_ref,
    edition: row.edition,
    hpMax: row.hp_max,
    hpCurrent: row.hp_current,
    hpTemp: row.hp_temp,
    portraitUri: row.portrait_uri,
    classes,
    level: classes.reduce((sum, c) => sum + c.level, 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function emptySkills(): SkillStates {
  return Object.fromEntries(SKILL_IDS.map((s) => [s, { rank: 0, override: null }])) as SkillStates;
}

export function emptySaves(): SaveStates {
  return Object.fromEntries(ABILITIES.map((a) => [a, { proficient: false, override: null }])) as SaveStates;
}

export function emptyProficiencies(): ProficiencyLists {
  return { language: [], weapon: [], armor: [], tool: [] };
}

// ---------------------------------------------------------------------------
// Internal helpers (no transaction)

async function writeClasses(
  db: SqlDatabase,
  characterId: number,
  classes: readonly CharacterClassInput[],
): Promise<void> {
  const existing = await db.getAllAsync<ClassRow>(
    'SELECT id, class, level, hit_dice_used FROM character_classes WHERE character_id = ?',
    [characterId],
  );
  const byClass = new Map(existing.map((row) => [row.class, row]));
  const kept = new Set(classes.map((c) => c.classId as string));
  for (const row of existing) {
    if (!kept.has(row.class)) await db.runAsync('DELETE FROM character_classes WHERE id = ?', [row.id]);
  }
  for (const [position, c] of classes.entries()) {
    const previous = byClass.get(c.classId);
    const hitDiceUsed = c.hitDiceUsed ?? Math.min(previous?.hit_dice_used ?? 0, c.level);
    const values: SqlValue[] = [
      c.subclass?.trim() || null,
      c.subclassRef ?? null,
      c.level,
      position,
      hitDiceUsed,
      c.spellSaveDcOverride ?? null,
      c.spellAttackOverride ?? null,
    ];
    if (previous) {
      await db.runAsync(
        `UPDATE character_classes SET subclass = ?, subclass_ref = ?, level = ?, position = ?, hit_dice_used = ?,
           spell_save_dc_override = ?, spell_attack_override = ? WHERE id = ?`,
        [...values, previous.id],
      );
    } else {
      await db.runAsync(
        `INSERT INTO character_classes (subclass, subclass_ref, level, position, hit_dice_used,
           spell_save_dc_override, spell_attack_override, character_id, class)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...values, characterId, c.classId],
      );
    }
  }
}

async function writeSkills(db: SqlDatabase, characterId: number, skills: CharacterCollections['skills']) {
  await db.runAsync('DELETE FROM character_skills WHERE character_id = ?', [characterId]);
  for (const skill of SKILL_IDS) {
    const rank = skills[skill]?.rank ?? 0;
    const override = skills[skill]?.override ?? null;
    if (rank === 0 && override === null) continue;
    await db.runAsync(
      'INSERT INTO character_skills (character_id, skill, proficiency, bonus_override) VALUES (?, ?, ?, ?)',
      [characterId, skill, rank, override],
    );
  }
}

async function writeSaves(db: SqlDatabase, characterId: number, saves: CharacterCollections['savingThrows']) {
  await db.runAsync('DELETE FROM character_saving_throws WHERE character_id = ?', [characterId]);
  for (const ability of ABILITIES) {
    const proficient = saves[ability]?.proficient ?? false;
    const override = saves[ability]?.override ?? null;
    if (!proficient && override === null) continue;
    await db.runAsync(
      'INSERT INTO character_saving_throws (character_id, ability, proficient, bonus_override) VALUES (?, ?, ?, ?)',
      [characterId, ability, toSqlBool(proficient), override],
    );
  }
}

async function writeProficiencies(
  db: SqlDatabase,
  characterId: number,
  lists: CharacterCollections['proficiencies'],
) {
  for (const kind of PROFICIENCY_KINDS) {
    const names = lists[kind];
    if (names === undefined) continue;
    await db.runAsync('DELETE FROM character_proficiencies WHERE character_id = ? AND kind = ?', [characterId, kind]);
    const seen = new Set<string>();
    let position = 0;
    for (const raw of names) {
      const name = raw.trim();
      const key = name.toLocaleLowerCase();
      if (name === '' || seen.has(key)) continue;
      seen.add(key);
      await db.runAsync(
        'INSERT INTO character_proficiencies (character_id, kind, name, position) VALUES (?, ?, ?, ?)',
        [characterId, kind, name, position],
      );
      position += 1;
    }
  }
}

/** Keeps rows whose id is listed (updated in place), deletes the others, inserts the new ones. */
async function syncRows<T extends { id?: number }>(
  db: SqlDatabase,
  table: 'character_features' | 'character_attacks',
  characterId: number,
  items: readonly T[],
  update: (item: T, position: number, id: number) => Promise<void>,
  insert: (item: T, position: number) => Promise<void>,
): Promise<void> {
  const rows = await db.getAllAsync<{ id: number }>(`SELECT id FROM ${table} WHERE character_id = ?`, [characterId]);
  const existing = new Set(rows.map((r) => r.id));
  const kept = new Set(items.flatMap((item) => (item.id !== undefined && existing.has(item.id) ? [item.id] : [])));
  for (const id of existing) {
    if (!kept.has(id)) await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, [id]);
  }
  for (const [position, item] of items.entries()) {
    if (item.id !== undefined && kept.has(item.id)) await update(item, position, item.id);
    else await insert(item, position);
  }
}

async function writeFeatureExtras(db: SqlDatabase, id: number, { pinned, cost, bonus }: CharacterFeatureInput) {
  if (bonus !== undefined) await db.runAsync('UPDATE character_features SET bonus = ? WHERE id = ?', [JSON.stringify(bonus && bonusFields(bonus)), id]);
  if (pinned !== undefined) await db.runAsync('UPDATE character_features SET pinned = ? WHERE id = ?', [toSqlBool(pinned), id]);
  if (cost !== undefined) {
    await db.runAsync('UPDATE character_features SET resource_id = ?, resource_cost = ? WHERE id = ?', [
      cost?.resource ?? null,
      cost?.amount ?? null,
      id,
    ]);
  }
}

async function writeFeatures(db: SqlDatabase, characterId: number, features: readonly CharacterFeatureInput[]) {
  await syncRows(
    db,
    'character_features',
    characterId,
    features,
    async (f, position, id) => {
      const maxUses = f.maxUses ?? null;
      await db.runAsync(
        `UPDATE character_features SET name = ?, description = ?, source = ?, max_uses = ?,
           uses_spent = CASE WHEN ? IS NULL THEN 0 ELSE MIN(uses_spent, ?) END, recovery = ?, position = ?
         WHERE id = ?`,
        [
          f.name.trim(),
          f.description ?? '',
          f.source ?? 'other',
          maxUses,
          maxUses,
          maxUses,
          maxUses === null ? null : (f.recovery ?? null),
          position,
          id,
        ],
      );
      await writeFeatureExtras(db, id, f);
    },
    async (f, position) => {
      const maxUses = f.maxUses ?? null;
      const run = await db.runAsync(
        `INSERT INTO character_features (character_id, name, description, source, max_uses, recovery, position)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          characterId,
          f.name.trim(),
          f.description ?? '',
          f.source ?? 'other',
          maxUses,
          maxUses === null ? null : (f.recovery ?? null),
          position,
        ],
      );
      await writeFeatureExtras(db, run.lastInsertRowId, f);
    },
  );
}

async function writeAttacks(db: SqlDatabase, characterId: number, attacks: readonly CharacterAttackInput[]) {
  const values = (a: CharacterAttackInput, position: number): SqlValue[] => [
    a.name.trim(),
    a.attackBonus ?? null,
    a.damage?.trim() ?? '',
    a.damageType?.trim() ?? '',
    a.notes ?? '',
    position,
  ];
  await syncRows(
    db,
    'character_attacks',
    characterId,
    attacks,
    async (a, position, id) => {
      await db.runAsync(
        `UPDATE character_attacks SET name = ?, attack_bonus = ?, damage = ?, damage_type = ?, notes = ?, position = ?, build = ?
         WHERE id = ?`,
        [...values(a, position), JSON.stringify(a.build ?? null), id],
      );
    },
    async (a, position) => {
      const run = await db.runAsync(
        `INSERT INTO character_attacks (name, attack_bonus, damage, damage_type, notes, position, character_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [...values(a, position), characterId],
      );
      if (a.build) await db.runAsync('UPDATE character_attacks SET build = ? WHERE id = ?', [JSON.stringify(a.build), run.lastInsertRowId]);
    },
  );
}

async function writeSlotOverrides(db: SqlDatabase, characterId: number, overrides: SlotOverrides) {
  await db.runAsync('DELETE FROM character_spell_slot_overrides WHERE character_id = ?', [characterId]);
  for (const [index, max] of overrides.slots.entries()) {
    if (max === null) continue;
    await db.runAsync(
      'INSERT INTO character_spell_slot_overrides (character_id, slot_level, max) VALUES (?, ?, ?)',
      [characterId, index + 1, max],
    );
  }
  await db.runAsync(
    'UPDATE characters SET pact_slots_max_override = ?, pact_slot_level_override = ? WHERE id = ?',
    [overrides.pact?.max ?? null, overrides.pact?.slotLevel ?? null, characterId],
  );
}

/** Writes scalar fields, abilities and coins with one UPDATE. */
async function writeScalars(db: SqlDatabase, characterId: number, patch: CharacterPatch): Promise<void> {
  const sets: string[] = [];
  const params: SqlValue[] = [];
  for (const key of FIELD_KEYS) {
    if (patch[key] === undefined) continue;
    sets.push(`${FIELDS[key].column} = ?`);
    params.push(fieldValue(key, patch[key]));
  }
  for (const ability of ABILITIES) {
    const score = patch.abilities?.[ability];
    if (score === undefined) continue;
    sets.push(`${ability} = ?`);
    params.push(score);
  }
  for (const coin of COINS) {
    const amount = patch.coins?.[coin];
    if (amount === undefined) continue;
    sets.push(`${coin} = ?`);
    params.push(amount);
  }
  if (patch.metamagic) {
    sets.push('metamagic = ?');
    params.push(JSON.stringify(patch.metamagic));
  }
  if (patch.defenses) {
    sets.push('defenses = ?');
    params.push(JSON.stringify(patch.defenses));
  }
  sets.push(`updated_at = ${NOW_SQL}`);
  await db.runAsync(`UPDATE characters SET ${sets.join(', ')} WHERE id = ?`, [...params, characterId]);
}

/**
 * Checks the custom half of the origin refs a write will leave (the patch, else the stored values), before
 * the triggers of migration 006 do, for a clear error: the custom row exists and has the right kind, a
 * custom subclass belongs to its class, an option belongs to the species. No transaction.
 */
async function assertOriginRefs(db: SqlDatabase, characterId: number | null, patch: CharacterPatch): Promise<void> {
  const stored =
    characterId === null
      ? null
      : await db.getFirstAsync<Pick<CharacterRow, 'species_ref' | 'species_option_ref' | 'background_ref'>>(
          'SELECT species_ref, species_option_ref, background_ref FROM characters WHERE id = ?',
          [characterId],
        );
  const pick = (key: 'speciesRef' | 'speciesOptionRef' | 'backgroundRef', fallback: string | null) =>
    patch[key] !== undefined ? (patch[key] ?? null) : fallback;
  const speciesRef = pick('speciesRef', stored?.species_ref ?? null);
  const optionRef = pick('speciesOptionRef', stored?.species_option_ref ?? null);
  const backgroundRef = pick('backgroundRef', stored?.background_ref ?? null);

  const custom = async (ref: string | null, kind: string) => {
    const id = customRefId(ref);
    if (id === null) return null;
    const row = await db.getFirstAsync<{ kind: string; class_id: string | null; parent_ref: string | null }>(
      'SELECT kind, class_id, parent_ref FROM custom_origins WHERE id = ?',
      [id],
    );
    if (!row || row.kind !== kind) throw invalid(`No custom ${kind} ${id}`);
    return row;
  };
  await custom(speciesRef, 'species');
  await custom(backgroundRef, 'background');
  if (optionRef !== null) {
    if (speciesRef === null) throw invalid('A species option needs a species');
    const option = await custom(optionRef, 'species_option');
    const parent = option ? option.parent_ref : srdOptionParent(optionRef);
    if (parent !== speciesRef) throw invalid(`Species option ${optionRef} does not belong to ${speciesRef}`);
  }
  for (const c of patch.classes ?? []) {
    const row = await custom(c.subclassRef ?? null, 'subclass');
    if (row && row.class_id !== c.classId) throw invalid(`Custom subclass ${c.subclassRef} is not a ${c.classId} subclass`);
  }
}

async function writeCollections(db: SqlDatabase, characterId: number, patch: CharacterPatch): Promise<void> {
  if (patch.classes) await writeClasses(db, characterId, patch.classes);
  if (patch.skills) await writeSkills(db, characterId, patch.skills);
  if (patch.savingThrows) await writeSaves(db, characterId, patch.savingThrows);
  if (patch.proficiencies) await writeProficiencies(db, characterId, patch.proficiencies);
  if (patch.features) await writeFeatures(db, characterId, patch.features);
  if (patch.attacks) await writeAttacks(db, characterId, patch.attacks);
  if (patch.slotOverrides) await writeSlotOverrides(db, characterId, patch.slotOverrides);
}

/** The originals of a new character that does not give them: its texts that come without a ref. */
function defaultOriginals(input: NewCharacterInput): OriginalTexts {
  const subclasses: OriginalTexts['subclasses'] = {};
  for (const c of input.classes ?? []) if (!c.subclassRef && c.subclass) subclasses[c.classId] = c.subclass;
  return {
    species: input.speciesRef ? null : (input.species ?? null),
    background: input.backgroundRef ? null : (input.background ?? null),
    subclasses,
  };
}

/** Stores the originals the character does not have yet; the stored ones are never replaced. No transaction. */
async function addOriginals(db: SqlDatabase, characterId: number, originals: OriginalTexts): Promise<void> {
  await addMissingOriginal(db, characterId, 'species', '', originals.species);
  await addMissingOriginal(db, characterId, 'background', '', originals.background);
  for (const [classId, text] of Object.entries(originals.subclasses)) {
    await addMissingOriginal(db, characterId, 'subclass', classId, text);
  }
}

async function loadOriginals(db: SqlDatabase, characterId: number): Promise<OriginalTexts> {
  const originals: OriginalTexts = { species: null, background: null, subclasses: {} };
  const rows = await db.getAllAsync<{ field: OriginalField; class_id: string; text: string }>(
    'SELECT field, class_id, text FROM character_original_texts WHERE character_id = ?',
    [characterId],
  );
  for (const row of rows) {
    if (row.field !== 'subclass') originals[row.field] = row.text;
    else if (isClassId(row.class_id)) originals.subclasses[row.class_id] = row.text;
  }
  return originals;
}

/** Inserts a validated character and everything it holds. No transaction. */
async function insertCharacter(db: SqlDatabase, input: NewCharacterInput): Promise<number> {
  const hpMax = input.hpMax ?? 1;
  const run = await db.runAsync('INSERT INTO characters (name, hp_max, hp_current) VALUES (?, ?, ?)', [
    input.name.trim(),
    hpMax,
    input.hpCurrent ?? hpMax,
  ]);
  const id = run.lastInsertRowId;
  await writeScalars(db, id, { ...input, abilities: { ...DEFAULT_ABILITY_SCORES, ...input.abilities } });
  await writeCollections(db, id, input);
  await addOriginals(db, id, input.originals ?? defaultOriginals(input));
  return id;
}

async function loadClasses(
  db: SqlDatabase,
  characterIds: readonly number[],
): Promise<Map<number, CharacterClass[]>> {
  const result = new Map<number, CharacterClass[]>(characterIds.map((id) => [id, []]));
  if (characterIds.length === 0) return result;
  const rows = await db.getAllAsync<ClassRow>(
    `SELECT id, character_id, class, subclass, subclass_ref, level, hit_dice_used, spell_save_dc_override,
       spell_attack_override
     FROM character_classes
     WHERE character_id IN (${characterIds.map(() => '?').join(', ')})
     ORDER BY character_id, position, id`,
    [...characterIds],
  );
  for (const row of rows) result.get(row.character_id)?.push(mapClass(row));
  return result;
}

export async function requireCharacter(db: SqlDatabase, characterId: number): Promise<void> {
  const row = await db.getFirstAsync<{ id: number }>('SELECT id FROM characters WHERE id = ?', [characterId]);
  if (!row) throw notFound('Character', characterId);
}

export async function touchCharacter(db: SqlDatabase, characterId: number): Promise<void> {
  await db.runAsync(`UPDATE characters SET updated_at = ${NOW_SQL} WHERE id = ?`, [characterId]);
}

// ---------------------------------------------------------------------------
// Public API: reads

export async function getCharacter(db: SqlDatabase, characterId: number): Promise<Character | null> {
  const row = await db.getFirstAsync<CharacterRow>('SELECT * FROM characters WHERE id = ?', [characterId]);
  if (!row) return null;
  const classes = (await loadClasses(db, [row.id])).get(row.id) ?? [];

  const skills = emptySkills();
  const skillRows = await db.getAllAsync<{ skill: string; proficiency: number; bonus_override: number | null }>(
    'SELECT skill, proficiency, bonus_override FROM character_skills WHERE character_id = ?',
    [row.id],
  );
  for (const s of skillRows) {
    if (isSkillId(s.skill) && isProficiencyRank(s.proficiency)) {
      skills[s.skill] = { rank: s.proficiency, override: s.bonus_override };
    }
  }

  const savingThrows = emptySaves();
  const saveRows = await db.getAllAsync<{ ability: Ability; proficient: number; bonus_override: number | null }>(
    'SELECT ability, proficient, bonus_override FROM character_saving_throws WHERE character_id = ?',
    [row.id],
  );
  for (const s of saveRows) {
    savingThrows[s.ability] = { proficient: fromSqlBool(s.proficient), override: s.bonus_override };
  }

  const proficiencies = emptyProficiencies();
  const profRows = await db.getAllAsync<{ kind: ProficiencyKind; name: string }>(
    'SELECT kind, name FROM character_proficiencies WHERE character_id = ? ORDER BY position, id',
    [row.id],
  );
  for (const p of profRows) proficiencies[p.kind].push(p.name);

  const features = (
    await db.getAllAsync<{
      id: number;
      name: string;
      description: string;
      source: FeatureSource;
      max_uses: number | null;
      uses_spent: number;
      recovery: FeatureRecovery | null;
      pinned?: number;
      resource_id?: ResourceId | null;
      resource_cost?: number | null;
      /** Missing before schema 17. */
      bonus?: string;
    }>(
      `SELECT * FROM character_features WHERE character_id = ? ORDER BY position, id`,
      [row.id],
    )
  ).map((f) => ({
    id: f.id,
    name: f.name,
    description: f.description,
    source: f.source,
    maxUses: f.max_uses,
    usesSpent: f.uses_spent,
    recovery: f.recovery,
    pinned: f.pinned === 1,
    cost: f.resource_id && f.resource_cost ? { resource: f.resource_id, amount: f.resource_cost } : null,
    bonus: parseFeatureBonus(f.bonus) ?? null,
  }));

  const attacks = (
    await db.getAllAsync<{
      id: number;
      name: string;
      attack_bonus: number | null;
      damage: string;
      damage_type: string;
      notes: string;
      build: string;
    }>(
      `SELECT * FROM character_attacks WHERE character_id = ? ORDER BY position, id`,
      [row.id],
    )
  ).map((a) => ({
    id: a.id,
    name: a.name,
    attackBonus: a.attack_bonus,
    damage: a.damage,
    damageType: a.damage_type,
    notes: a.notes,
    build: parseAttackBuild(a.build) ?? null,
  }));

  const slots: (number | null)[] = [...NO_SLOT_OVERRIDES.slots];
  const slotRows = await db.getAllAsync<{ slot_level: number; max: number }>(
    'SELECT slot_level, max FROM character_spell_slot_overrides WHERE character_id = ?',
    [row.id],
  );
  for (const s of slotRows) slots[s.slot_level - 1] = s.max;
  const pactLevel = row.pact_slot_level_override;
  const pact =
    row.pact_slots_max_override !== null && pactLevel !== null && isSlotLevel(pactLevel)
      ? { max: row.pact_slots_max_override, slotLevel: pactLevel }
      : null;

  return {
    ...mapSummary(row, classes),
    originals: await loadOriginals(db, row.id),
    alignment: row.alignment,
    abilities: {
      strength: row.strength,
      dexterity: row.dexterity,
      constitution: row.constitution,
      intelligence: row.intelligence,
      wisdom: row.wisdom,
      charisma: row.charisma,
    },
    spellRuleset: row.spell_ruleset,
    xp: row.xp,
    armorClassOverride: row.ac_override,
    speedFt: row.speed_ft,
    initiativeBonus: row.initiative_bonus,
    passivePerceptionOverride: row.passive_perception_override,
    inspiration: fromSqlBool(row.inspiration),
    deathSaves: { successes: row.death_save_successes, failures: row.death_save_failures },
    coins: { cp: row.cp, sp: row.sp, ep: row.ep, gp: row.gp, pp: row.pp },
    equipment: row.equipment,
    appearance: row.appearance,
    personality: row.personality,
    backstory: row.backstory,
    notes: row.notes,
    skills,
    savingThrows,
    proficiencies,
    features,
    attacks,
    slotOverrides: { slots, pact },
    pinnedFeatures: parseFeatureKeys(row.pinned_features ?? '[]') ?? [],
    metamagic: parseMetamagic(row.metamagic ?? '[]') ?? [],
    defenses: parseDefenses(row.defenses) ?? NO_DEFENSES,
    wildShape: parseWildShape(row.wild_shape) ?? null,
  };
}

/** Shows a feature on the play screen or takes it off: a row of the sheet (its id) or a feature of the rules (its key). */
export async function setFeaturePinned(db: SqlDatabase, characterId: number, feature: number | string, pinned: boolean): Promise<void> {
  await transaction(db, async () => {
    if (typeof feature === 'number') {
      const run = await db.runAsync('UPDATE character_features SET pinned = ? WHERE id = ? AND character_id = ?', [toSqlBool(pinned), feature, characterId]);
      if (run.changes === 0) throw notFound('Feature', feature);
      return;
    }
    const { pinnedFeatures } = await requireLoaded(db, characterId);
    const next = pinnedFeatures.filter((key) => key !== feature);
    if (pinned) next.push(feature);
    const json = JSON.stringify(next);
    if (!parseFeatureKeys(json)) throw invalid(`Invalid feature key: ${feature}`);
    await db.runAsync('UPDATE characters SET pinned_features = ? WHERE id = ?', [json, characterId]);
  });
}

/** All characters (summary only), most recently updated first. */
export async function listCharacters(db: SqlDatabase): Promise<CharacterSummary[]> {
  const rows = await db.getAllAsync<SummaryRow>(
    `SELECT ${SUMMARY_COLUMNS} FROM characters ORDER BY updated_at DESC, id DESC`,
    [],
  );
  const classes = await loadClasses(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((row) => mapSummary(row, classes.get(row.id) ?? []));
}

// ---------------------------------------------------------------------------
// Public API: writes

async function requireLoaded(db: SqlDatabase, characterId: number): Promise<Character> {
  const character = await getCharacter(db, characterId);
  if (!character) throw notFound('Character', characterId);
  return character;
}

export interface CreateCharacterOptions {
  /**
   * Runs in the transaction of the creation, once the character is written: what must happen with it or not
   * at all. If it throws, no character is created. It must not open a transaction (no repository write that
   * opens its own).
   */
  alongside?: (characterId: number) => Promise<void>;
}

export async function createCharacter(
  db: SqlDatabase,
  input: NewCharacterInput,
  { alongside }: CreateCharacterOptions = {},
): Promise<Character> {
  if (typeof input.name !== 'string' || input.name.trim() === '') throw invalid('Name is required');
  assertPatch(input);
  let id = 0;
  await transaction(db, async () => {
    await assertOriginRefs(db, null, input);
    id = await insertCharacter(db, input);
    await alongside?.(id);
  });
  return requireLoaded(db, id);
}

/**
 * Updates any subset of the sheet in one transaction. Each collection given
 * (classes, skills, features…) replaces the stored one; features and attacks
 * listed with their `id` are updated in place. `originals` only adds the ones the sheet does not have
 * (a free text replaced by a choice): a stored original is never changed.
 */
export async function updateCharacter(
  db: SqlDatabase,
  characterId: number,
  patch: CharacterPatch & { originals?: OriginalTexts },
): Promise<Character> {
  assertPatch(patch);
  await transaction(db, async () => {
    await requireCharacter(db, characterId);
    await assertOriginRefs(db, characterId, patch);
    await writeScalars(db, characterId, patch);
    await writeCollections(db, characterId, patch);
    if (patch.originals) await addOriginals(db, characterId, patch.originals);
  });
  return requireLoaded(db, characterId);
}

/** Deletes a character and, by cascade, everything it holds (classes, spells, slots, traits…). */
export async function deleteCharacter(db: SqlDatabase, characterId: number): Promise<boolean> {
  const run = await db.runAsync('DELETE FROM characters WHERE id = ?', [characterId]);
  return run.changes > 0;
}

const COPY_NAME: Record<Locale, (name: string) => string> = {
  fr: (name) => `${name} (copie)`,
  en: (name) => `${name} (copy)`,
};

/** Default name of a duplicate, also used by the duplicate sheet as its pre-filled value. */
export function defaultCopyName(name: string, locale: Locale): string {
  return COPY_NAME[locale](name);
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function shift(value: number | null, delta: number, min: number, max: number): number | null {
  return value === null ? null : clamp(value + delta, min, max);
}

/**
 * Builds the input of a duplicate: a deep copy with fresh session state
 * (Hit Points full, no temporary HP, no spent slot, Hit Point Die, use or
 * death save). With `levelChanges`:
 * - Hit Point maximum moves by the difference of the fixed values, so a
 *   rolled maximum keeps its luck;
 * - XP becomes the threshold of the new total level (if it changed);
 * - every override that contains the Proficiency Bonus (skills, saves,
 *   Passive Perception, spell save DC and attack) moves by the bonus
 *   difference;
 * - manual slot maximums are dropped: they belonged to the old levels.
 */
export function duplicateInput(source: Character, options: DuplicateOptions): NewCharacterInput {
  const changes = options.levelChanges ?? {};
  for (const [classId, level] of Object.entries(changes)) {
    if (!source.classes.some((c) => c.classId === classId)) {
      throw invalid(`Character has no ${classId} levels to change`);
    }
    assertInt(level, `level of ${classId}`, 1, MAX_CHARACTER_LEVEL);
  }
  const classes: CharacterClassInput[] = source.classes.map((c) => ({
    classId: c.classId,
    subclass: c.subclass,
    subclassRef: c.subclassRef,
    level: changes[c.classId] ?? c.level,
    hitDiceUsed: 0,
    spellSaveDcOverride: c.spellSaveDcOverride,
    spellAttackOverride: c.spellAttackOverride,
  }));
  assertClassInputs(classes);
  const newLevel = classes.reduce((sum, c) => sum + c.level, 0);
  const levelsChanged = classes.some((c, i) => c.level !== source.classes[i].level);

  let hpMax = source.hpMax;
  let xp = source.xp;
  let pbDelta = 0;
  if (levelsChanged) {
    const conMod = abilityModifier(source.abilities.constitution);
    hpMax = Math.max(1, hpMax + fixedHitPointMax(classes, conMod) - fixedHitPointMax(source.classes, conMod));
    if (newLevel !== source.level) xp = xpForLevel(newLevel);
    if (source.level > 0) pbDelta = proficiencyBonus(newLevel) - proficiencyBonus(source.level);
  }
  for (const c of classes) {
    c.spellSaveDcOverride = shift(c.spellSaveDcOverride ?? null, pbDelta, 0, 99);
    c.spellAttackOverride = shift(c.spellAttackOverride ?? null, pbDelta, -99, 99);
  }

  const skills: CharacterCollections['skills'] = {};
  for (const skill of SKILL_IDS) {
    const s = source.skills[skill];
    skills[skill] = { rank: s.rank, override: shift(s.override, pbDelta * s.rank, -99, 99) };
  }
  const savingThrows: CharacterCollections['savingThrows'] = {};
  for (const ability of ABILITIES) {
    const s = source.savingThrows[ability];
    savingThrows[ability] = {
      proficient: s.proficient,
      override: shift(s.override, s.proficient ? pbDelta : 0, -99, 99),
    };
  }

  return {
    name: options.name?.trim() || defaultCopyName(source.name, options.locale),
    species: source.species,
    background: source.background,
    speciesRef: source.speciesRef,
    speciesOptionRef: source.speciesOptionRef,
    backgroundRef: source.backgroundRef,
    originals: source.originals,
    alignment: source.alignment,
    edition: source.edition,
    spellRuleset: source.spellRuleset,
    abilities: source.abilities,
    hpMax,
    hpCurrent: hpMax,
    hpTemp: 0,
    xp,
    armorClassOverride: source.armorClassOverride,
    speedFt: source.speedFt,
    initiativeBonus: source.initiativeBonus,
    passivePerceptionOverride: shift(
      source.passivePerceptionOverride,
      pbDelta * source.skills.perception.rank,
      0,
      99,
    ),
    inspiration: source.inspiration,
    deathSaveSuccesses: 0,
    deathSaveFailures: 0,
    coins: source.coins,
    equipment: source.equipment,
    appearance: source.appearance,
    personality: source.personality,
    backstory: source.backstory,
    notes: source.notes,
    portraitUri: source.portraitUri,
    classes,
    skills,
    savingThrows,
    proficiencies: source.proficiencies,
    // No id: new rows, with no spent use.
    features: source.features.map(({ name, description, source: from, maxUses, recovery, pinned, cost, bonus }) => ({
      name,
      description,
      source: from,
      maxUses,
      recovery,
      pinned,
      cost,
      ...(bonus && { bonus }),
    })),
    attacks: source.attacks.map(({ name, attackBonus, damage, damageType, notes, build }) => ({
      name,
      attackBonus,
      damage,
      damageType,
      notes,
      build,
    })),
    slotOverrides: levelsChanged ? NO_SLOT_OVERRIDES : source.slotOverrides,
  };
}

/**
 * Deep copy of a character (classes, abilities, skills, saves, proficiencies,
 * traits, attacks, spells, overrides) in one transaction, as a new and
 * independent character. See `duplicateInput` for what is reset or adjusted.
 */
export async function duplicateCharacter(
  db: SqlDatabase,
  characterId: number,
  options: DuplicateOptions,
): Promise<Character> {
  let id = 0;
  await transaction(db, async () => {
    const source = await requireLoaded(db, characterId);
    const input = duplicateInput(source, options);
    assertPatch(input);
    id = await insertCharacter(db, input);
    await db.runAsync('UPDATE characters SET pinned_features = ?, metamagic = ? WHERE id = ?', [
      JSON.stringify(source.pinnedFeatures),
      JSON.stringify(source.metamagic),
      id,
    ]);
    if (source.defenses !== NO_DEFENSES) await writeScalars(db, id, { defenses: source.defenses });
    await db.runAsync(
      `INSERT INTO character_spells (character_id, spell_id, status, source_class)
       SELECT ?, spell_id, status, source_class FROM character_spells WHERE character_id = ? ORDER BY id`,
      [id, characterId],
    );
  });
  return requireLoaded(db, id);
}
