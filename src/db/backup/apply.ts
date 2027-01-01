import { customClassId, customClassNumber } from '../../rules/classes';
import { loadCustomClasses } from '../customClasses';
import { loadCustomSubclasses, remapSubclassColumns } from '../customOrigins';
import { DataError } from '../errors';
import { isFeatureKey, remapFeatureKey, remapFeatureKeys } from '../featureKeys';
import { customOriginRef, customRefId } from '../originRefs';
import { transaction, type SqlDatabase, type SqlValue } from '../types';
import { matchUserData, withoutUnknownSpells, type MissingSpell } from './compare';
import { readBackupData, readSrdSlugs, type BackupCounts } from './read';
import {
  CHARACTERS,
  CHILD_TABLES,
  CUSTOM_CLASSES,
  CUSTOM_ORIGINS,
  SPELLS,
  SPELL_CLASSES,
  SPELL_TRANSLATIONS,
  childSpec,
  isUserSlug,
  type BackupData,
  type BackupOrigin,
  type Row,
  type TableSpec,
} from './schema';

export type ImportMode =
  /** Adds the characters chosen (ids in the file) and what they miss; nothing already there changes. */
  | { kind: 'add'; characterIds: ReadonlySet<number> }
  /** Removes everything the user owns first. `expected`: what the safety copy holds; anything else is refused. */
  | { kind: 'replace'; expected: BackupData };

export interface ImportResult {
  /** What was written (reused options and spells are not counted). */
  added: BackupCounts;
  missing: MissingSpell[];
}

// A second import would wait in the transaction queue, then fail or duplicate: refuse it at once instead.
let running = false;

/**
 * Writes a validated backup in one transaction: all of it, or the database is as it was. The repositories
 * cannot be used here (each opens its own transaction), so the rows are inserted directly, with the columns
 * of `schema.ts` only; the CHECKs and triggers of the schema still apply.
 *
 * Every id is new. An original text is inserted once, with its new character, and never touched again.
 */
export async function applyBackup(db: SqlDatabase, file: BackupData, mode: ImportMode): Promise<ImportResult> {
  if (running) throw new DataError('invalid_input', 'An import is already running');
  running = true;
  try {
    let result: ImportResult | null = null;
    await transaction(db, async () => {
      const current = await readBackupData(db);
      if (mode.kind === 'replace') {
        if (JSON.stringify(current) !== JSON.stringify(mode.expected)) {
          throw new DataError('invalid_input', 'The data changed since the safety copy');
        }
        await deleteUserData(db);
      }
      const known = withoutUnknownSpells(file, await readSrdSlugs(db));
      const chosen =
        mode.kind === 'replace'
          ? known.data.characters
          : known.data.characters.filter((c) => mode.characterIds.has(c.id));
      const matches = matchUserData(
        known.data,
        mode.kind === 'replace' ? { customClasses: [], customOrigins: [], spells: [], characters: [] } : current,
      );
      const classIds = new Map(matches.classes);
      for (const { id, row } of known.data.customClasses) {
        if (!classIds.has(id)) classIds.set(id, await insert(db, 'custom_classes', CUSTOM_CLASSES, row));
      }
      // Before the options: a subclass names its spells.
      const { findSpell, slugs } = await insertSpells(db, known.data, matches.spells, classIds);
      const originIds = await insertOrigins(db, known.data.customOrigins, matches.origins, classIds, slugs);
      for (const character of chosen) await insertCharacter(db, character, originIds, findSpell, classIds);
      result = {
        added: {
          characters: chosen.length,
          customClasses: known.data.customClasses.length - matches.classes.size,
          customOrigins: known.data.customOrigins.length - matches.origins.size,
          spells: known.data.spells.length - matches.spells.size,
        },
        missing: chosen.flatMap((c) => known.missing.get(c.id) ?? []),
      };
    });
    if (!result) throw new DataError('invalid_input', 'Nothing was imported');
    await loadCustomClasses(db);
    await loadCustomSubclasses(db);
    return result;
  } finally {
    running = false;
  }
}

/** Everything the user owns; SRD spells stay. `sqlite_sequence` stays too: a custom id is never reused. */
async function deleteUserData(db: SqlDatabase): Promise<void> {
  await db.runAsync('DELETE FROM characters', []);
  await db.runAsync("DELETE FROM custom_origins WHERE kind = 'species_option'", []);
  await db.runAsync('DELETE FROM custom_origins', []);
  await db.runAsync("DELETE FROM spells WHERE source <> 'srd'", []);
  await db.runAsync('DELETE FROM custom_classes', []);
}

/** Table, columns and links come from the code; only the values come from the file, as bound parameters. */
async function insert(
  db: SqlDatabase,
  table: string,
  spec: TableSpec,
  row: Row,
  links: Readonly<Record<string, SqlValue>> = {},
): Promise<number> {
  const columns = [...Object.keys(links), ...Object.keys(spec.columns)];
  const values = [...Object.values(links), ...Object.keys(spec.columns).map((column) => row[column])];
  const run = await db.runAsync(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    values,
  );
  return run.lastInsertRowId;
}

async function insertOrigins(
  db: SqlDatabase,
  origins: readonly BackupOrigin[],
  reused: ReadonlyMap<number, number>,
  classes: ReadonlyMap<number, number>,
  slugs: ReadonlyMap<string, string>,
): Promise<Map<number, number>> {
  const ids = new Map(reused);
  // A spell or a class deleted since is left out: its name could be that of another one here.
  const spellOf = (slug: string) => (isUserSlug(slug) ? (slugs.get(slug) ?? null) : slug);
  const classOf = (classId: string) => {
    const id = customClassNumber(classId);
    return id !== null && !classes.has(id) ? null : String(remapClass(classId, classes));
  };
  // A species before its options (trigger custom_origins_parent_insert).
  const options = origins.filter((o) => o.row.kind === 'species_option');
  const others = origins.filter((o) => o.row.kind !== 'species_option');
  for (const origin of [...others, ...options]) {
    if (ids.has(origin.id)) continue;
    const row = {
      ...origin.row,
      parent_ref: remap(origin.row.parent_ref, ids),
      class_id: remapClass(origin.row.class_id, classes),
      ...remapSubclassColumns(origin.row, spellOf, classOf),
    };
    ids.set(origin.id, await insert(db, 'custom_origins', CUSTOM_ORIGINS, row));
  }
  return ids;
}

/** `custom:<id of the file>` → `custom:<id of the database>`; any other value as it is. */
function remap(ref: SqlValue, ids: ReadonlyMap<number, number>): SqlValue {
  const id = customRefId(ref as string | null);
  if (id === null) return ref;
  const next = ids.get(id);
  if (next === undefined) throw new DataError('invalid_input', `Unknown custom option ${id}`);
  return customOriginRef(next);
}

/** `custom-<id of the file>` → `custom-<id of the database>`; any other value as it is. */
function remapClass(value: SqlValue, ids: ReadonlyMap<number, number>): SqlValue {
  const id = customClassNumber(String(value));
  if (id === null) return value;
  const next = ids.get(id);
  if (next === undefined) throw new DataError('invalid_input', `Unknown custom class ${id}`);
  return customClassId(next);
}

async function spellId(db: SqlDatabase, slug: string): Promise<number | null> {
  const row = await db.getFirstAsync<{ id: number }>('SELECT id FROM spells WHERE slug = ?', [slug]);
  return row?.id ?? null;
}

async function freeSlug(db: SqlDatabase, slug: string): Promise<string> {
  let free = slug;
  for (let n = 2; (await spellId(db, free)) !== null; n += 1) free = `${slug}-${n}`;
  return free;
}

/** Ids of every spell the file names, by slug in the file, and the slugs the user's spells have in the database. */
async function insertSpells(
  db: SqlDatabase,
  data: BackupData,
  reused: ReadonlyMap<string, string>,
  classIds: ReadonlyMap<number, number>,
): Promise<{ findSpell: (slug: string) => Promise<number>; slugs: Map<string, string> }> {
  const ids = new Map<string, number>();
  const slugs = new Map(reused);
  const find = async (slug: string): Promise<number> => {
    const id = ids.get(slug) ?? (isUserSlug(slug) ? null : await spellId(db, slug));
    if (id === null) throw new DataError('invalid_input', 'Unknown spell');
    ids.set(slug, id);
    return id;
  };
  for (const { row, classes, translations } of data.spells) {
    const slug = String(row.slug);
    const same = reused.get(slug);
    if (same !== undefined) {
      const id = await spellId(db, same);
      if (id === null) throw new DataError('invalid_input', 'Unknown spell');
      ids.set(slug, id);
      continue;
    }
    const free = await freeSlug(db, slug);
    slugs.set(slug, free);
    const id = await insert(db, 'spells', SPELLS, { ...row, slug: free });
    ids.set(slug, id);
    for (const r of classes) await insert(db, 'spell_classes', SPELL_CLASSES, { class: remapClass(r.class, classIds) }, { spell_id: id });
    for (const r of translations) await insert(db, 'spell_translations', SPELL_TRANSLATIONS, r, { spell_id: id });
  }
  // Last: a base may come after the spell in the file.
  for (const { row, base } of data.spells) {
    if (base === null || reused.has(String(row.slug))) continue;
    await db.runAsync('UPDATE spells SET base_spell_id = ? WHERE id = ?', [await find(base), await find(String(row.slug))]);
  }
  return { findSpell: find, slugs };
}

async function insertCharacter(
  db: SqlDatabase,
  character: BackupData['characters'][number],
  origins: ReadonlyMap<number, number>,
  findSpell: (slug: string) => Promise<number>,
  classes: ReadonlyMap<number, number>,
): Promise<void> {
  const { row, children } = character;
  const nextClass = (classId: string) => {
    const next = classes.get(customClassNumber(classId)!);
    return next === undefined ? undefined : customClassId(next);
  };
  const id = await insert(db, 'characters', CHARACTERS, {
    ...row,
    species_ref: remap(row.species_ref, origins),
    species_option_ref: remap(row.species_option_ref, origins),
    background_ref: remap(row.background_ref, origins),
    pinned_features: remapFeatureKeys(String(row.pinned_features), (id) => origins.get(id), nextClass),
  });
  for (const table of CHILD_TABLES) {
    for (const child of children[table]) {
      const links: Record<string, SqlValue> = { character_id: id };
      let values: Row = child;
      if (table === 'character_classes') {
        values = { ...child, class: remapClass(child.class, classes), subclass_ref: remap(child.subclass_ref, origins) };
      }
      if (table === 'character_spells') {
        links.spell_id = await findSpell(String(child.spell));
        values = { ...child, source_class: remapClass(child.source_class, classes) };
      }
      if (table === 'character_resources' && isFeatureKey(String(child.resource_id))) {
        const key = remapFeatureKey(String(child.resource_id), (id) => origins.get(id), nextClass);
        // Its option was deleted since.
        if (key === null) continue;
        values = { ...child, resource_id: key };
      }
      const points = table === 'character_resources' || table === 'character_features' ? customClassNumber(String(child.resource_id)) : null;
      if (points !== null) {
        // Points of a class of the user, which may have been deleted since.
        const known = classes.has(points);
        if (!known && table === 'character_resources') continue;
        values = { ...child, ...(known ? { resource_id: remapClass(child.resource_id, classes) } : { resource_id: null, resource_cost: null }) };
      }
      if (table === 'character_original_texts') {
        // The text of a class deleted since: nothing can show it again, and its id would name another class here.
        const lost = customClassNumber(String(child.class_id));
        if (lost !== null && !classes.has(lost)) continue;
        values = { ...child, class_id: remapClass(child.class_id, classes) };
      }
      await insert(db, table, childSpec(table), values, links);
    }
  }
}
