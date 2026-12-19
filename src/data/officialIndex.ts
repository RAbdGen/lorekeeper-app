import type { LocalizedText, OriginEdition } from './origins';

/**
 * Index of the official options that are not in the SRD: species and their options, backgrounds, subclasses
 * and classes, each with a name in both languages and the book it comes from, nothing more. No rules text is
 * ever stored here: the app shows a short summary written for Lorekeeper (`OfficialDigest`) and, one day, text
 * the user imports himself.
 *
 * The index also carries summaries (`digests`) of SRD entries, so that every option can be compared at a
 * glance. Entries and digests are written by hand into `official-index.json`, which `npm run check:index`
 * and the tests validate (`officialIndexCheck.ts`); this file only holds the types and the loader.
 *
 * Provenance: an entry of the index is `tier: 'index'` in the app, whatever its stored reference looks like
 * (`srd:<edition>:<id>`, the historical prefix of the official catalog, see `db/originRefs.ts`).
 */

export const INDEX_KINDS = ['species', 'species_option', 'background', 'subclass', 'class'] as const;
export type IndexKind = (typeof INDEX_KINDS)[number];

/**
 * Other names an option is known by (another translation, the usual short form, the form without an article).
 * Never shown: they only make the search, the recognition of an imported sheet and the original text a form
 * offers back find the entry. Each is a name on its own, not a language-tagged variant of the name.
 */
export interface NameAliases {
  en?: string[];
  fr?: string[];
}

export interface OfficialIndexEntry {
  kind: IndexKind;
  edition: OriginEdition;
  /** English slug, unique within (kind, edition) and, for an option, within its species. */
  id: string;
  /** Subclass only: id of its class (an SRD class, or an index class of the same edition). */
  classId?: string;
  /** Species option only: id of its species (an SRD or index species of the same edition). */
  parentId?: string;
  name: LocalizedText;
  aliases?: NameAliases;
  /** Slug of the book: `phb-2014`, `phb-2024`… (see `features/origins/books.ts`). */
  book: string;
}

/** Short summary written for Lorekeeper: what the option is about, what it brings, what it costs. */
export interface OfficialDigest {
  kind: IndexKind;
  edition: OriginEdition;
  id: string;
  classId?: string;
  parentId?: string;
  idea: LocalizedText;
  /** One to three. */
  pros: LocalizedText[];
  /** One or two. */
  cons: LocalizedText[];
}

export interface OfficialIndexFile {
  version: 1;
  entries: OfficialIndexEntry[];
  digests: OfficialDigest[];
}

export const OFFICIAL_INDEX_VERSION = 1;

export const EMPTY_OFFICIAL_INDEX: OfficialIndexFile = { version: OFFICIAL_INDEX_VERSION, entries: [], digests: [] };

/**
 * Loads the index. The data file is `require`d here, not imported at the top, so that it is only read when a
 * screen needs it. It is validated by `npm run check:index` and the tests, not at run time.
 */
export function loadOfficialIndex(): OfficialIndexFile {
  const file = require('./official-index.json') as OfficialIndexFile;
  if (file.version !== OFFICIAL_INDEX_VERSION) {
    throw new Error(`official-index.json has version ${String(file.version)}, expected ${OFFICIAL_INDEX_VERSION}`);
  }
  return file;
}

/** Key of a digest or an entry: `<kind>:<edition>:<id>`, `<kind>:<edition>:<parentId>/<id>` for an option. */
export function indexKey(item: { kind: IndexKind; edition: OriginEdition; id: string; parentId?: string }): string {
  return `${item.kind}:${item.edition}:${item.kind === 'species_option' && item.parentId ? `${item.parentId}/` : ''}${item.id}`;
}
