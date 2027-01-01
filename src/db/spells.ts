import { isClassId, type ClassId } from '../rules/classes';
import { DataError, invalid, notFound } from './errors';
import { fromSqlBool, toSqlBool, transaction, type SqlDatabase, type SqlValue } from './types';

export const LOCALES = ['fr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const SPELL_SCHOOLS = [
  'abjuration',
  'conjuration',
  'divination',
  'enchantment',
  'evocation',
  'illusion',
  'necromancy',
  'transmutation',
] as const;
export type SpellSchool = (typeof SPELL_SCHOOLS)[number];

/**
 * - `srd`: embedded SRD data, read-only (edits go to a custom copy): the SRD 5.2.1 (2024 rules) and the
 *   SRD 5.1 (2014 rules);
 * - `custom`: created or copied by the user;
 * - `imported`: fetched by the user from an external site (aidedd.org…).
 * `custom` and `imported` spells are editable.
 */
export const SPELL_SOURCES = ['srd', 'custom', 'imported'] as const;
export type SpellSource = (typeof SPELL_SOURCES)[number];

/** Rules edition of a spell's text: the SRD 5.2.1 is 2024, the SRD 5.1 is 2014, imports can be either. */
export const SPELL_EDITIONS = ['2024', '2014'] as const;
export type SpellEdition = (typeof SPELL_EDITIONS)[number];
export type EditableSpellSource = Exclude<SpellSource, 'srd'>;

/**
 * Slug prefixes of user spells; SRD slugs may use neither (enforced by a CHECK
 * in schema v1). Imported slugs also carry the edition: `imported-2014-fireball`.
 */
export const SLUG_PREFIXES: Record<EditableSpellSource, string> = {
  custom: 'custom-',
  imported: 'imported-',
};

/**
 * Slug prefix of the SRD 5.1 (2014) spells: `srd51-fireball` is the 2014 Fireball, `fireball` the 2024 one.
 * The link between the two editions of a spell is this prefix, added or removed (schema v5 enforces it).
 */
export const SRD_2014_SLUG_PREFIX = 'srd51-';

/** Slug of the same SRD spell in the other edition (it may not exist: 22 spells are 2024-only, 2 are 2014-only). */
export function srdCounterpartSlug(slug: string): string {
  return slug.startsWith(SRD_2014_SLUG_PREFIX) ? slug.slice(SRD_2014_SLUG_PREFIX.length) : `${SRD_2014_SLUG_PREFIX}${slug}`;
}

export interface SpellComponents {
  verbal: boolean;
  somatic: boolean;
  material: boolean;
}

/** Language-neutral data of a spell. */
export interface SpellCore {
  /** Stable English key, e.g. `magic-missile`. */
  slug: string;
  /** 0 = cantrip. */
  level: number;
  school: SpellSchool;
  ritual: boolean;
  concentration: boolean;
  components: SpellComponents;
  classes: ClassId[];
}

/** Text of a spell in one locale. */
export interface SpellText {
  name: string;
  castingTime: string;
  range: string;
  /** Material component text, null when there is none. */
  material: string | null;
  duration: string;
  description: string;
  /** "Using a Higher-Level Spell Slot" or cantrip upgrade text. */
  higherLevels: string | null;
}

export type SpellTranslations = Partial<Record<Locale, SpellText>>;

interface SpellMeta {
  id: number;
  source: SpellSource;
  edition: SpellEdition;
  /** Custom copy: the SRD spell it was copied from. Imported: its SRD equivalent, if known. */
  baseSpellId: number | null;
  /** Imported spells: page the spell was imported from. */
  sourceUrl: string | null;
  /** Imported spells: when it was imported (ISO 8601). */
  importedAt: string | null;
  /** Locale of the text actually returned (the requested one, or the fallback). */
  locale: Locale;
  availableLocales: Locale[];
  createdAt: string;
  updatedAt: string;
}

export type SpellSummary = SpellCore &
  SpellMeta &
  Pick<SpellText, 'name' | 'castingTime' | 'range' | 'duration'>;
export type Spell = SpellCore & SpellMeta & SpellText;

export interface SrdSpellInput extends SpellCore {
  /** Edition of the SRD the spell comes from; 2024 when omitted. A 2014 slug starts with `srd51-`. */
  edition?: SpellEdition;
  translations?: SpellTranslations;
}

export interface ImportResult {
  inserted: number;
  updated: number;
}

export interface SpellFilter {
  locale: Locale;
  level?: number;
  school?: SpellSchool;
  classId?: ClassId;
  source?: SpellSource;
  edition?: SpellEdition;
  /** Substring of the name, matched in every locale. */
  search?: string;
  /** Restrict to these spell ids. */
  ids?: readonly number[];
  /** Restrict to these slugs. */
  slugs?: readonly string[];
}

export interface CustomSpellInput extends Omit<SpellCore, 'slug'> {
  translations: SpellTranslations;
  /** Defaults to 2024. */
  edition?: SpellEdition;
  /** SRD equivalent, when the spell is a copy, a translation or a variant of an SRD spell. */
  baseSpellId?: number | null;
}

export interface ImportedSpellInput extends CustomSpellInput {
  /** Edition of the source page (aidedd.org has 2014 and 2024 versions). Required. */
  edition: SpellEdition;
  /** Page the spell comes from. */
  sourceUrl: string | null;
  /** Used to build the slug (`imported-<slugBase>`); defaults to the spell name. */
  slugBase?: string;
}

/** Patch for an editable (custom or imported) spell. */
/** Edition is fixed at creation (it describes where the text comes from). The locales not given are kept. */
export type UserSpellPatch = Partial<Omit<SpellCore, 'slug'>> & { translations?: SpellTranslations };

// ---------------------------------------------------------------------------
// Validation

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

function assertCore(core: Omit<SpellCore, 'slug'>): void {
  if (!Number.isInteger(core.level) || core.level < 0 || core.level > 9) {
    throw invalid(`Invalid spell level: ${core.level}`);
  }
  if (!(SPELL_SCHOOLS as readonly string[]).includes(core.school)) {
    throw invalid(`Invalid spell school: ${core.school}`);
  }
  for (const c of core.classes) {
    if (!isClassId(c)) throw invalid(`Invalid class: ${c}`);
  }
}

function assertEdition(edition: string): void {
  if (!(SPELL_EDITIONS as readonly string[]).includes(edition)) throw invalid(`Invalid edition: ${edition}`);
}

function assertText(text: SpellText): void {
  if (text.name.trim() === '') throw invalid('Spell name is required');
}

function assertSrdSlug(slug: string, edition: SpellEdition): void {
  if (!SLUG_RE.test(slug)) throw invalid(`Invalid slug: ${slug}`);
  for (const prefix of Object.values(SLUG_PREFIXES)) {
    if (slug.startsWith(prefix)) throw invalid(`SRD slugs cannot start with "${prefix}": ${slug}`);
  }
  if (slug.startsWith(SRD_2014_SLUG_PREFIX) !== (edition === '2014')) {
    throw invalid(`SRD slug ${slug} does not fit edition ${edition}: 2014 slugs start with "${SRD_2014_SLUG_PREFIX}", 2024 ones do not`);
  }
}

export function slugify(value: string): string {
  let s = value.toLowerCase();
  try {
    s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  } catch {
    // normalize() unavailable: keep accented letters out via the filter below.
  }
  return s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// ---------------------------------------------------------------------------
// Row mapping

interface TranslationRow {
  locale: Locale;
  name: string;
  casting_time: string;
  spell_range: string;
  material: string | null;
  duration: string;
  description: string;
  higher_levels: string | null;
}

interface SpellRow extends TranslationRow {
  id: number;
  slug: string;
  level: number;
  school: SpellSchool;
  ritual: number;
  concentration: number;
  component_v: number;
  component_s: number;
  component_m: number;
  source: SpellSource;
  edition: SpellEdition;
  base_spell_id: number | null;
  source_url: string | null;
  imported_at: string | null;
  created_at: string;
  updated_at: string;
  classes_json: string;
  locales_json: string;
}

/**
 * One row per spell, with the translation in the requested locale (`?1`) or,
 * failing that, the other one. Spells with no translation at all are hidden.
 */
const SELECT_SPELL = `
SELECT s.id, s.slug, s.level, s.school, s.ritual, s.concentration,
       s.component_v, s.component_s, s.component_m, s.source, s.edition, s.base_spell_id,
       s.source_url, s.imported_at, s.created_at, s.updated_at,
       t.locale, t.name, t.casting_time, t.spell_range, t.material, t.duration,
       t.description, t.higher_levels,
       (SELECT json_group_array(class) FROM
          (SELECT class FROM spell_classes WHERE spell_id = s.id ORDER BY class)) AS classes_json,
       (SELECT json_group_array(locale) FROM
          (SELECT locale FROM spell_translations WHERE spell_id = s.id ORDER BY locale)) AS locales_json
FROM spells s
JOIN spell_translations t ON t.spell_id = s.id AND t.locale = (
  SELECT x.locale FROM spell_translations x
  WHERE x.spell_id = s.id
  ORDER BY x.locale = ?1 DESC, x.locale
  LIMIT 1)
`;

function mapSpell(row: SpellRow): Spell {
  return {
    id: row.id,
    slug: row.slug,
    level: row.level,
    school: row.school,
    ritual: fromSqlBool(row.ritual),
    concentration: fromSqlBool(row.concentration),
    components: {
      verbal: fromSqlBool(row.component_v),
      somatic: fromSqlBool(row.component_s),
      material: fromSqlBool(row.component_m),
    },
    classes: (JSON.parse(row.classes_json) as string[]).filter(isClassId),
    source: row.source,
    edition: row.edition,
    baseSpellId: row.base_spell_id,
    sourceUrl: row.source_url,
    importedAt: row.imported_at,
    locale: row.locale,
    availableLocales: JSON.parse(row.locales_json) as Locale[],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    name: row.name,
    castingTime: row.casting_time,
    range: row.spell_range,
    material: row.material,
    duration: row.duration,
    description: row.description,
    higherLevels: row.higher_levels,
  };
}

function toSummary(spell: Spell): SpellSummary {
  const { material: _m, description: _d, higherLevels: _h, ...summary } = spell;
  return summary;
}

// ---------------------------------------------------------------------------
// Low-level writes (callers own the transaction)

function coreParams(core: Omit<SpellCore, 'slug' | 'classes'>): SqlValue[] {
  return [
    core.level,
    core.school,
    toSqlBool(core.ritual),
    toSqlBool(core.concentration),
    toSqlBool(core.components.verbal),
    toSqlBool(core.components.somatic),
    toSqlBool(core.components.material),
  ];
}

async function replaceClasses(db: SqlDatabase, spellId: number, classes: readonly ClassId[]): Promise<void> {
  await db.runAsync('DELETE FROM spell_classes WHERE spell_id = ?', [spellId]);
  for (const c of new Set(classes)) {
    await db.runAsync('INSERT INTO spell_classes (spell_id, class) VALUES (?, ?)', [spellId, c]);
  }
}

async function writeTranslation(
  db: SqlDatabase,
  spellId: number,
  locale: Locale,
  text: SpellText,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO spell_translations
       (spell_id, locale, name, casting_time, spell_range, material, duration, description, higher_levels)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (spell_id, locale) DO UPDATE SET
       name = excluded.name,
       casting_time = excluded.casting_time,
       spell_range = excluded.spell_range,
       material = excluded.material,
       duration = excluded.duration,
       description = excluded.description,
       higher_levels = excluded.higher_levels`,
    [
      spellId,
      locale,
      text.name,
      text.castingTime,
      text.range,
      text.material,
      text.duration,
      text.description,
      text.higherLevels,
    ],
  );
}

async function writeTranslations(
  db: SqlDatabase,
  spellId: number,
  translations: SpellTranslations,
): Promise<void> {
  for (const locale of LOCALES) {
    const text = translations[locale];
    if (text) await writeTranslation(db, spellId, locale, text);
  }
}

async function touchSpell(db: SqlDatabase, spellId: number): Promise<void> {
  await db.runAsync("UPDATE spells SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", [
    spellId,
  ]);
}

async function findSpellRef(
  db: SqlDatabase,
  where: 'id' | 'slug',
  value: number | string,
): Promise<{ id: number; slug: string; source: SpellSource; edition: SpellEdition } | null> {
  return db.getFirstAsync(`SELECT id, slug, source, edition FROM spells WHERE ${where} = ?`, [value]);
}

/** Throws unless the spell exists and is editable (custom or imported). */
async function requireEditableSpell(db: SqlDatabase, spellId: number): Promise<void> {
  const ref = await findSpellRef(db, 'id', spellId);
  if (!ref) throw notFound('Spell', spellId);
  if (ref.source === 'srd') {
    throw new DataError('srd_read_only', `SRD spell ${ref.slug} cannot be modified; copy it first`);
  }
}

// ---------------------------------------------------------------------------
// SRD import

/**
 * Inserts or refreshes SRD spells, matched by slug, in one transaction.
 * Idempotent: running it twice with the same data gives the same database.
 * Classes are replaced; translations given here are upserted, others are kept.
 * User spells cannot collide: their slugs carry a prefix that SRD slugs may not use.
 */
export async function upsertSrdSpells(
  db: SqlDatabase,
  items: readonly SrdSpellInput[],
): Promise<ImportResult> {
  for (const item of items) {
    const edition = item.edition ?? '2024';
    assertEdition(edition);
    assertSrdSlug(item.slug, edition);
    assertCore(item);
    for (const text of Object.values(item.translations ?? {})) assertText(text);
  }
  const result: ImportResult = { inserted: 0, updated: 0 };
  await transaction(db, async () => {
    for (const item of items) {
      const edition = item.edition ?? '2024';
      const existing = await findSpellRef(db, 'slug', item.slug);
      let spellId: number;
      if (!existing) {
        const run = await db.runAsync(
          `INSERT INTO spells
             (slug, level, school, ritual, concentration, component_v, component_s, component_m, source, edition)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'srd', ?)`,
          [item.slug, ...coreParams(item), edition],
        );
        spellId = run.lastInsertRowId;
        result.inserted += 1;
      } else {
        if (existing.source !== 'srd') {
          // Unreachable with schema v1's slug CHECK; kept as a guard for user data.
          throw new DataError('srd_read_only', `Slug ${item.slug} belongs to a ${existing.source} spell`);
        }
        if (existing.edition !== edition) {
          // Unreachable with the slug rule above and schema v5; an SRD row never changes edition.
          throw invalid(`SRD spell ${item.slug} is ${existing.edition} in the database, ${edition} in the data`);
        }
        spellId = existing.id;
        await db.runAsync(
          `UPDATE spells SET level = ?, school = ?, ritual = ?, concentration = ?,
             component_v = ?, component_s = ?, component_m = ?,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`,
          [...coreParams(item), spellId],
        );
        result.updated += 1;
      }
      await replaceClasses(db, spellId, item.classes);
      await writeTranslations(db, spellId, item.translations ?? {});
    }
  });
  return result;
}

// ---------------------------------------------------------------------------
// Reads

export async function getSpell(db: SqlDatabase, id: number, locale: Locale): Promise<Spell | null> {
  const row = await db.getFirstAsync<SpellRow>(`${SELECT_SPELL} WHERE s.id = ?2`, [locale, id]);
  return row ? mapSpell(row) : null;
}

export async function getSpellBySlug(db: SqlDatabase, slug: string, locale: Locale): Promise<Spell | null> {
  const row = await db.getFirstAsync<SpellRow>(`${SELECT_SPELL} WHERE s.slug = ?2`, [locale, slug]);
  return row ? mapSpell(row) : null;
}

/**
 * The same SRD spell in the other edition (2014 for a 2024 SRD spell and the reverse), or null when it only
 * exists in one edition. Only meaningful for SRD spells: imported and custom spells have no counterpart here.
 */
export async function findSrdCounterpart(
  db: SqlDatabase,
  slug: string,
): Promise<{ id: number; slug: string; edition: SpellEdition } | null> {
  const ref = await findSpellRef(db, 'slug', srdCounterpartSlug(slug));
  return ref && ref.source === 'srd' ? { id: ref.id, slug: ref.slug, edition: ref.edition } : null;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Spells sorted by level then name, text in `filter.locale` with fallback. */
export async function listSpells(db: SqlDatabase, filter: SpellFilter): Promise<SpellSummary[]> {
  const where: string[] = [];
  const params: SqlValue[] = [filter.locale];
  const param = (value: SqlValue): string => {
    params.push(value);
    return `?${params.length}`;
  };
  if (filter.level !== undefined) where.push(`s.level = ${param(filter.level)}`);
  if (filter.school !== undefined) where.push(`s.school = ${param(filter.school)}`);
  if (filter.source !== undefined) where.push(`s.source = ${param(filter.source)}`);
  if (filter.edition !== undefined) where.push(`s.edition = ${param(filter.edition)}`);
  if (filter.classId !== undefined) {
    where.push(
      `EXISTS (SELECT 1 FROM spell_classes c WHERE c.spell_id = s.id AND c.class = ${param(filter.classId)})`,
    );
  }
  for (const [column, values] of [['id', filter.ids], ['slug', filter.slugs]] as const) {
    if (values === undefined) continue;
    if (values.length === 0) return [];
    where.push(`s.${column} IN (${values.map((value) => param(value)).join(', ')})`);
  }
  const search = filter.search?.trim();
  if (search) {
    where.push(
      `EXISTS (SELECT 1 FROM spell_translations y WHERE y.spell_id = s.id
               AND y.name LIKE ${param(`%${escapeLike(search)}%`)} ESCAPE '\\')`,
    );
  }
  const sql = `${SELECT_SPELL} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY s.level, t.name COLLATE NOCASE, s.id`;
  const rows = await db.getAllAsync<SpellRow>(sql, params);
  return rows.map((row) => toSummary(mapSpell(row)));
}

// ---------------------------------------------------------------------------
// User spells: custom and imported (SRD rows are read-only)

async function uniqueUserSlug(
  db: SqlDatabase,
  source: EditableSpellSource,
  edition: SpellEdition,
  base: string,
): Promise<string> {
  const prefix = source === 'imported' ? `${SLUG_PREFIXES.imported}${edition}-` : SLUG_PREFIXES[source];
  const stem = `${prefix}${slugify(base.startsWith(prefix) ? base.slice(prefix.length) : base) || 'spell'}`;
  let slug = stem;
  for (let n = 2; await findSpellRef(db, 'slug', slug); n += 1) slug = `${stem}-${n}`;
  return slug;
}

function firstText(translations: SpellTranslations): SpellText | undefined {
  return translations.en ?? translations.fr;
}

interface UserSpellMeta {
  source: EditableSpellSource;
  edition: SpellEdition;
  baseSpellId: number | null;
  slugBase: string;
  sourceUrl?: string | null;
}

async function insertUserSpell(
  db: SqlDatabase,
  input: CustomSpellInput,
  meta: UserSpellMeta,
): Promise<number> {
  assertEdition(meta.edition);
  const slug = await uniqueUserSlug(db, meta.source, meta.edition, meta.slugBase);
  if (meta.baseSpellId != null) {
    const base = await findSpellRef(db, 'id', meta.baseSpellId);
    if (!base) throw notFound('Spell', meta.baseSpellId);
  }
  const imported = meta.source === 'imported';
  const run = await db.runAsync(
    `INSERT INTO spells
       (slug, level, school, ritual, concentration, component_v, component_s, component_m,
        source, edition, base_spell_id, source_url, imported_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
       CASE WHEN ? THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END)`,
    [
      slug,
      ...coreParams(input),
      meta.source,
      meta.edition,
      meta.baseSpellId,
      imported ? (meta.sourceUrl ?? null) : null,
      toSqlBool(imported),
    ],
  );
  await replaceClasses(db, run.lastInsertRowId, input.classes);
  await writeTranslations(db, run.lastInsertRowId, input.translations);
  return run.lastInsertRowId;
}

function assertUserInput(input: CustomSpellInput): SpellText {
  assertCore(input);
  const first = firstText(input.translations);
  if (!first) throw invalid('A user spell needs at least one translation');
  Object.values(input.translations).forEach(assertText);
  return first;
}

/** Creates a homebrew spell. At least one locale is required. Returns its id. */
export async function createCustomSpell(db: SqlDatabase, input: CustomSpellInput): Promise<number> {
  const first = assertUserInput(input);
  let id = 0;
  await transaction(db, async () => {
    id = await insertUserSpell(db, input, {
      source: 'custom',
      edition: input.edition ?? '2024',
      baseSpellId: input.baseSpellId ?? null,
      slugBase: first.name,
    });
  });
  return id;
}

/**
 * Stores a spell the user imported from an external site. It gets an
 * `imported-<edition>-` slug (never colliding with SRD slugs, and distinct per
 * edition), `importedAt` = now, and is editable like a custom spell.
 * Returns its id.
 */
export async function createImportedSpell(db: SqlDatabase, input: ImportedSpellInput): Promise<number> {
  const first = assertUserInput(input);
  let id = 0;
  await transaction(db, async () => {
    id = await insertUserSpell(db, input, {
      source: 'imported',
      edition: input.edition,
      baseSpellId: input.baseSpellId ?? null,
      slugBase: input.slugBase ?? first.name,
      sourceUrl: input.sourceUrl,
    });
  });
  return id;
}

/**
 * Copies a spell (all locales and classes) into a new custom spell that the
 * user can edit. A copy of an SRD spell keeps a link to it; a copy of a
 * custom or imported spell keeps the link of the original, if any.
 * Returns the new id.
 */
export async function copySpellAsCustom(db: SqlDatabase, spellId: number): Promise<number> {
  let id = 0;
  await transaction(db, async () => {
    const src = await db.getFirstAsync<SpellRow>(
      `SELECT id, slug, level, school, ritual, concentration, component_v, component_s,
              component_m, source, edition, base_spell_id
       FROM spells WHERE id = ?`,
      [spellId],
    );
    if (!src) throw notFound('Spell', spellId);
    const classes = await db.getAllAsync<{ class: string }>(
      'SELECT class FROM spell_classes WHERE spell_id = ?',
      [spellId],
    );
    const texts = await db.getAllAsync<TranslationRow>(
      `SELECT locale, name, casting_time, spell_range, material, duration, description, higher_levels
       FROM spell_translations WHERE spell_id = ?`,
      [spellId],
    );
    const translations: SpellTranslations = {};
    for (const t of texts) {
      translations[t.locale] = {
        name: t.name,
        castingTime: t.casting_time,
        range: t.spell_range,
        material: t.material,
        duration: t.duration,
        description: t.description,
        higherLevels: t.higher_levels,
      };
    }
    id = await insertUserSpell(
      db,
      {
        level: src.level,
        school: src.school,
        ritual: fromSqlBool(src.ritual),
        concentration: fromSqlBool(src.concentration),
        components: {
          verbal: fromSqlBool(src.component_v),
          somatic: fromSqlBool(src.component_s),
          material: fromSqlBool(src.component_m),
        },
        classes: classes.map((c) => c.class).filter(isClassId),
        translations,
      },
      {
        source: 'custom',
        edition: src.edition,
        baseSpellId: src.source === 'srd' ? src.id : src.base_spell_id,
        slugBase: src.slug.replace(/^(custom-|imported-(2014|2024)-)/, ''),
      },
    );
  });
  return id;
}

export async function updateUserSpell(
  db: SqlDatabase,
  spellId: number,
  patch: UserSpellPatch,
): Promise<void> {
  await transaction(db, async () => {
    await requireEditableSpell(db, spellId);
    const current = await getSpell(db, spellId, 'en');
    if (!current) throw notFound('Spell', spellId);
    const next = { ...current, ...patch, components: { ...current.components, ...patch.components } };
    assertCore(next);
    Object.values(patch.translations ?? {}).forEach(assertText);
    await db.runAsync(
      `UPDATE spells SET level = ?, school = ?, ritual = ?, concentration = ?,
         component_v = ?, component_s = ?, component_m = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
      [...coreParams(next), spellId],
    );
    if (patch.classes) await replaceClasses(db, spellId, patch.classes);
    await writeTranslations(db, spellId, patch.translations ?? {});
  });
}

export async function setUserSpellTranslation(
  db: SqlDatabase,
  spellId: number,
  locale: Locale,
  text: SpellText,
): Promise<void> {
  if (!isLocale(locale)) throw invalid(`Invalid locale: ${locale}`);
  assertText(text);
  await transaction(db, async () => {
    await requireEditableSpell(db, spellId);
    await writeTranslation(db, spellId, locale, text);
    await touchSpell(db, spellId);
  });
}

/** Removes one locale of a custom or imported spell; the last remaining one cannot be removed. */
export async function removeUserSpellTranslation(
  db: SqlDatabase,
  spellId: number,
  locale: Locale,
): Promise<void> {
  await transaction(db, async () => {
    await requireEditableSpell(db, spellId);
    const count = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM spell_translations WHERE spell_id = ? AND locale <> ?',
      [spellId, locale],
    );
    if (!count || count.n === 0) throw invalid('A user spell needs at least one translation');
    await db.runAsync('DELETE FROM spell_translations WHERE spell_id = ? AND locale = ?', [spellId, locale]);
    await touchSpell(db, spellId);
  });
}

/** Deletes a custom or imported spell. Refused while a character still has it. */
export async function deleteUserSpell(db: SqlDatabase, spellId: number): Promise<void> {
  await transaction(db, async () => {
    await requireEditableSpell(db, spellId);
    const used = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM character_spells WHERE spell_id = ?',
      [spellId],
    );
    if (used && used.n > 0) {
      throw new DataError('spell_in_use', `Spell ${spellId} is used by ${used.n} character spell(s)`);
    }
    await db.runAsync('DELETE FROM spells WHERE id = ?', [spellId]);
  });
}
