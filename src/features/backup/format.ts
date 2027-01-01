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
  type BackupCharacter,
  type BackupClass,
  type BackupCounts,
  type BackupData,
  type BackupOrigin,
  type BackupSpell,
  type ColumnSpec,
  type Row,
  type TableSpec,
} from '../../db/backup';
import { latestSchemaVersion } from '../../db/migrate';
import { customRefId, isValidOriginRef, srdOptionParent } from '../../db/originRefs';
import { customClassNumber, isClassId } from '../../rules/classes';
import { LOCALE_PREFERENCES, type LocalePreference } from '../../i18n/locale';
import { NON_SRD_CHOICES, type NonSrdChoice } from '../origins/nonSrd';
import { PLAY_EFFECTS, type PlayEffects } from '../play/logic';
import { GRIMOIRE_EDITIONS, type GrimoireEdition } from '../spells/edition';
import { THEME_IDS, type ThemeId } from '../../theme/themes';

export const BACKUP_FORMAT = 'lorekeeper-backup';
/** Version of the envelope. The rows follow `schemaVersion`. */
export const BACKUP_FORMAT_VERSION = 1;
/** Schema of the first version of the app that could write a backup. */
export const FIRST_BACKUP_SCHEMA = 6;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

export interface BackupSettings {
  locale?: LocalePreference;
  grimoireEdition?: GrimoireEdition;
  theme?: ThemeId;
  playEffects?: PlayEffects;
  nonSrd?: NonSrdChoice;
}

export interface Backup {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  counts: BackupCounts;
  settings: BackupSettings;
  data: BackupData;
}

export type BackupErrorCode =
  | 'tooLarge'
  /** Not JSON: another file, or one that was cut. */
  | 'unreadable'
  | 'notBackup'
  /** Written by a newer version of the app. */
  | 'tooNew'
  /** A backup, but with something the app would never write. */
  | 'invalid'
  | 'folderRefused'
  | 'diskFull'
  | 'writeFailed'
  /** The safety copy could not be written: nothing was replaced. */
  | 'rescueFailed';

/** The message is for the console, never for the screen. */
export class BackupError extends Error {
  readonly code: BackupErrorCode;

  constructor(code: BackupErrorCode, message: string) {
    super(message);
    this.name = 'BackupError';
    this.code = code;
  }
}

export function makeBackup(
  data: BackupData,
  meta: { exportedAt: string; appVersion: string; schemaVersion?: number; settings?: BackupSettings },
): Backup {
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: meta.schemaVersion ?? latestSchemaVersion(),
    exportedAt: meta.exportedAt,
    appVersion: meta.appVersion,
    counts: countsOf(data),
    settings: meta.settings ?? {},
    data,
  };
}

export const countsOf = (data: BackupData): BackupCounts => ({
  characters: data.characters.length,
  customClasses: data.customClasses.length,
  customOrigins: data.customOrigins.length,
  spells: data.spells.length,
});

/**
 * Steps that bring the raw `data` of an older file to the next schema: `BACKUP_STEPS[6]` turns schema 6 into
 * schema 7. Pure, and run before the validation, which only knows the current schema. A new SQLite migration
 * needs its step here, even one that changes nothing (a test checks it).
 */
export type BackupStep = (data: unknown) => unknown;
export const BACKUP_STEPS: Readonly<Record<number, BackupStep>> = {
  // Schema 7 only adds `character_drafts`, which a backup leaves out (see EXCLUDED_TABLES).
  6: (data) => data,
  // Schema 8 adds `character_resources` to every character: none before.
  7: (data) => {
    const characters = (data as { characters?: unknown } | null)?.characters;
    if (!Array.isArray(characters)) return data;
    return {
      ...(data as object),
      characters: characters.map((c: { children?: object }) =>
        c && typeof c.children === 'object' && c.children !== null ? { ...c, children: { character_resources: [], ...c.children } } : c,
      ),
    };
  },
  // Schema 9 adds columns with a default to three tables.
  8: (data) => {
    const { characters, customOrigins } = (data ?? {}) as { characters?: unknown; customOrigins?: unknown };
    if (!Array.isArray(characters) || !Array.isArray(customOrigins)) return data;
    const withRow = (item: { row?: object }, defaults: object) => (item?.row ? { ...item, row: { ...defaults, ...item.row } } : item);
    return {
      ...(data as object),
      customOrigins: customOrigins.map((o) => withRow(o, { features: '[]', skills: '[]' })),
      characters: characters.map((c) => {
        const next = withRow(c, { pinned_features: '[]' }) as { children?: { character_features?: unknown } };
        const features = next?.children?.character_features;
        if (!Array.isArray(features)) return next;
        const defaults = { pinned: 0, resource_id: null, resource_cost: null };
        return { ...next, children: { ...next.children, character_features: features.map((f: object) => ({ ...defaults, ...f })) } };
      }),
    };
  },
  // Schema 10 adds the user's own classes: none before.
  9: (data) => (typeof data === 'object' && data !== null && !Array.isArray(data) ? { customClasses: [], ...data } : data),
  // Schema 11 adds a column to the attacks: all typed by hand before.
  10: (data) => {
    const characters = (data as { characters?: unknown } | null)?.characters;
    if (!Array.isArray(characters)) return data;
    return {
      ...(data as object),
      characters: characters.map((c: { children?: { character_attacks?: unknown } }) => {
        const attacks = c?.children?.character_attacks;
        if (!Array.isArray(attacks)) return c;
        return { ...c, children: { ...c.children, character_attacks: attacks.map((a: object) => ({ build: 'null', ...a })) } };
      }),
    };
  },
  // Schema 12 adds a column to the characters: no Metamagic option known before.
  11: (data) => {
    const characters = (data as { characters?: unknown } | null)?.characters;
    if (!Array.isArray(characters)) return data;
    return {
      ...(data as object),
      characters: characters.map((c: { row?: object }) => (c?.row ? { ...c, row: { metamagic: '[]', ...c.row } } : c)),
    };
  },
  // Schema 13 adds two columns to the user's own classes: neither defense nor resource before.
  12: (data) => {
    const classes = (data as { customClasses?: unknown } | null)?.customClasses;
    if (!Array.isArray(classes)) return data;
    return {
      ...(data as object),
      customClasses: classes.map((c: { row?: object }) => (c?.row ? { ...c, row: { unarmored_defense: 'null', resource: 'null', ...c.row } } : c)),
    };
  },
  // Schema 14 adds the spell slots of the user's own classes: those of their progression before.
  13: (data) => {
    const classes = (data as { customClasses?: unknown } | null)?.customClasses;
    if (!Array.isArray(classes)) return data;
    return {
      ...(data as object),
      customClasses: classes.map((c: { row?: object }) => (c?.row ? { ...c, row: { spell_slots: 'null', ...c.row } } : c)),
    };
  },
  // Schema 15 adds the spells and the spellcasting of the user's own subclasses: neither before.
  14: (data) => {
    const origins = (data as { customOrigins?: unknown } | null)?.customOrigins;
    if (!Array.isArray(origins)) return data;
    return {
      ...(data as object),
      customOrigins: origins.map((o: { row?: object }) => (o?.row ? { ...o, row: { spells: '[]', spellcasting: 'null', ...o.row } } : o)),
    };
  },
  // Schema 16 adds the animal a druid is now: everyone was in their normal form.
  15: (data) => {
    const characters = (data as { characters?: unknown } | null)?.characters;
    if (!Array.isArray(characters)) return data;
    return {
      ...(data as object),
      characters: characters.map((c: { row?: object }) => (c?.row ? { ...c, row: { wild_shape: 'null', ...c.row } } : c)),
    };
  },
  // Schema 17 adds a column to the features of a character: no bonus to the attacks before.
  16: (data) => {
    const characters = (data as { characters?: unknown } | null)?.characters;
    if (!Array.isArray(characters)) return data;
    return {
      ...(data as object),
      characters: characters.map((c: { children?: { character_features?: unknown } }) => {
        const features = c?.children?.character_features;
        if (!Array.isArray(features)) return c;
        return { ...c, children: { ...c.children, character_features: features.map((f: object) => ({ bonus: 'null', ...f })) } };
      }),
    };
  },
  // Schema 18 adds what a character wears and the ability increases of the user's own species: none before.
  17: (data) => {
    const { characters, customOrigins } = (data ?? {}) as { characters?: unknown; customOrigins?: unknown };
    if (!Array.isArray(characters) || !Array.isArray(customOrigins)) return data;
    const withRow = (item: { row?: object }, defaults: object) => (item?.row ? { ...item, row: { ...defaults, ...item.row } } : item);
    return {
      ...(data as object),
      characters: characters.map((c) => withRow(c, { defenses: 'null' })),
      customOrigins: customOrigins.map((o) => withRow(o, { ability_bonuses: '{}' })),
    };
  },
};

export function upgradeData(
  data: unknown,
  from: number,
  to: number = latestSchemaVersion(),
  steps: Readonly<Record<number, BackupStep>> = BACKUP_STEPS,
): unknown {
  if (from > to) throw new BackupError('tooNew', `Schema ${from} is newer than this app (${to})`);
  let current = data;
  for (let version = from; version < to; version += 1) {
    const step = Object.hasOwn(steps, version) ? steps[version] : undefined;
    if (!step) throw new BackupError('invalid', `No step from schema ${version}`);
    try {
      current = step(current);
    } catch (e) {
      throw new BackupError('invalid', `Step from schema ${version}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return current;
}

// ---------------------------------------------------------------------------
// Validation: everything is checked and rebuilt from the known keys before anything is written.

/** Far above what a user can own, far below what could freeze the app. */
const MAX_ROWS = 5_000;
const MAX_TEXT = 1_000_000;
const TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function bad(path: string, why: string): BackupError {
  return new BackupError('invalid', `${path}: ${why}`);
}

type Plain = Record<string, unknown>;

function object(value: unknown, path: string): Plain {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw bad(path, 'not an object');
  return value as Plain;
}

/** An own property only: `__proto__`, `constructor`… are never read from the prototype. */
const get = (source: Plain, key: string): unknown => (Object.hasOwn(source, key) ? source[key] : undefined);

function list<T>(value: unknown, path: string, read: (item: unknown, path: string) => T): T[] {
  if (!Array.isArray(value)) throw bad(path, 'not a list');
  if (value.length > MAX_ROWS) throw bad(path, `${value.length} entries`);
  return value.map((item, i) => read(item, `${path}[${i}]`));
}

function integer(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw bad(path, `not an integer between ${min} and ${max}`);
  }
  return value;
}

function string(value: unknown, path: string): string {
  if (typeof value !== 'string') throw bad(path, 'not a text');
  if (value.length > MAX_TEXT) throw bad(path, 'text too long');
  if (value.includes('\0')) throw bad(path, 'forbidden character');
  return value;
}

function slug(value: unknown, path: string): string {
  const text = string(value, path);
  if (!SLUG_RE.test(text)) throw bad(path, 'not a slug');
  return text;
}

function time(value: unknown, path: string): string {
  const text = string(value, path);
  if (!TIME_RE.test(text) || Number.isNaN(Date.parse(text))) throw bad(path, 'not a date');
  return text;
}

/** `trim()` of SQL: spaces only. */
const isFilled = (value: unknown) => typeof value === 'string' && /[^ ]/.test(value);

function cell(value: unknown, spec: ColumnSpec, path: string): Row[string] {
  if (value === null && 'nullable' in spec && spec.nullable) return null;
  switch (spec.type) {
    case 'int': {
      const found = integer(value, path, spec.min, spec.max);
      if (spec.among && !spec.among.includes(found)) throw bad(path, 'unknown value');
      return found;
    }
    case 'text': {
      const text = string(value, path);
      if (spec.filled && !isFilled(text)) throw bad(path, 'empty');
      return text;
    }
    case 'enum':
      if (typeof value !== 'string' || !spec.values.includes(value)) throw bad(path, 'unknown value');
      return value;
    case 'class':
      if (typeof value !== 'string' || !(isClassId(value) || (spec.empty && value === ''))) throw bad(path, 'unknown class');
      return value;
    case 'time':
      return time(value, path);
    case 'ref': {
      const text = string(value, path);
      if (!isValidOriginRef(text, spec.slot)) throw bad(path, 'not a reference');
      return text;
    }
    case 'json': {
      const text = string(value, path);
      if (!spec.check(text)) throw bad(path, 'not the expected list');
      return text;
    }
    case 'slug':
      return slug(value, path);
    case 'url': {
      const text = string(value, path);
      if (!/^https?:\/\//i.test(text)) throw bad(path, 'not a web address');
      return text;
    }
  }
}

function row(value: unknown, spec: TableSpec, path: string): Row {
  const source = object(value, path);
  return Object.fromEntries(
    Object.entries(spec.columns).map(([column, columnSpec]) => [column, cell(get(source, column), columnSpec, `${path}.${column}`)]),
  );
}

function unique(keys: readonly (string | number)[], path: string): void {
  if (new Set(keys).size !== keys.length) throw bad(path, 'listed twice');
}

function rows(value: unknown, spec: TableSpec, path: string, read = (item: unknown, at: string) => row(item, spec, at)): Row[] {
  const result = list(value, path, read);
  if (spec.key) unique(result.map(spec.key), path);
  return result;
}

function customClass(value: unknown, path: string): BackupClass {
  const source = object(value, path);
  const id = integer(get(source, 'id'), `${path}.id`, 1, Number.MAX_SAFE_INTEGER);
  const r = row(get(source, 'row'), CUSTOM_CLASSES, `${path}.row`);
  if (!isFilled(r.name_fr) && !isFilled(r.name_en)) throw bad(path, 'no name');
  if ((r.progression === 'none') !== (r.spell_ability === null)) throw bad(path, 'an ability goes with spellcasting');
  return { id, row: r };
}

function customOrigin(value: unknown, path: string): BackupOrigin {
  const source = object(value, path);
  const id = integer(get(source, 'id'), `${path}.id`, 1, Number.MAX_SAFE_INTEGER);
  const r = row(get(source, 'row'), CUSTOM_ORIGINS, `${path}.row`);
  if (!isFilled(r.name_fr) && !isFilled(r.name_en)) throw bad(path, 'no name');
  if ((r.kind === 'subclass') !== (r.class_id !== null)) throw bad(path, 'a class goes with a subclass');
  if ((r.kind === 'species_option') !== (r.parent_ref !== null)) throw bad(path, 'a parent goes with a species option');
  return { id, row: r };
}

function spell(value: unknown, path: string): BackupSpell {
  const source = object(value, path);
  const r = row(get(source, 'row'), SPELLS, `${path}.row`);
  const imported = r.source === 'imported';
  if (!String(r.slug).startsWith(imported ? 'imported-' : 'custom-')) throw bad(path, 'slug of another source');
  if (imported !== (r.imported_at !== null)) throw bad(path, 'import date of another source');
  if (!imported && r.source_url !== null) throw bad(path, 'address of another source');
  const base = get(source, 'base');
  return {
    row: r,
    base: base === null ? null : slug(base, `${path}.base`),
    classes: rows(get(source, 'classes'), SPELL_CLASSES, `${path}.classes`),
    translations: rows(get(source, 'translations'), SPELL_TRANSLATIONS, `${path}.translations`),
  };
}

function character(value: unknown, path: string): BackupCharacter {
  const source = object(value, path);
  const id = integer(get(source, 'id'), `${path}.id`, 1, Number.MAX_SAFE_INTEGER);
  const r = row(get(source, 'row'), CHARACTERS, `${path}.row`);
  const tables = object(get(source, 'children'), `${path}.children`);
  const children = Object.fromEntries(
    CHILD_TABLES.map((table) => {
      const spec = childSpec(table);
      const at = `${path}.children.${table}`;
      const read =
        table === 'character_spells'
          ? (item: unknown, p: string) => ({ ...row(item, spec, p), spell: slug(get(object(item, p), 'spell'), `${p}.spell`) })
          : undefined;
      return [table, rows(get(tables, table), spec, at, read)];
    }),
  ) as BackupCharacter['children'];
  if (children.character_classes.reduce((sum, c) => sum + Number(c.level), 0) > 20) throw bad(path, 'level above 20');
  for (const f of children.character_features) {
    if (f.max_uses === null && (f.uses_spent !== 0 || f.recovery !== null)) throw bad(path, 'uses of a feature without uses');
    if ((f.resource_id === null) !== (f.resource_cost === null)) throw bad(path, 'a cost goes with a resource');
  }
  for (const o of children.character_original_texts) {
    if ((o.field === 'subclass') !== (o.class_id !== '')) throw bad(path, 'a class goes with a subclass text');
  }
  return { id, row: r, children };
}

/** What the foreign keys and the triggers of migrations 006 and 010 would refuse. */
function checkReferences(data: BackupData): void {
  unique(data.customClasses.map((c) => c.id), 'customClasses');
  unique(data.customOrigins.map((o) => o.id), 'customOrigins');
  unique(data.characters.map((c) => c.id), 'characters');
  unique(data.spells.map((s) => String(s.row.slug)), 'spells');
  const origins = new Map(data.customOrigins.map((o) => [o.id, o.row]));
  const classIds = new Set(data.customClasses.map((c) => c.id));
  const checkClass = (value: Row[string], path: string) => {
    const id = customClassNumber(String(value));
    if (id !== null && !classIds.has(id)) throw bad(path, `no class ${id} in the file`);
  };
  const slugs = new Set(data.spells.map((s) => String(s.row.slug)));

  /** The option a custom ref names, null for an SRD ref or none. */
  const option = (ref: Row[string], kind: string, path: string): Row | null => {
    const id = customRefId(ref as string | null);
    if (id === null) return null;
    const found = origins.get(id);
    if (!found || found.kind !== kind) throw bad(path, `no ${kind} ${id} in the file`);
    return found;
  };
  // An SRD slug may be unknown to this app (reported, see withoutUnknownSpells); a user spell must be in the file.
  const checkSpell = (name: string, path: string) => {
    if (isUserSlug(name) && !slugs.has(name)) throw bad(path, 'spell not in the file');
  };

  for (const { id, row: r } of data.customOrigins) {
    option(r.parent_ref, 'species', `customOrigins ${id}`);
    checkClass(r.class_id, `customOrigins ${id}`);
  }
  for (const s of data.spells) {
    if (s.base !== null) checkSpell(s.base, `spell ${s.row.slug}`);
    for (const c of s.classes) checkClass(c.class, `spell ${s.row.slug}`);
  }
  for (const { id, row: r, children } of data.characters) {
    const path = `character ${id}`;
    option(r.species_ref, 'species', path);
    option(r.background_ref, 'background', path);
    if (r.species_option_ref !== null) {
      const custom = option(r.species_option_ref, 'species_option', path);
      const parent = custom ? custom.parent_ref : srdOptionParent(r.species_option_ref as string);
      if (parent !== r.species_ref) throw bad(path, 'option of another species');
    }
    for (const c of children.character_classes) {
      checkClass(c.class, path);
      const subclass = option(c.subclass_ref, 'subclass', path);
      if (subclass && subclass.class_id !== c.class) throw bad(path, 'subclass of another class');
    }
    for (const s of children.character_spells) {
      checkSpell(String(s.spell), path);
      checkClass(s.source_class, path);
    }
  }
}

function settings(value: unknown): BackupSettings {
  const source = object(value, 'settings');
  const choice = <T extends string>(key: string, values: readonly T[]): T | undefined => {
    const found = get(source, key);
    if (found === undefined) return undefined;
    if (!(values as readonly unknown[]).includes(found)) throw bad(`settings.${key}`, 'unknown value');
    return found as T;
  };
  const locale = choice<LocalePreference>('locale', LOCALE_PREFERENCES);
  const grimoireEdition = choice<GrimoireEdition>('grimoireEdition', GRIMOIRE_EDITIONS);
  // A preset this version does not have is ignored: a colour never makes a backup unreadable.
  const stored = get(source, 'theme');
  const theme = THEME_IDS.find((id) => id === stored);
  const playEffects = PLAY_EFFECTS.find((value) => value === get(source, 'playEffects'));
  const nonSrd = NON_SRD_CHOICES.find((value) => value === get(source, 'nonSrd'));
  return {
    ...(locale ? { locale } : {}),
    ...(grimoireEdition ? { grimoireEdition } : {}),
    ...(theme ? { theme } : {}),
    ...(playEffects ? { playEffects } : {}),
    ...(nonSrd ? { nonSrd } : {}),
  };
}

/** UTF-8 size of a text. */
function byteLength(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/** Reads and fully checks a backup; throws a `BackupError`. Keys it does not know are dropped. */
export function parseBackup(text: string): Backup {
  if (text.length > MAX_BACKUP_BYTES || byteLength(text) > MAX_BACKUP_BYTES) throw new BackupError('tooLarge', 'File too large');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new BackupError('unreadable', e instanceof Error ? e.message : String(e));
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) throw new BackupError('notBackup', 'Not an object');
  const source = json as Plain;
  if (get(source, 'format') !== BACKUP_FORMAT) throw new BackupError('notBackup', 'Not a Lorekeeper backup');
  const formatVersion = integer(get(source, 'formatVersion'), 'formatVersion', 1, Number.MAX_SAFE_INTEGER);
  if (formatVersion > BACKUP_FORMAT_VERSION) throw new BackupError('tooNew', `Format ${formatVersion}`);
  const schemaVersion = integer(get(source, 'schemaVersion'), 'schemaVersion', FIRST_BACKUP_SCHEMA, Number.MAX_SAFE_INTEGER);

  const raw = object(upgradeData(get(source, 'data'), schemaVersion), 'data');
  const data: BackupData = {
    customClasses: list(get(raw, 'customClasses'), 'customClasses', customClass),
    customOrigins: list(get(raw, 'customOrigins'), 'customOrigins', customOrigin),
    spells: list(get(raw, 'spells'), 'spells', spell),
    characters: list(get(raw, 'characters'), 'characters', character),
  };
  checkReferences(data);

  const announced = object(get(source, 'counts'), 'counts');
  const counts = countsOf(data);
  for (const key of ['characters', 'customClasses', 'customOrigins', 'spells'] as const) {
    // A file older than schema 10 does not count the classes it cannot have.
    const expected = key === 'customClasses' && schemaVersion < 10 ? 0 : get(announced, key);
    if (expected !== counts[key]) throw bad(`counts.${key}`, 'does not match the content');
  }
  return {
    format: BACKUP_FORMAT,
    formatVersion,
    schemaVersion,
    exportedAt: time(get(source, 'exportedAt'), 'exportedAt'),
    appVersion: string(get(source, 'appVersion'), 'appVersion').slice(0, 40),
    counts,
    settings: settings(get(source, 'settings')),
    data,
  };
}

/** The bytes of a picked file: UTF-8 only. */
export function parseBackupBytes(bytes: Uint8Array): Backup {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (e) {
    throw new BackupError('unreadable', e instanceof Error ? e.message : String(e));
  }
  return parseBackup(text);
}
