import { ABILITIES, type Ability } from '../rules/abilities';
import { RESOURCE_IDS, type SrdResourceId } from '../rules/classResources';
import { isClassId, type ClassId } from '../rules/classes';
import { setCustomOptions } from '../rules/customClasses';
import { bonusFields, isFeatureBonus, type FeatureBonus } from '../rules/featureBonus';
import { MAX_CHARACTER_LEVEL } from '../rules/proficiency';
import { SKILL_IDS, type SkillId } from '../rules/skills';
import { FEATURE_RECOVERIES, type FeatureRecovery } from './characters';
import { DataError, invalid, notFound } from './errors';
import { addMissingOriginal } from './originalTexts';
import { customOriginRef, isValidOriginRef, parseOriginRef, type OriginEdition } from './originRefs';
import type { Locale } from './spells';
import { transaction, type SqlDatabase, type SqlValue } from './types';

/**
 * The user's own origins and subclasses: what the SRD does not have (it is
 * never embedded), created once and reusable by every character. Schema v6,
 * see migration 006.
 */
export const CUSTOM_ORIGIN_KINDS = ['species', 'species_option', 'background', 'subclass'] as const;
export type CustomOriginKind = (typeof CUSTOM_ORIGIN_KINDS)[number];

export const isSpeciesKind = ({ kind }: { kind: CustomOriginKind }) => kind === 'species' || kind === 'species_option';

export const ORIGIN_EDITIONS = ['2024', '2014'] as const;

export interface LocalizedPair {
  fr: string;
  en: string;
}

/** A feature or trait of the user's own option, given to the character at `level`. */
export interface CustomFeature {
  /** Unique within the option, never reused by the form: a pinned feature is found by it. */
  id: string;
  /** Level in the class for a subclass, of the character for a species. */
  level: number;
  /** At least one of the two is not empty. */
  name: LocalizedPair;
  description: LocalizedPair;
  /** Missing: no limit. What a character spent is in `character_resources`, under the key of the feature. */
  maxUses?: number;
  /** The rest that gives the uses back. Missing: none does. */
  recovery?: FeatureRecovery;
  /** Points of a class resource it spends. `own`: the resource of the class, one of the user's own (its id changes in a backup). */
  cost?: { resource: SrdResourceId | 'own'; amount: number };
  /** What it adds to the attacks. */
  bonus?: FeatureBonus;
}

/** A spell an option of the user gives, always prepared, from a level of the class (subclass) or of the character (species) on. */
export interface SubclassSpell {
  /** Slug of the spell. It may have been deleted since: it gives nothing then. */
  slug: string;
  level: number;
}

/** What a species or an option of the user adds to the scores (2014): 1 or more each. */
export type ScoreBonuses = Partial<Record<Ability, number>>;

/** The most one option can add to a score; the guided creation has the same bound for a typed one. */
export const MAX_ABILITY_BONUS = 4;

/** Spellcasting a subclass of the user gives to a class that has none (`spellcastingOf`). */
export interface SubclassSpellcasting {
  ability: Ability;
  /** The class whose spells it picks from. */
  list: ClassId;
}

export interface CustomOrigin {
  id: number;
  /** `custom:<id>`, the value stored on a character. */
  ref: string;
  kind: CustomOriginKind;
  /** Class of a subclass, null for the other kinds. */
  classId: ClassId | null;
  /** Species a species option belongs to (SRD or custom ref), null for the other kinds. */
  parentRef: string | null;
  /** Null: both editions. */
  edition: OriginEdition | null;
  /** At least one of the two is not empty. */
  name: LocalizedPair;
  description: LocalizedPair;
  /** By level. Empty for a background. */
  features: CustomFeature[];
  /** Skills a background gives; empty for the other kinds. */
  skills: SkillId[];
  /** By level. Empty for a background. */
  spells: SubclassSpell[];
  /** Null but for a subclass that gives it. */
  spellcasting: SubclassSpellcasting | null;
  /** Empty but for a species and its options. */
  abilityBonuses: ScoreBonuses;
  createdAt: string;
  updatedAt: string;
}

export interface NewCustomOriginInput {
  kind: CustomOriginKind;
  classId?: ClassId | null;
  parentRef?: string | null;
  edition?: OriginEdition | null;
  name: Partial<LocalizedPair>;
  description?: Partial<LocalizedPair>;
  features?: readonly CustomFeature[];
  skills?: readonly SkillId[];
  /** Not of a background. Missing: left as they are, as the next two. */
  spells?: readonly SubclassSpell[];
  /** Of a subclass only. */
  spellcasting?: SubclassSpellcasting | null;
  /** Of a species or an option only. */
  abilityBonuses?: ScoreBonuses;
}

/** `kind`, `classId` and `parentRef` never change (a character using the option would no longer fit). */
export interface CustomOriginPatch {
  edition?: OriginEdition | null;
  name?: Partial<LocalizedPair>;
  description?: Partial<LocalizedPair>;
  features?: readonly CustomFeature[];
  skills?: readonly SkillId[];
  /** Not of a background. Missing: left as they are, as the next two. */
  spells?: readonly SubclassSpell[];
  /** Of a subclass only. */
  spellcasting?: SubclassSpellcasting | null;
  /** Of a species or an option only. */
  abilityBonuses?: ScoreBonuses;
}

export interface CustomOriginFilter {
  kind?: CustomOriginKind;
  classId?: ClassId;
  parentRef?: string;
}

export interface CustomOriginUsage {
  /** Characters whose species, option, background or a class row uses it. */
  characters: number;
  /** Custom species options under this species. */
  children: number;
}

interface CustomOriginRow {
  id: number;
  kind: CustomOriginKind;
  class_id: string | null;
  parent_ref: string | null;
  edition: OriginEdition | null;
  name_fr: string;
  name_en: string;
  description_fr: string;
  description_en: string;
  /** Missing before schema 9 (tests of the older migrations). */
  features?: string;
  skills?: string;
  /** Missing before schema 15. */
  spells?: string;
  spellcasting?: string;
  /** Missing before schema 18. */
  ability_bonuses?: string;
  created_at: string;
  updated_at: string;
}

const NOW_SQL = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

const isPair = (value: unknown): value is LocalizedPair =>
  typeof value === 'object' && value !== null && typeof (value as LocalizedPair).fr === 'string' && typeof (value as LocalizedPair).en === 'string';

const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 99;

function isCustomFeature(value: unknown): value is CustomFeature {
  if (typeof value !== 'object' || value === null) return false;
  const f = value as CustomFeature;
  return (
    typeof f.id === 'string' &&
    /^[a-z0-9-]+$/.test(f.id) &&
    Number.isInteger(f.level) &&
    f.level >= 1 &&
    f.level <= MAX_CHARACTER_LEVEL &&
    isPair(f.name) &&
    isPair(f.description) &&
    (f.name.fr.trim() !== '' || f.name.en.trim() !== '') &&
    (f.maxUses === undefined || isCount(f.maxUses)) &&
    (f.recovery === undefined || (f.maxUses !== undefined && FEATURE_RECOVERIES.includes(f.recovery))) &&
    (f.cost === undefined || (typeof f.cost === 'object' && f.cost !== null && (f.cost.resource === 'own' || RESOURCE_IDS.includes(f.cost.resource)) && isCount(f.cost.amount))) &&
    (f.bonus === undefined || isFeatureBonus(f.bonus))
  );
}

export function parseList<T>(json: string | undefined, isItem: (value: unknown) => value is T, keyOf: (item: T) => string): T[] | null {
  try {
    const list: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(list) && list.every(isItem) && new Set(list.map(keyOf)).size === list.length ? list : null;
  } catch {
    return null;
  }
}

/** The JSON of a value that `isValid` accepts, or of null; undefined when the text is neither. */
export function parseNullable<T>(json: string | undefined, isValid: (value: T) => boolean): T | null | undefined {
  try {
    const value = JSON.parse(json ?? 'null') as T | null;
    return value === null || (typeof value === 'object' && isValid(value)) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** The stored features of an option, null when the text is not a list of them. */
export const parseCustomFeatures = (json: string | undefined): CustomFeature[] | null => parseList(json, isCustomFeature, (f) => f.id);

/** A stored list of skills, null when the text is not one. */
export const parseSkills = (json: string | undefined): SkillId[] | null =>
  parseList(json, (v): v is SkillId => (SKILL_IDS as readonly unknown[]).includes(v), (s) => s);

const isSubclassSpell = (value: unknown): value is SubclassSpell => {
  const { slug, level } = (value ?? {}) as SubclassSpell;
  return typeof slug === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && Number.isInteger(level) && level >= 1 && level <= MAX_CHARACTER_LEVEL;
};

/** The stored spells of a subclass, null when the text is not a list of them. */
export const parseSubclassSpells = (json: string | undefined): SubclassSpell[] | null => parseList(json, isSubclassSpell, (s) => s.slug);

/** The stored spellcasting of a subclass or null, undefined when the text is neither. */
export const parseSubclassSpellcasting = (json: string | undefined) =>
  parseNullable<SubclassSpellcasting>(json, (c) => ABILITIES.includes(c.ability) && typeof c.list === 'string' && isClassId(c.list));

/** The stored increases of a species, null when the text is not that. */
export function parseAbilityBonuses(json: string | undefined): ScoreBonuses | null {
  const value = parseNullable<ScoreBonuses>(
    json ?? '{}',
    (v) => !Array.isArray(v) && Object.entries(v).every(([a, n]) => (ABILITIES as readonly string[]).includes(a) && Number.isInteger(n) && n >= 1 && n <= MAX_ABILITY_BONUS),
  );
  return value ?? null;
}

/** Checked, trimmed and by level, as stored. */
export function featuresJson(features: readonly CustomFeature[]): string {
  const trim = (pair: LocalizedPair) => ({ fr: pair.fr.trim(), en: pair.en.trim() });
  const list = features
    .map(({ id, level, name, description, maxUses, recovery, cost, bonus }) => ({
      id,
      level,
      name: trim(name),
      description: trim(description),
      // JSON leaves out what is undefined: a feature without them is written as before.
      maxUses,
      recovery: maxUses === undefined ? undefined : recovery,
      cost: cost && { resource: cost.resource, amount: cost.amount },
      bonus: bonus && bonusFields(bonus),
    }))
    .sort((a, b) => a.level - b.level);
  const json = JSON.stringify(list);
  if (!parseCustomFeatures(json)) throw invalid('Invalid features');
  return json;
}

function skillsJson(kind: CustomOriginKind, skills: readonly SkillId[]): string {
  if (kind !== 'background' && skills.length > 0) throw invalid('Only a background has skills');
  const json = JSON.stringify(skills);
  if (!parseSkills(json)) throw invalid('Invalid skills');
  return json;
}

function subclassColumns({ spells, spellcasting }: Pick<CustomOriginPatch, 'spells' | 'spellcasting'>): { spells?: string; spellcasting?: string } {
  const values: { spells?: string; spellcasting?: string } = {};
  if (spells) {
    values.spells = JSON.stringify(spells.map(({ slug, level }) => ({ slug, level })).sort((a, b) => a.level - b.level));
    if (!parseSubclassSpells(values.spells)) throw invalid('Invalid spells');
  }
  if (spellcasting !== undefined) {
    values.spellcasting = JSON.stringify(spellcasting && { ability: spellcasting.ability, list: spellcasting.list });
    if (parseSubclassSpellcasting(values.spellcasting) === undefined) throw invalid('Invalid spellcasting');
  }
  return values;
}

/**
 * The two columns of a subclass that name spells and a class, as another database (or a comparison) names them: a
 * custom spell or class has another slug or id there. Null: it no longer exists, and is left out.
 */
export function remapSubclassColumns(
  row: Readonly<Record<string, SqlValue>>,
  spellOf: (slug: string) => string | null,
  classOf: (classId: ClassId) => string | null,
): { spells: string; spellcasting: string } {
  const casting = parseSubclassSpellcasting(String(row.spellcasting));
  const list = casting ? classOf(casting.list) : null;
  const spells = (parseSubclassSpells(String(row.spells)) ?? []).flatMap(({ slug, level }) => {
    const next = spellOf(slug);
    return next === null ? [] : [{ slug: next, level }];
  });
  return { spells: JSON.stringify(spells), spellcasting: JSON.stringify(casting && list ? { ability: casting.ability, list } : null) };
}

function mapRow(row: CustomOriginRow): CustomOrigin {
  return {
    id: row.id,
    ref: customOriginRef(row.id),
    kind: row.kind,
    classId: row.class_id !== null && isClassId(row.class_id) ? row.class_id : null,
    parentRef: row.parent_ref,
    edition: row.edition,
    name: { fr: row.name_fr, en: row.name_en },
    description: { fr: row.description_fr, en: row.description_en },
    features: parseCustomFeatures(row.features) ?? [],
    skills: parseSkills(row.skills) ?? [],
    spells: parseSubclassSpells(row.spells) ?? [],
    spellcasting: parseSubclassSpellcasting(row.spellcasting) ?? null,
    abilityBonuses: parseAbilityBonuses(row.ability_bonuses) ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Name in `locale`, else in the other language (one of them is always set). */
export function customOriginName(origin: Pick<CustomOrigin, 'name'>, locale: Locale): string {
  const own = origin.name[locale].trim();
  return own !== '' ? own : origin.name[locale === 'fr' ? 'en' : 'fr'].trim();
}

function assertText(value: unknown, field: string): void {
  if (value !== undefined && typeof value !== 'string') throw invalid(`${field} must be a string`);
}

function assertEdition(edition: unknown): void {
  if (edition != null && !(ORIGIN_EDITIONS as readonly unknown[]).includes(edition)) {
    throw invalid(`Invalid edition: ${String(edition)}`);
  }
}

function assertNames(name: LocalizedPair): void {
  if (name.fr.trim() === '' && name.en.trim() === '') throw invalid('A name is required (French or English)');
}

async function readRow(db: SqlDatabase, id: number): Promise<CustomOriginRow | null> {
  return db.getFirstAsync<CustomOriginRow>(`SELECT * FROM custom_origins WHERE id = ?`, [id]);
}

/** Every custom option, or those of one kind / class / species, sorted by creation. */
export async function listCustomOrigins(db: SqlDatabase, filter: CustomOriginFilter = {}): Promise<CustomOrigin[]> {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (filter.kind) {
    where.push('kind = ?');
    params.push(filter.kind);
  }
  if (filter.classId) {
    where.push('class_id = ?');
    params.push(filter.classId);
  }
  if (filter.parentRef) {
    where.push('parent_ref = ?');
    params.push(filter.parentRef);
  }
  const rows = await db.getAllAsync<CustomOriginRow>(
    `SELECT * FROM custom_origins ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id`,
    params,
  );
  return rows.map(mapRow);
}

/** Reads the options again for the rules (`src/rules/customClasses.ts`). Every write here does it. */
export async function loadCustomOptions(db: SqlDatabase): Promise<void> {
  setCustomOptions(await listCustomOrigins(db));
}

/**
 * The highest id ever given to a custom option, deleted ones included (0 when there was none). A ref with
 * a higher id than the one read before a list is newer than that list, not deleted.
 */
export async function lastCustomOriginId(db: SqlDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ seq: number }>("SELECT seq FROM sqlite_sequence WHERE name = 'custom_origins'", []);
  return row?.seq ?? 0;
}

export async function getCustomOrigin(db: SqlDatabase, id: number): Promise<CustomOrigin | null> {
  const row = await readRow(db, id);
  return row ? mapRow(row) : null;
}

/** Checks the shape before the database triggers do, for a clear error. No transaction. */
async function assertShape(db: SqlDatabase, input: NewCustomOriginInput): Promise<void> {
  if (!(CUSTOM_ORIGIN_KINDS as readonly string[]).includes(input.kind)) throw invalid(`Invalid kind: ${input.kind}`);
  if (input.kind === 'subclass') {
    if (!input.classId || !isClassId(input.classId)) throw invalid('A subclass needs a class');
  } else if (input.classId != null) {
    throw invalid('Only a subclass has a class');
  }
  if (input.kind === 'species_option') {
    if (!input.parentRef || !isValidOriginRef(input.parentRef, 'plain')) throw invalid('A species option needs a species');
    const parent = parseOriginRef(input.parentRef);
    if (parent?.source === 'custom') {
      const row = await readRow(db, parent.id);
      if (!row || row.kind !== 'species') throw invalid(`No custom species ${parent.id}`);
    }
  } else if (input.parentRef != null) {
    throw invalid('Only a species option has a parent');
  }
}

export async function createCustomOrigin(db: SqlDatabase, input: NewCustomOriginInput): Promise<CustomOrigin> {
  assertEdition(input.edition);
  assertText(input.name?.fr, 'name.fr');
  assertText(input.name?.en, 'name.en');
  assertText(input.description?.fr, 'description.fr');
  assertText(input.description?.en, 'description.en');
  const name = { fr: input.name?.fr?.trim() ?? '', en: input.name?.en?.trim() ?? '' };
  assertNames(name);
  let id = 0;
  await transaction(db, async () => {
    await assertShape(db, input);
    const run = await db.runAsync(
      `INSERT INTO custom_origins (kind, class_id, parent_ref, edition, name_fr, name_en, description_fr, description_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.kind,
        input.classId ?? null,
        input.parentRef ?? null,
        input.edition ?? null,
        name.fr,
        name.en,
        input.description?.fr?.trim() ?? '',
        input.description?.en?.trim() ?? '',
      ],
    );
    id = run.lastInsertRowId;
    await writeDetails(db, id, input.kind, input);
  });
  await loadCustomOptions(db);
  const created = await getCustomOrigin(db, id);
  if (!created) throw notFound('Custom origin', id);
  return created;
}

/** The lists of an option, those given only. No transaction. */
async function writeDetails(db: SqlDatabase, id: number, kind: CustomOriginKind, patch: CustomOriginPatch) {
  const { features, skills } = patch;
  if (kind === 'background' && features && features.length > 0) throw invalid('A background has no features');
  if (features) await db.runAsync('UPDATE custom_origins SET features = ? WHERE id = ?', [featuresJson(features), id]);
  if (skills) await db.runAsync('UPDATE custom_origins SET skills = ? WHERE id = ?', [skillsJson(kind, skills), id]);
  const magic = Object.entries(subclassColumns(patch));
  if (kind === 'background' && patch.spells?.length) throw invalid('A background gives no spells');
  if (kind !== 'subclass' && patch.spellcasting) throw invalid('Only a subclass gives spellcasting');
  if (patch.abilityBonuses) {
    const json = JSON.stringify(patch.abilityBonuses);
    if (!parseAbilityBonuses(json)) throw invalid('Invalid ability increases');
    if (json !== '{}' && !isSpeciesKind({ kind })) throw invalid('Only a species gives ability increases');
    magic.push(['ability_bonuses', json]);
  }
  for (const [column, value] of magic) await db.runAsync(`UPDATE custom_origins SET ${column} = ? WHERE id = ?`, [value, id]);
}

/** Renames, describes or changes the edition of an option; the characters using it follow (they hold its ref). */
export async function updateCustomOrigin(db: SqlDatabase, id: number, patch: CustomOriginPatch): Promise<CustomOrigin> {
  if (patch.edition !== undefined) assertEdition(patch.edition);
  assertText(patch.name?.fr, 'name.fr');
  assertText(patch.name?.en, 'name.en');
  assertText(patch.description?.fr, 'description.fr');
  assertText(patch.description?.en, 'description.en');
  await transaction(db, async () => {
    const row = await readRow(db, id);
    if (!row) throw notFound('Custom origin', id);
    const name = {
      fr: patch.name?.fr !== undefined ? patch.name.fr.trim() : row.name_fr,
      en: patch.name?.en !== undefined ? patch.name.en.trim() : row.name_en,
    };
    assertNames(name);
    await db.runAsync(
      `UPDATE custom_origins SET edition = ?, name_fr = ?, name_en = ?, description_fr = ?, description_en = ?,
         updated_at = ${NOW_SQL} WHERE id = ?`,
      [
        patch.edition !== undefined ? patch.edition : row.edition,
        name.fr,
        name.en,
        patch.description?.fr !== undefined ? patch.description.fr.trim() : row.description_fr,
        patch.description?.en !== undefined ? patch.description.en.trim() : row.description_en,
        id,
      ],
    );
    await writeDetails(db, id, row.kind, patch);
  });
  await loadCustomOptions(db);
  const updated = await getCustomOrigin(db, id);
  if (!updated) throw notFound('Custom origin', id);
  return updated;
}

async function usage(db: SqlDatabase, id: number): Promise<CustomOriginUsage> {
  const ref = customOriginRef(id);
  const characters = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM characters c
     WHERE c.species_ref = ? OR c.species_option_ref = ? OR c.background_ref = ?
        OR EXISTS (SELECT 1 FROM character_classes k WHERE k.character_id = c.id AND k.subclass_ref = ?)`,
    [ref, ref, ref, ref],
  );
  const children = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM custom_origins WHERE parent_ref = ?', [
    ref,
  ]);
  return { characters: characters?.n ?? 0, children: children?.n ?? 0 };
}

/** Usage of every custom option at once, by id (for the list of "my options"). */
export async function listCustomOriginUsage(db: SqlDatabase): Promise<Map<number, CustomOriginUsage>> {
  const rows = await db.getAllAsync<{ id: number; characters: number; children: number }>(
    `SELECT o.id AS id,
       (SELECT COUNT(*) FROM characters c
        WHERE 'custom:' || o.id IN (c.species_ref, c.species_option_ref, c.background_ref)
           OR EXISTS (SELECT 1 FROM character_classes k WHERE k.character_id = c.id AND k.subclass_ref = 'custom:' || o.id)
       ) AS characters,
       (SELECT COUNT(*) FROM custom_origins child WHERE child.parent_ref = 'custom:' || o.id) AS children
     FROM custom_origins o`,
    [],
  );
  return new Map(rows.map(({ id, characters, children }) => [id, { characters, children }]));
}

export async function getCustomOriginUsage(db: SqlDatabase, id: number): Promise<CustomOriginUsage> {
  return usage(db, id);
}

/** A field of a character that points to a custom option about to be deleted, with the text stored next to the ref. */
export type CustomOriginUse =
  | { field: 'species'; species: string; speciesRef: string; speciesOptionRef: string | null }
  | { field: 'background'; background: string; backgroundRef: string }
  | { field: 'subclass'; subclass: string | null; subclassRef: string; classId: ClassId };

export interface DeleteCustomOriginOptions {
  /**
   * When characters use the option: the text each one keeps, its ref being cleared. Given by the caller,
   * because the label of a species option names its species, which may be in the embedded catalog that
   * this layer does not read. Called inside the transaction, with the custom options as they are then.
   * Without it, an option in use is not deleted (`origin_in_use`).
   */
  keepLabel?: (use: CustomOriginUse, customs: readonly CustomOrigin[]) => string;
}

/**
 * Deletes a custom option and returns what it was. Refused (`origin_in_use`) when it is the species of
 * custom options (delete those first), or used by a character and `keepLabel` is not given. With
 * `keepLabel`, each character keeps the label as plain text, the same way an imported sheet holds it, so
 * no sheet loses what it said (the user asked for it explicitly). That text is also the original text of
 * the field when it has none, so that a later choice does not lose it.
 */
export async function deleteCustomOrigin(
  db: SqlDatabase,
  id: number,
  options: DeleteCustomOriginOptions = {},
): Promise<CustomOrigin> {
  let deleted: CustomOrigin | null = null;
  await transaction(db, async () => {
    const row = await readRow(db, id);
    if (!row) throw notFound('Custom origin', id);
    const origin = mapRow(row);
    const used = await usage(db, id);
    if (used.children > 0) {
      throw new DataError('origin_in_use', `Custom species ${id} still has ${used.children} option(s)`);
    }
    if (used.characters > 0) {
      const { keepLabel } = options;
      if (!keepLabel) {
        throw new DataError('origin_in_use', `Custom origin ${id} is used by ${used.characters} character(s)`);
      }
      const customs = await listCustomOrigins(db);
      // Never an empty text: the sheet would lose the name.
      await detach(db, origin, (use) => keepLabel(use, customs).trim() || origin.name.fr || origin.name.en);
    }
    await db.runAsync('DELETE FROM custom_origins WHERE id = ?', [id]);
    deleted = origin;
  });
  await loadCustomOptions(db);
  if (!deleted) throw notFound('Custom origin', id);
  return deleted;
}

/** Replaces the ref by a text on every character using it. No transaction. */
async function detach(db: SqlDatabase, origin: CustomOrigin, label: (use: CustomOriginUse) => string): Promise<void> {
  const { ref } = origin;
  const touch = `updated_at = ${NOW_SQL}`;
  switch (origin.kind) {
    case 'species':
    case 'species_option': {
      const rows = await db.getAllAsync<{ id: number; species: string; species_ref: string; species_option_ref: string | null }>(
        'SELECT id, species, species_ref, species_option_ref FROM characters WHERE species_ref = ? OR species_option_ref = ?',
        [ref, ref],
      );
      for (const r of rows) {
        const text = label({ field: 'species', species: r.species, speciesRef: r.species_ref, speciesOptionRef: r.species_option_ref });
        // Of an option, the species ref goes too: with it, the label would come from the catalog and hide the text.
        await db.runAsync(`UPDATE characters SET species = ?, species_ref = NULL, species_option_ref = NULL, ${touch} WHERE id = ?`, [
          text,
          r.id,
        ]);
        await addMissingOriginal(db, r.id, 'species', '', text);
      }
      return;
    }
    case 'background': {
      const rows = await db.getAllAsync<{ id: number; background: string }>(
        'SELECT id, background FROM characters WHERE background_ref = ?',
        [ref],
      );
      for (const r of rows) {
        const text = label({ field: 'background', background: r.background, backgroundRef: ref });
        await db.runAsync(`UPDATE characters SET background = ?, background_ref = NULL, ${touch} WHERE id = ?`, [text, r.id]);
        await addMissingOriginal(db, r.id, 'background', '', text);
      }
      return;
    }
    case 'subclass': {
      const rows = await db.getAllAsync<{ id: number; character_id: number; class: ClassId; subclass: string | null }>(
        'SELECT id, character_id, class, subclass FROM character_classes WHERE subclass_ref = ?',
        [ref],
      );
      for (const r of rows) {
        const text = label({ field: 'subclass', subclass: r.subclass, subclassRef: ref, classId: r.class });
        await db.runAsync('UPDATE character_classes SET subclass = ?, subclass_ref = NULL WHERE id = ?', [text, r.id]);
        await db.runAsync(`UPDATE characters SET ${touch} WHERE id = ?`, [r.character_id]);
        await addMissingOriginal(db, r.character_id, 'subclass', r.class, text);
      }
      return;
    }
  }
}
