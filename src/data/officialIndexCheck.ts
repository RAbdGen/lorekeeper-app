import type { OfficialIndexFile } from './officialIndex';
import type { SrdOriginsFile } from './origins';

/**
 * Validation of `official-index.json`. Pure and free of runtime imports of the app, so that
 * `scripts/index/check.ts` (`npm run check:index`) runs it with Node alone, and the tests with Jest.
 *
 * Blocking (`errors`): shape and unknown fields, kinds, editions, slugs; French and English present and not
 * empty everywhere; unique (kind, edition, id) (and species, for an option); parents and classes that exist; no
 * collision with the SRD, by id or by name; aliases that are not empty, not twice the same and, in the
 * place where a name is looked for (kind, edition, species or class), not the name or alias of another entry;
 * digests that point to an entry, unique, with the limits below.
 * Not blocking (`warnings`): a book the app has no name for, an index entry without a digest.
 */

export const INDEX_CHECK_LIMITS = {
  /** Characters of an idea. */
  idea: 220,
  /** Characters of a pro or a con. */
  point: 120,
  minPros: 1,
  maxPros: 3,
  minCons: 1,
  maxCons: 2,
} as const;

const KINDS = ['species', 'species_option', 'background', 'subclass', 'class'] as const;
type Kind = (typeof KINDS)[number];
const EDITIONS = ['2014', '2024'] as const;
type Edition = (typeof EDITIONS)[number];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ENTRY_KEYS = ['kind', 'edition', 'id', 'classId', 'parentId', 'name', 'aliases', 'book'];
/** Longest alias, in characters. */
const MAX_ALIAS = 80;
const DIGEST_KEYS = ['kind', 'edition', 'id', 'classId', 'parentId', 'idea', 'pros', 'cons'];

export interface IndexCheckContext {
  srd: SrdOriginsFile;
  /** The classes of the app (`CLASS_IDS`): the SRD ones. */
  classIds: readonly string[];
  /** Book slugs the app has a name for; any other book is a warning. Omit to skip that check. */
  knownBooks?: readonly string[];
}

export interface IndexCheckResult {
  errors: string[];
  warnings: string[];
  /** The typed file when there is no error, else null. */
  index: OfficialIndexFile | null;
  counts: { entries: number; digests: number; indexDigests: number; srdDigests: number };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The key two names are compared by, as the app compares them (`nameKey` of features/origins/match.ts): no case,
 * accents or apostrophes ("d’illusion" is one word), the words as a set, in any order.
 */
const fold = (value: string): string =>
  [
    ...new Set(
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/œ/g, 'oe')
        .replace(/æ/g, 'ae')
        .replace(/['‘’ʼ′`´]/g, '')
        .split(/[^a-z0-9]+/),
    ),
  ]
    .filter((w) => w !== '')
    .sort()
    .join(' ');

const length = (value: string): number => [...value].length;

interface Parsed {
  kind: Kind;
  edition: Edition;
  id: string;
  classId: string | undefined;
  parentId: string | undefined;
}

export function checkOfficialIndex(raw: unknown, context: IndexCheckContext): IndexCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const counts = { entries: 0, digests: 0, indexDigests: 0, srdDigests: 0 };
  const fail = (path: string, message: string) => errors.push(`${path}: ${message}`);

  const localized = (value: unknown, path: string, max?: number): { en: string; fr: string } | null => {
    if (!isObject(value)) {
      fail(path, 'expected { "en": …, "fr": … }');
      return null;
    }
    for (const key of Object.keys(value)) if (key !== 'en' && key !== 'fr') fail(path, `unknown field "${key}"`);
    let ok = true;
    for (const language of ['en', 'fr'] as const) {
      const text = value[language];
      if (typeof text !== 'string' || text.trim() === '') {
        fail(`${path}.${language}`, 'missing or empty');
        ok = false;
      } else if (/[\r\n]/.test(text)) {
        fail(`${path}.${language}`, 'must be a single line');
        ok = false;
      } else if (max !== undefined && length(text.trim()) > max) {
        fail(`${path}.${language}`, `${length(text.trim())} characters, at most ${max}`);
        ok = false;
      }
    }
    return ok ? { en: (value.en as string).trim(), fr: (value.fr as string).trim() } : null;
  };

  /** The identity fields shared by entries and digests. */
  const identity = (item: Record<string, unknown>, path: string, allowed: readonly string[]): Parsed | null => {
    for (const key of Object.keys(item)) if (!allowed.includes(key)) fail(path, `unknown field "${key}"`);
    let ok = true;
    const kind = item.kind as Kind;
    if (!(KINDS as readonly unknown[]).includes(item.kind)) {
      fail(path, `kind must be one of ${KINDS.join(', ')}`);
      ok = false;
    }
    if (!(EDITIONS as readonly unknown[]).includes(item.edition)) {
      fail(path, 'edition must be "2014" or "2024"');
      ok = false;
    }
    if (typeof item.id !== 'string' || !SLUG.test(item.id)) {
      fail(path, 'id must be an English slug (a-z, 0-9, hyphens)');
      ok = false;
    }
    for (const field of ['classId', 'parentId'] as const) {
      const value = item[field];
      if (value !== undefined && (typeof value !== 'string' || !SLUG.test(value))) {
        fail(path, `${field} must be a slug`);
        ok = false;
      }
    }
    if (!ok) return null;
    const classId = item.classId as string | undefined;
    const parentId = item.parentId as string | undefined;
    if (kind === 'subclass') {
      if (parentId !== undefined) fail(path, 'only a species option has a parentId');
      if (classId === undefined && allowed === ENTRY_KEYS) fail(path, 'a subclass needs a classId');
    } else if (classId !== undefined) {
      fail(path, 'only a subclass has a classId');
    }
    if (kind === 'species_option') {
      if (parentId === undefined) fail(path, 'a species option needs a parentId');
    } else if (parentId !== undefined && kind !== 'subclass') {
      fail(path, 'only a species option has a parentId');
    }
    return { kind, edition: item.edition as Edition, id: item.id as string, classId, parentId };
  };

  const key = (p: { kind: Kind; edition: Edition; id: string; parentId?: string | undefined }) =>
    `${p.kind}:${p.edition}:${p.kind === 'species_option' && p.parentId ? `${p.parentId}/` : ''}${p.id}`;

  if (!isObject(raw)) {
    fail('file', 'expected an object { version, entries, digests }');
    return { errors, warnings, index: null, counts };
  }
  for (const k of Object.keys(raw)) if (!['version', 'entries', 'digests'].includes(k)) fail('file', `unknown field "${k}"`);
  if (raw.version !== 1) fail('version', 'must be 1');
  if (!Array.isArray(raw.entries)) fail('entries', 'must be an array');
  if (!Array.isArray(raw.digests)) fail('digests', 'must be an array');
  if (!Array.isArray(raw.entries) || !Array.isArray(raw.digests)) return { errors, warnings, index: null, counts };

  // ---- What the SRD already has -------------------------------------------------------------------
  const srdKeys = new Map<string, { classId?: string }>();
  /** Folded names by scope, to catch an index entry that is an SRD entry under another id. */
  const srdNames = new Map<string, Map<string, string>>();
  const addName = (map: Map<string, Map<string, string>>, scope: string, name: string, owner = 'SRD') => {
    const owners = map.get(scope) ?? new Map<string, string>();
    owners.set(fold(name), owner);
    map.set(scope, owners);
  };
  for (const s of context.srd.species) {
    srdKeys.set(key({ kind: 'species', edition: s.edition, id: s.id }), {});
    for (const l of ['en', 'fr'] as const) addName(srdNames, `species:${s.edition}`, s.name[l]);
    for (const o of s.options) {
      srdKeys.set(key({ kind: 'species_option', edition: s.edition, id: o.id, parentId: s.id }), {});
      for (const l of ['en', 'fr'] as const) addName(srdNames, `species_option:${s.edition}:${s.id}`, o.name[l]);
    }
  }
  for (const b of context.srd.backgrounds) {
    srdKeys.set(key({ kind: 'background', edition: b.edition, id: b.id }), {});
    for (const l of ['en', 'fr'] as const) addName(srdNames, `background:${b.edition}`, b.name[l]);
  }
  for (const s of context.srd.subclasses) {
    srdKeys.set(key({ kind: 'subclass', edition: s.edition, id: s.id }), { classId: s.classId });
    for (const l of ['en', 'fr'] as const) addName(srdNames, `subclass:${s.edition}:${s.classId}`, s.name[l]);
  }
  for (const classId of context.classIds) {
    for (const edition of EDITIONS) {
      srdKeys.set(key({ kind: 'class', edition, id: classId }), {});
      addName(srdNames, `class:${edition}`, classId);
    }
  }

  // ---- Entries --------------------------------------------------------------------------------------
  interface Entry extends Parsed {
    path: string;
    book: string;
  }
  const entries = new Map<string, Entry>();
  const indexNames = new Map<string, Map<string, string>>();
  raw.entries.forEach((item: unknown, i) => {
    const path = `entries[${i}]`;
    if (!isObject(item)) return fail(path, 'must be an object');
    const parsed = identity(item, path, ENTRY_KEYS);
    const name = localized(item.name, `${path}.name`);
    let book: string | null = null;
    if (typeof item.book !== 'string' || !SLUG.test(item.book)) fail(path, 'book must be a slug such as "phb-2024"');
    else book = item.book;
    if (!parsed || !name || !book) return;
    const label = `${path} (${key(parsed)})`;
    const k = key(parsed);
    if (entries.has(k)) return fail(label, `duplicate of ${entries.get(k)!.path}`);
    if (srdKeys.has(k)) return fail(label, 'already in the SRD: the SRD entry is the one used');
    entries.set(k, { ...parsed, path: label, book });

    const scope =
      parsed.kind === 'species_option'
        ? `species_option:${parsed.edition}:${parsed.parentId}`
        : parsed.kind === 'subclass'
          ? `subclass:${parsed.edition}:${parsed.classId}`
          : `${parsed.kind}:${parsed.edition}`;
    for (const l of ['en', 'fr'] as const) {
      const folded = fold(name[l]);
      const other = indexNames.get(scope)?.get(folded);
      if (srdNames.get(scope)?.has(folded)) fail(label, `name.${l} "${name[l]}" is the name of an SRD entry`);
      else if (other) fail(label, `name.${l} "${name[l]}" is already used by ${other}`);
    }
    for (const l of ['en', 'fr'] as const) addName(indexNames, scope, name[l], label);

    // Aliases: another way to say the name, never shown. Where a name is looked for, none is another entry's.
    if (item.aliases !== undefined) {
      const aliases = item.aliases;
      if (!isObject(aliases)) return fail(`${label}.aliases`, 'expected { "en"?: [...], "fr"?: [...] }');
      const own = new Set([fold(name.en), fold(name.fr)]);
      const seen = new Set<string>();
      for (const [language, list] of Object.entries(aliases)) {
        const at = `${label}.aliases.${language}`;
        if (language !== 'en' && language !== 'fr') {
          fail(`${label}.aliases`, `unknown field "${language}"`);
          continue;
        }
        if (!Array.isArray(list) || list.length === 0) {
          fail(at, 'must be a non-empty array (leave the language out instead)');
          continue;
        }
        list.forEach((alias: unknown, j) => {
          const here = `${at}[${j}]`;
          if (typeof alias !== 'string' || alias.trim() === '') return fail(here, 'missing or empty');
          if (/[\r\n]/.test(alias)) return fail(here, 'must be a single line');
          if (length(alias.trim()) > MAX_ALIAS) return fail(here, `more than ${MAX_ALIAS} characters`);
          const folded = fold(alias);
          if (folded === '') return fail(here, 'has no letter or digit');
          // The bare name of an option is only recognised on its own when it is listed here: allowed, for options.
          if (own.has(folded) && parsed.kind !== 'species_option') return fail(here, `"${alias}" is the name of the entry itself`);
          if (seen.has(folded)) return fail(here, `"${alias}" is listed twice`);
          seen.add(folded);
          if (own.has(folded)) return;
          const clash = srdNames.get(scope)?.has(folded) ? 'an SRD entry' : indexNames.get(scope)?.get(folded);
          if (clash) return fail(here, `"${alias}" is already a name or an alias of ${clash}`);
          addName(indexNames, scope, alias, label);
        });
      }
    }
    if (context.knownBooks && !context.knownBooks.includes(book)) warnings.push(`${label}: no name for book "${book}", its slug is shown`);
  });
  counts.entries = entries.size;

  // Parents and classes (after all the entries are known: an option may come before its species).
  for (const entry of entries.values()) {
    if (entry.kind === 'species_option') {
      const parent = key({ kind: 'species', edition: entry.edition, id: entry.parentId! });
      if (!srdKeys.has(parent) && !entries.has(parent)) {
        fail(entry.path, `parentId "${entry.parentId}" is not a ${entry.edition} species of the SRD or of the index`);
      }
    }
    if (entry.kind === 'subclass') {
      const owner = key({ kind: 'class', edition: entry.edition, id: entry.classId! });
      if (!context.classIds.includes(entry.classId!) && !entries.has(owner)) {
        fail(entry.path, `classId "${entry.classId}" is neither a class of the app nor a ${entry.edition} class of the index`);
      }
    }
  }

  // ---- Digests --------------------------------------------------------------------------------------
  const seen = new Map<string, string>();
  raw.digests.forEach((item: unknown, i) => {
    const path = `digests[${i}]`;
    if (!isObject(item)) return fail(path, 'must be an object');
    const parsed = identity(item, path, DIGEST_KEYS);
    const idea = localized(item.idea, `${path}.idea`, INDEX_CHECK_LIMITS.idea);
    const points = (field: 'pros' | 'cons', min: number, max: number) => {
      const list = item[field];
      if (!Array.isArray(list)) return fail(`${path}.${field}`, 'must be an array');
      if (list.length < min || list.length > max) fail(`${path}.${field}`, `${list.length} item(s), expected ${min} to ${max}`);
      list.forEach((point: unknown, j) => localized(point, `${path}.${field}[${j}]`, INDEX_CHECK_LIMITS.point));
    };
    points('pros', INDEX_CHECK_LIMITS.minPros, INDEX_CHECK_LIMITS.maxPros);
    points('cons', INDEX_CHECK_LIMITS.minCons, INDEX_CHECK_LIMITS.maxCons);
    if (!parsed || !idea) return;
    const k = key(parsed);
    const label = `${path} (${k})`;
    if (seen.has(k)) return fail(label, `duplicate of ${seen.get(k)}`);
    seen.set(k, path);
    const target = entries.get(k);
    const srd = srdKeys.get(k);
    if (!target && !srd) return fail(label, 'no entry of the SRD or of the index has this key');
    const owner = target ? target.classId : srd?.classId;
    if (parsed.kind === 'subclass' && parsed.classId !== undefined && owner !== undefined && parsed.classId !== owner) {
      fail(label, `classId "${parsed.classId}" differs from the entry's "${owner}"`);
    }
    if (target) counts.indexDigests += 1;
    else counts.srdDigests += 1;
  });
  counts.digests = seen.size;
  for (const [k, entry] of entries) {
    if (!seen.has(k)) warnings.push(`${entry.path}: no digest`);
  }

  return { errors, warnings, index: errors.length === 0 ? (raw as unknown as OfficialIndexFile) : null, counts };
}
