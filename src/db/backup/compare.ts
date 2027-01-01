import { customClassId, customClassNumber, isCustomClassId, type ClassId } from '../../rules/classes';
import { remapSubclassColumns } from '../customOrigins';
import { isFeatureKey, remapFeatureKey, remapFeatureKeys } from '../featureKeys';
import { customOriginRef, customRefId } from '../originRefs';
import type { SqlValue } from '../types';
import { isUserSlug, type BackupCharacter, type BackupClass, type BackupData, type BackupOrigin, type BackupSpell, type Row } from './schema';

/** Ids, slugs and dates do not make two things different: the same option on two phones has others. */
function content(row: Row, without: readonly string[] = []): [string, unknown][] {
  return Object.entries(row)
    .filter(([column]) => !['created_at', 'updated_at', ...without].includes(column))
    .sort(([a], [b]) => (a < b ? -1 : 1));
}

const sortedRows = (rows: readonly Row[]) => rows.map((row) => JSON.stringify(content(row))).sort();

const classKey = (cls: BackupClass) => JSON.stringify(content(cls.row));

/** Stands for a class, whose `custom-<id>` means nothing outside its file or database; any other value as it is. */
type ClassOf = (value: SqlValue) => SqlValue;

/** What stands for the classes and the spells an option names; null for one deleted since, which the import leaves out. */
interface Names {
  classOf: ClassOf;
  listOf: (classId: ClassId) => string | null;
  spellOf: (slug: string) => string | null;
}

/** `spells`: by slug of `data`; a spell of the user without one is not in the other database. */
function namesOf(data: BackupData, classOf: ClassOf, spells: ReadonlyMap<string, string>): Names {
  const classIds = new Set(data.customClasses.map((c) => c.id));
  const slugs = new Set(data.spells.map((s) => String(s.row.slug)));
  return {
    classOf,
    listOf: (classId) => (isCustomClassId(classId) && !classIds.has(customClassNumber(classId)!) ? null : String(classOf(classId))),
    spellOf: (slug) => (!isUserSlug(slug) ? slug : slugs.has(slug) ? (spells.get(slug) ?? 'new') : null),
  };
}

const originKey = (origin: BackupOrigin, parent: string | null, { classOf, listOf, spellOf }: Names) =>
  JSON.stringify([
    content({ ...origin.row, class_id: classOf(origin.row.class_id), ...remapSubclassColumns(origin.row, spellOf, listOf) }, ['parent_ref']),
    parent,
  ]);

const spellKey = (spell: BackupSpell, base: string | null, classOf: ClassOf) =>
  JSON.stringify([
    content(spell.row, ['slug', 'imported_at']),
    sortedRows(spell.classes.map((r) => ({ class: classOf(r.class) }))),
    sortedRows(spell.translations),
    base,
  ]);

/** Content of every option, by id of its file or database. */
function originKeys(data: BackupData, names: Names): Map<number, string> {
  const byId = new Map(data.customOrigins.map((o) => [o.id, o]));
  return new Map(
    data.customOrigins.map((origin) => {
      const ref = origin.row.parent_ref as string | null;
      const parent = byId.get(customRefId(ref) ?? -1);
      return [origin.id, originKey(origin, parent ? originKey(parent, null, names) : ref, names)];
    }),
  );
}

/** Content of every user spell, by slug. The base counts by its content, one level deep (a file could loop). */
function spellKeys(data: BackupData, classOf: ClassOf): Map<string, string> {
  const bySlug = new Map(data.spells.map((s) => [String(s.row.slug), s]));
  return new Map(
    data.spells.map((spell) => {
      const base = spell.base === null ? undefined : bySlug.get(spell.base);
      return [String(spell.row.slug), spellKey(spell, base ? spellKey(base, null, classOf) : spell.base, classOf)];
    }),
  );
}

/** What a character is, whatever the ids: two characters with the same fingerprint are the same sheet. */
function fingerprints(data: BackupData): Map<BackupCharacter, string> {
  const classKeys = new Map(data.customClasses.map((c) => [customClassId(c.id) as SqlValue, classKey(c)]));
  const classOf: ClassOf = (value) => classKeys.get(value) ?? value;
  const spells = spellKeys(data, classOf);
  const origins = originKeys(data, namesOf(data, classOf, spells));
  const keyOfUse = (value: SqlValue) =>
    isFeatureKey(String(value)) ? remapFeatureKey(String(value), (id) => origins.get(id), (id) => classKeys.get(id)) : value;
  /** Points of a class deleted since. */
  const noClass = (value: SqlValue) => isCustomClassId(String(value)) && !classKeys.has(value);
  const ref = (value: Row[string]) => origins.get(customRefId(value as string | null) ?? -1) ?? value;
  return new Map(
    data.characters.map((character) => {
      const { row, children } = character;
      const shape = {
        row: content({
          ...row,
          species_ref: ref(row.species_ref),
          species_option_ref: ref(row.species_option_ref),
          background_ref: ref(row.background_ref),
          pinned_features: remapFeatureKeys(String(row.pinned_features), (id) => origins.get(id), (id) => classKeys.get(id)),
        }),
        children: content(
          Object.fromEntries(
            Object.entries(children).map(([table, rows]) => {
              // As the import does: what belongs to a class or an option deleted since is not copied.
              const lost = (r: Row) =>
                (table === 'character_original_texts' && isCustomClassId(String(r.class_id)) && !classKeys.has(r.class_id)) ||
                (table === 'character_resources' && (keyOfUse(r.resource_id) === null || noClass(r.resource_id)));
              const plain = rows.filter((r) => !lost(r)).map((r) => {
                if (table === 'character_classes') return { ...r, class: classOf(r.class), subclass_ref: ref(r.subclass_ref) };
                if (table === 'character_spells') {
                  return { ...r, spell: spells.get(String(r.spell)) ?? r.spell, source_class: classOf(r.source_class) };
                }
                if (table === 'character_resources') return { ...r, resource_id: classOf(keyOfUse(r.resource_id)) };
                if (table === 'character_features') return noClass(r.resource_id) ? { ...r, resource_id: null, resource_cost: null } : { ...r, resource_id: classOf(r.resource_id) };
                if (table === 'character_original_texts') return { ...r, class_id: classOf(r.class_id) };
                return r;
              });
              return [table, JSON.stringify(sortedRows(plain))];
            }),
          ),
        ),
      };
      return [character, JSON.stringify(shape)];
    }),
  );
}

export interface MissingSpell {
  character: string;
  slug: string;
}

/**
 * The file without the SRD spells this app does not know (its SRD data may be older or newer): the rest of
 * the character is kept and each spell left out is reported, by id of character in the file.
 */
export function withoutUnknownSpells(
  data: BackupData,
  srdSlugs: ReadonlySet<string>,
): { data: BackupData; missing: Map<number, MissingSpell[]> } {
  const known = (slug: string) => isUserSlug(slug) || srdSlugs.has(slug);
  const missing = new Map<number, MissingSpell[]>();
  return {
    missing,
    data: {
      customClasses: data.customClasses,
      customOrigins: data.customOrigins,
      spells: data.spells.map((s) => (s.base === null || known(s.base) ? s : { ...s, base: null })),
      characters: data.characters.map((character) => {
        const rows = character.children.character_spells;
        const lost = rows.filter((r) => !known(String(r.spell)));
        if (lost.length === 0) return character;
        missing.set(
          character.id,
          lost.map((r) => ({ character: String(character.row.name), slug: String(r.spell) })),
        );
        return {
          ...character,
          children: { ...character.children, character_spells: rows.filter((r) => known(String(r.spell))) },
        };
      }),
    },
  };
}

export interface Matches {
  /** Id in the file → id of the identical class of the database. */
  classes: Map<number, number>;
  /** Id in the file → id of the identical option of the database. */
  origins: Map<number, number>;
  /** Slug in the file → slug of the identical spell of the database. */
  spells: Map<string, string>;
  /** Ids (in the file) of the characters the database already has. */
  identical: Set<number>;
}

/** Takes one of the values left under a key, `preferred` if it is there. One use each: twins stay twins. */
function take<T>(pool: Map<string, T[]>, key: string, preferred?: T): T | undefined {
  const left = pool.get(key);
  if (!left || left.length === 0) return undefined;
  const index = preferred === undefined ? 0 : Math.max(0, left.indexOf(preferred));
  return left.splice(index, 1)[0];
}

function pool<T>(entries: Iterable<readonly [T, string]>): Map<string, T[]> {
  const result = new Map<string, T[]>();
  for (const [value, key] of entries) result.set(key, [...(result.get(key) ?? []), value]);
  return result;
}

/** What of the file is already in the database, by content. */
export function matchUserData(file: BackupData, current: BackupData): Matches {
  const classes = new Map<number, number>();
  const freeClasses = pool(current.customClasses.map((c) => [c.id, classKey(c)] as const));
  for (const cls of file.customClasses) {
    const id = take(freeClasses, classKey(cls), cls.id);
    if (id !== undefined) classes.set(cls.id, id);
  }
  // The class it is in the database: what belongs to a class that is not there yet is not there either.
  const fileClass: ClassOf = (value) => {
    const id = customClassNumber(String(value));
    if (id === null) return value;
    const reused = classes.get(id);
    return reused === undefined ? 'new' : customClassId(reused);
  };
  const same: ClassOf = (value) => value;

  const spells = new Map<string, string>();
  const freeSpells = pool(spellKeys(current, same));
  for (const [slug, key] of spellKeys(file, fileClass)) {
    const found = take(freeSpells, key, slug);
    if (found !== undefined) spells.set(slug, found);
  }

  const origins = new Map<number, number>();
  const fileNames = namesOf(file, fileClass, spells);
  const names = namesOf(current, same, new Map(current.spells.map((s) => [String(s.row.slug), String(s.row.slug)])));
  // An option of a reused species is the same one only under that species, hence the real refs here.
  const free = pool(current.customOrigins.map((o) => [o.id, originKey(o, o.row.parent_ref as string | null, names)] as const));
  const parentsFirst = [...file.customOrigins].sort(
    (a, b) => Number(a.row.parent_ref !== null) - Number(b.row.parent_ref !== null),
  );
  for (const origin of parentsFirst) {
    let parent = origin.row.parent_ref as string | null;
    const parentId = customRefId(parent);
    if (parentId !== null) {
      const reused = origins.get(parentId);
      if (reused === undefined) continue;
      parent = customOriginRef(reused);
    }
    const id = take(free, originKey(origin, parent, fileNames));
    if (id !== undefined) origins.set(origin.id, id);
  }

  const here = new Set(fingerprints(current).values());
  const identical = new Set<number>();
  for (const [character, print] of fingerprints(file)) if (here.has(print)) identical.add(character.id);
  return { classes, origins, spells, identical };
}
