import { isClassId, type ClassId } from '../rules/classes';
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

export const ORIGIN_EDITIONS = ['2024', '2014'] as const;

export interface LocalizedPair {
  fr: string;
  en: string;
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
}

/** `kind`, `classId` and `parentRef` never change (a character using the option would no longer fit). */
export interface CustomOriginPatch {
  edition?: OriginEdition | null;
  name?: Partial<LocalizedPair>;
  description?: Partial<LocalizedPair>;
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
  created_at: string;
  updated_at: string;
}

const NOW_SQL = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
const COLUMNS = `id, kind, class_id, parent_ref, edition, name_fr, name_en, description_fr, description_en,
  created_at, updated_at`;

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
  return db.getFirstAsync<CustomOriginRow>(`SELECT ${COLUMNS} FROM custom_origins WHERE id = ?`, [id]);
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
    `SELECT ${COLUMNS} FROM custom_origins ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id`,
    params,
  );
  return rows.map(mapRow);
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
  });
  const created = await getCustomOrigin(db, id);
  if (!created) throw notFound('Custom origin', id);
  return created;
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
  });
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
