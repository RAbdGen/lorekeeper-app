import {
  EMPTY_OFFICIAL_INDEX,
  indexKey,
  loadOfficialIndex,
  type IndexKind,
  type OfficialDigest,
  type OfficialIndexEntry,
  type OfficialIndexFile,
} from '../../data/officialIndex';
import {
  loadSrdOrigins,
  type Background,
  type LocalizedText,
  type OriginEdition,
  type OriginFeat,
  type Species,
  type SpeciesOption,
  type SrdOriginsFile,
  type Subclass,
} from '../../data/origins';
import type { CustomOrigin } from '../../db/customOrigins';
import { parseOriginRef, srdOptionRef, srdRef } from '../../db/originRefs';
import type { Locale } from '../../db/spells';

/**
 * Where an option comes from, which decides what the app says about it (badge, licence footer, detail page).
 * Never read from a stored ref: `srd:2024:x` is only the historical prefix of the official catalog, the SRD
 * and the index share it. A ref is looked up in the SRD maps, then in the index maps, and the map says the tier.
 *
 * - `srd`: full text of the SRD (CC BY 4.0, attribution required);
 * - `index`: an official option outside the SRD: a name, a book and a short summary written for Lorekeeper;
 * - `custom`: the user's own option.
 */
export type OriginTier = 'srd' | 'index' | 'custom';

/**
 * The SRD origin catalog and the index of official options, indexed by ref, plus the user's custom options
 * (`OriginLookup`): everything needed to turn a stored ref into a label or a detail page.
 */
export interface OriginCatalog {
  file: SrdOriginsFile;
  index: OfficialIndexFile;
  species: ReadonlyMap<string, Species>;
  backgrounds: ReadonlyMap<string, Background>;
  subclasses: ReadonlyMap<string, Subclass>;
  /** Keyed `<edition>:<id>`. */
  feats: ReadonlyMap<string, OriginFeat>;
  /** Index entries, keyed like the SRD ones: by ref (`srd:2024:id`). */
  indexSpecies: ReadonlyMap<string, OfficialIndexEntry>;
  indexBackgrounds: ReadonlyMap<string, OfficialIndexEntry>;
  indexSubclasses: ReadonlyMap<string, OfficialIndexEntry>;
  /** Species options, keyed by option ref (`srd:2024:elf/some-option`). */
  indexOptions: ReadonlyMap<string, OfficialIndexEntry>;
  /** Classes outside the SRD, keyed `<edition>:<id>`. */
  indexClasses: ReadonlyMap<string, OfficialIndexEntry>;
  /** Digests of SRD and index entries, keyed by `indexKey`. */
  digests: ReadonlyMap<string, OfficialDigest>;
}

export interface OriginLookup {
  catalog: OriginCatalog;
  customs: ReadonlyMap<number, CustomOrigin>;
}

/**
 * The catalog of an SRD file and an index. An index entry that the SRD already has is ignored (the validator
 * refuses it; this only keeps a bad file from hiding the SRD text).
 */
export function buildOriginCatalog(file: SrdOriginsFile, index: OfficialIndexFile = EMPTY_OFFICIAL_INDEX): OriginCatalog {
  const species = new Map(file.species.map((s) => [srdRef(s.edition, s.id), s]));
  const backgrounds = new Map(file.backgrounds.map((b) => [srdRef(b.edition, b.id), b]));
  const subclasses = new Map(file.subclasses.map((s) => [srdRef(s.edition, s.id), s]));
  const srdOptions = new Set(file.species.flatMap((s) => s.options.map((o) => srdOptionRef(s.edition, s.id, o.id))));
  const ofKind = (kind: IndexKind, refOf: (e: OfficialIndexEntry) => string, taken?: { has(ref: string): boolean }) =>
    new Map(index.entries.filter((e) => e.kind === kind).map((e) => [refOf(e), e] as const).filter(([ref]) => !taken?.has(ref)));
  const plain = (e: OfficialIndexEntry) => srdRef(e.edition, e.id);
  return {
    file,
    index,
    species,
    backgrounds,
    subclasses,
    feats: new Map(file.originFeats.map((f) => [`${f.edition}:${f.id}`, f])),
    indexSpecies: ofKind('species', plain, species),
    indexBackgrounds: ofKind('background', plain, backgrounds),
    indexSubclasses: ofKind('subclass', plain, subclasses),
    indexOptions: ofKind('species_option', (e) => srdOptionRef(e.edition, e.parentId ?? '', e.id), srdOptions),
    indexClasses: ofKind('class', (e) => `${e.edition}:${e.id}`),
    digests: new Map(index.digests.map((d) => [indexKey(d), d])),
  };
}

let cached: OriginCatalog | null = null;

/** The embedded catalog, read once (the data files are only `require`d on first use). */
export function getOriginCatalog(): OriginCatalog {
  cached ??= buildOriginCatalog(loadSrdOrigins(), loadOfficialIndex());
  return cached;
}

export function makeLookup(catalog: OriginCatalog, customs: readonly CustomOrigin[]): OriginLookup {
  return { catalog, customs: new Map(customs.map((c) => [c.id, c])) };
}

/** The SRD species (not the index ones: see `describeSpecies`). */
export function findSpecies(catalog: OriginCatalog, ref: string | null | undefined): Species | null {
  return ref ? (catalog.species.get(ref) ?? null) : null;
}

/** The SRD species and option an option ref (`srd:2024:elf/drow`) names. */
export function findSpeciesOption(
  catalog: OriginCatalog,
  ref: string | null | undefined,
): { species: Species; option: SpeciesOption } | null {
  const parsed = parseOriginRef(ref);
  if (parsed?.source !== 'srd' || !parsed.optionId) return null;
  const species = catalog.species.get(srdRef(parsed.edition, parsed.id));
  const option = species?.options.find((o) => o.id === parsed.optionId);
  return species && option ? { species, option } : null;
}

export function findBackground(catalog: OriginCatalog, ref: string | null | undefined): Background | null {
  return ref ? (catalog.backgrounds.get(ref) ?? null) : null;
}

export function findSubclass(catalog: OriginCatalog, ref: string | null | undefined): Subclass | null {
  return ref ? (catalog.subclasses.get(ref) ?? null) : null;
}

export function findOriginFeat(catalog: OriginCatalog, edition: OriginEdition, id: string): OriginFeat | null {
  return catalog.feats.get(`${edition}:${id}`) ?? null;
}

export function findIndexSpecies(catalog: OriginCatalog, ref: string | null | undefined): OfficialIndexEntry | null {
  return ref ? (catalog.indexSpecies.get(ref) ?? null) : null;
}

export function findIndexBackground(catalog: OriginCatalog, ref: string | null | undefined): OfficialIndexEntry | null {
  return ref ? (catalog.indexBackgrounds.get(ref) ?? null) : null;
}

export function findIndexSubclass(catalog: OriginCatalog, ref: string | null | undefined): OfficialIndexEntry | null {
  return ref ? (catalog.indexSubclasses.get(ref) ?? null) : null;
}

/** An index option of a species of the SRD or of the index (`srd:2024:elf/some-option`), with its species' ref. */
export function findIndexOption(
  catalog: OriginCatalog,
  ref: string | null | undefined,
): { speciesRef: string; option: OfficialIndexEntry } | null {
  const option = ref ? catalog.indexOptions.get(ref) : undefined;
  const parent = option ? srdRef(option.edition, option.parentId ?? '') : null;
  return option && parent && (catalog.species.has(parent) || catalog.indexSpecies.has(parent)) ? { speciesRef: parent, option } : null;
}

/** The index options of a species (`srd:2024:elf`), in the order of the index. */
export function indexOptionsOf(catalog: OriginCatalog, speciesRef: string): { ref: string; entry: OfficialIndexEntry }[] {
  return [...catalog.indexOptions].filter(([ref]) => ref.startsWith(`${speciesRef}/`)).map(([ref, entry]) => ({ ref, entry }));
}

export function findCustom(lookup: OriginLookup, ref: string | null | undefined): CustomOrigin | null {
  const parsed = parseOriginRef(ref);
  return parsed?.source === 'custom' ? (lookup.customs.get(parsed.id) ?? null) : null;
}

/** What the screens need to name a catalog entry, whichever of the SRD and the index has it. */
export interface CatalogNamed {
  tier: 'srd' | 'index';
  edition: OriginEdition;
  name: LocalizedText;
}

export const describeSpecies = (catalog: OriginCatalog, ref: string | null | undefined): CatalogNamed | null => {
  const srd = findSpecies(catalog, ref);
  if (srd) return { tier: 'srd', edition: srd.edition, name: srd.name };
  const index = findIndexSpecies(catalog, ref);
  return index ? { tier: 'index', edition: index.edition, name: index.name } : null;
};

/** An option of a species, SRD or index; `speciesRef` is the species it belongs to. */
export const describeSpeciesOption = (
  catalog: OriginCatalog,
  ref: string | null | undefined,
): (CatalogNamed & { speciesRef: string }) | null => {
  const srd = findSpeciesOption(catalog, ref);
  if (srd) return { tier: 'srd', edition: srd.species.edition, name: srd.option.name, speciesRef: srdRef(srd.species.edition, srd.species.id) };
  const index = findIndexOption(catalog, ref);
  return index ? { tier: 'index', edition: index.option.edition, name: index.option.name, speciesRef: index.speciesRef } : null;
};

export const describeBackground = (catalog: OriginCatalog, ref: string | null | undefined): CatalogNamed | null => {
  const srd = findBackground(catalog, ref);
  if (srd) return { tier: 'srd', edition: srd.edition, name: srd.name };
  const index = findIndexBackground(catalog, ref);
  return index ? { tier: 'index', edition: index.edition, name: index.name } : null;
};

/** `classId` is an id of `CLASS_IDS` for the SRD, and for an index subclass of an SRD class. */
export const describeSubclass = (
  catalog: OriginCatalog,
  ref: string | null | undefined,
): (CatalogNamed & { classId: string }) | null => {
  const srd = findSubclass(catalog, ref);
  if (srd) return { tier: 'srd', edition: srd.edition, name: srd.name, classId: srd.classId };
  const index = findIndexSubclass(catalog, ref);
  return index ? { tier: 'index', edition: index.edition, name: index.name, classId: index.classId ?? '' } : null;
};

/** The short summary of an SRD or index entry, null when none was written. `ref` is an SRD-style ref (option refs for options). */
export function findDigest(
  catalog: OriginCatalog,
  kind: Exclude<IndexKind, 'class'>,
  ref: string | null | undefined,
): OfficialDigest | null {
  const parsed = parseOriginRef(ref);
  if (parsed?.source !== 'srd') return null;
  if (kind === 'species_option') {
    return parsed.optionId ? (catalog.digests.get(indexKey({ kind, edition: parsed.edition, id: parsed.optionId, parentId: parsed.id })) ?? null) : null;
  }
  return parsed.optionId ? null : (catalog.digests.get(indexKey({ kind, edition: parsed.edition, id: parsed.id })) ?? null);
}

/**
 * The strengths and drawbacks a digest card shows: both for a class or a subclass, the strengths only for a
 * species, race or sub-option, none for a background.
 */
export function digestPoints({ kind, pros, cons }: OfficialDigest): Pick<OfficialDigest, 'pros' | 'cons'> {
  return { pros: kind === 'background' ? [] : pros, cons: kind === 'class' || kind === 'subclass' ? cons : [] };
}

export const otherLocale = (locale: Locale): Locale => (locale === 'fr' ? 'en' : 'fr');

/**
 * Catalog text in `locale`, else in the other language (both are filled by the
 * build script, the fallback only guards against an empty one).
 */
export function localized(text: LocalizedText | null | undefined, locale: Locale): string {
  if (!text) return '';
  const own = text[locale].trim();
  return own !== '' ? text[locale] : text[otherLocale(locale)];
}

/** True when `localized` had to use the other language. */
export function usesFallback(text: LocalizedText | null | undefined, locale: Locale): boolean {
  return !!text && text[locale].trim() === '' && text[otherLocale(locale)].trim() !== '';
}
