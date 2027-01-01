import type { NameAliases, OfficialIndexEntry } from '../../data/officialIndex';
import { bookName } from '../../data/officialBooks';
import type { LocalizedText, OriginEdition, SizeCategory, Species, SpeciesOptionKind } from '../../data/origins';
import { customOriginName, type CustomOrigin, type CustomOriginKind } from '../../db/customOrigins';
import { srdRef } from '../../db/originRefs';
import type { Locale } from '../../db/spells';
import type { Ability } from '../../rules/abilities';
import type { ClassId } from '../../rules/classes';
import type { SkillId } from '../../rules/skills';
import { normalizeText, searchTokens } from '../spells/normalize';
import {
  findCustom,
  findDigest,
  findOriginFeat,
  indexOptionsOf,
  findSubclass,
  localized,
  otherLocale,
  type OriginCatalog,
  type OriginLookup,
  type OriginTier,
} from './catalog';
import { aliasesOf, aliasList, subclassAliasRef } from './aliases';
import { nameKey } from './match';
import { speciesWithOption } from './resolve';

/** What a picker lists: species (2024) or races (2014), backgrounds, subclasses of one class. */
export type OriginListKind = 'species' | 'background' | 'subclass';

export type OriginSummary =
  | {
      kind: 'species';
      sizes: SizeCategory[];
      speedFt: number;
      /** Up to three trait names, the 2014 boilerplate (age, alignment, size…) left out. */
      traits: string[];
      optionCount: number;
      optionKind: SpeciesOptionKind | null;
    }
  | { kind: 'background'; abilities: Ability[]; feat: string | null; skills: SkillId[] }
  | { kind: 'subclass'; category: string; firstLevel: number }
  /** An entry of the official index: a name and a book, no structured data. */
  | { kind: 'index'; book: string; category: string | null }
  | { kind: 'custom'; excerpt: string };

/** A choice inside a species (lineage, legacy, ancestry, subrace, or the user's own option), listed under it. */
export interface OriginOption {
  /** `srd:2024:elf/drow` or `custom:12`. */
  ref: string;
  tier: OriginTier;
  /** Null: a custom option for both editions. */
  edition: OriginEdition | null;
  name: string;
  otherName: string | null;
  /** Normalised names for the search: alone, with its species ("Elf (Drow)", "elf drow"), in both languages. */
  searchNames: string[];
}

export interface OriginEntry {
  ref: string;
  tier: OriginTier;
  /** Null: a custom option for both editions. */
  edition: OriginEdition | null;
  name: string;
  /** Name in the other language when it differs (search matches both). */
  otherName: string | null;
  summary: OriginSummary;
  /** The idea of its digest in the current language, null when none was written. */
  idea: string | null;
  /** Normalised names, in both languages, for the search: its own, and for a species those of its options. */
  searchNames: string[];
  /** Its own normalised names only (a species without those of its options). */
  selfNames: string[];
  /** The options of a species: SRD ones, then the index's, then the user's own, each by name; none for the other kinds. */
  options: OriginOption[];
}

/** 2014 race traits that every race has and that say nothing about it at a glance. */
const BOILERPLATE_TRAITS = new Set(['ability-score-increase', 'age', 'alignment', 'size', 'speed', 'languages']);
const MAX_SUMMARY_TRAITS = 3;

const CUSTOM_KIND: Record<OriginListKind, CustomOriginKind> = {
  species: 'species',
  background: 'background',
  subclass: 'subclass',
};

/** `aliases` (never shown) only add to the names the search finds the entry by. */
function names(name: { en: string; fr: string }, locale: Locale, aliases: NameAliases | null = null) {
  const own = localized(name, locale);
  const other = localized(name, otherLocale(locale));
  const searchNames = [normalizeText(name.en), normalizeText(name.fr), ...aliasList(aliases).map(normalizeText)];
  return {
    name: own,
    otherName: normalizeText(other) !== normalizeText(own) ? other : null,
    searchNames,
  };
}

/** First line of a custom description, shortened. */
export function excerpt(text: string, max = 90): string {
  const line = text.split('\n').find((l) => l.trim() !== '')?.replace(/^•\s*/, '').trim() ?? '';
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

const LOCALES: readonly Locale[] = ['en', 'fr'];

/** An option is found alone ("Drow"), as its label ("Elf (Drow)") and with its species ("elf drow"). */
function optionSearchNames(speciesName: LocalizedText, optionName: (locale: Locale) => string, aliases: NameAliases | null = null): string[] {
  const all = LOCALES.flatMap((locale) => {
    const species = localized(speciesName, locale);
    return [optionName(locale), ...(aliases?.[locale] ?? [])].flatMap((option) => [option, speciesWithOption(species, option), `${species} ${option}`]);
  });
  return [...new Set(all.map(normalizeText))];
}

function speciesOptions(lookup: OriginLookup, ref: string, speciesName: LocalizedText, species: Species | null, locale: Locale): OriginOption[] {
  const srd = (species?.options ?? []).map<OriginOption>((o) => ({
    ref: `${ref}/${o.id}`,
    tier: 'srd',
    edition: species!.edition,
    ...names(o.name, locale),
    searchNames: optionSearchNames(speciesName, (l) => localized(o.name, l), aliasesOf(lookup.catalog, 'species_option', `${ref}/${o.id}`)),
  })).sort(byName);
  const index = indexOptionsOf(lookup.catalog, ref)
    .map<OriginOption>(({ ref: optionRef, entry: o }) => ({
      ref: optionRef,
      tier: 'index',
      edition: o.edition,
      ...names(o.name, locale),
      searchNames: optionSearchNames(speciesName, (l) => localized(o.name, l), o.aliases ?? null),
    }))
    .sort(byName);
  const customs = [...lookup.customs.values()]
    .filter((c) => c.kind === 'species_option' && c.parentRef === ref)
    .map<OriginOption>((c) => {
      const name = customOriginName(c, locale);
      const other = customOriginName(c, otherLocale(locale));
      return {
        ref: c.ref,
        tier: 'custom',
        edition: c.edition,
        name,
        otherName: normalizeText(other) !== normalizeText(name) ? other : null,
        searchNames: optionSearchNames(speciesName, (l) => customOriginName(c, l)),
      };
    })
    .sort(byName);
  return [...srd, ...index, ...customs];
}

/** Whether an entry, or an option of it, already has this name (nothing to create then). */
export function hasEntryNamed(entries: readonly OriginEntry[], name: string): boolean {
  const key = nameKey(name);
  return key !== '' && entries.some((e) => e.searchNames.some((n) => nameKey(n) === key));
}

function customEntry(origin: CustomOrigin, locale: Locale): OriginEntry {
  const name = customOriginName(origin, locale);
  const other = customOriginName(origin, otherLocale(locale));
  const description = origin.description[locale].trim() || origin.description[otherLocale(locale)];
  return {
    ref: origin.ref,
    tier: 'custom',
    edition: origin.edition,
    name,
    otherName: normalizeText(other) !== normalizeText(name) ? other : null,
    summary: { kind: 'custom', excerpt: excerpt(description) },
    idea: null,
    searchNames: [normalizeText(origin.name.en), normalizeText(origin.name.fr)].filter((n) => n !== ''),
    selfNames: [normalizeText(origin.name.en), normalizeText(origin.name.fr)].filter((n) => n !== ''),
    options: [],
  };
}

const byName = (a: { name: string }, b: { name: string }) => {
  const x = normalizeText(a.name);
  const y = normalizeText(b.name);
  return x < y ? -1 : x > y ? 1 : 0;
};

function customEntries(lookup: OriginLookup, kind: OriginListKind, locale: Locale, classId?: ClassId): OriginEntry[] {
  return [...lookup.customs.values()]
    .filter((c) => c.kind === CUSTOM_KIND[kind] && (kind !== 'subclass' || c.classId === classId))
    .map((c) => customEntry(c, locale))
    .sort(byName);
}

/** The category title of the subclasses of a class, as the SRD gives it in that edition ("Primal Path", "Barbarian Subclass"). */
export function subclassCategory(catalog: OriginCatalog, classId: string, edition: OriginEdition, locale: Locale): string | null {
  const sibling = catalog.file.subclasses.find((s) => s.classId === classId && s.edition === edition);
  return sibling ? localized(sibling.category, locale) : null;
}

const ideaOf = (lookup: OriginLookup, kind: 'species' | 'background' | 'subclass', ref: string, locale: Locale): string | null => {
  const digest = findDigest(lookup.catalog, kind, ref);
  return digest ? localized(digest.idea, locale) : null;
};

/** An entry of the official index: its name, its book, its digest. */
function indexEntry(
  lookup: OriginLookup,
  kind: 'species' | 'background' | 'subclass',
  ref: string,
  e: OfficialIndexEntry,
  locale: Locale,
): OriginEntry {
  const own = names(e.name, locale, e.aliases ?? null);
  return {
    ref,
    tier: 'index',
    edition: e.edition,
    ...own,
    summary: {
      kind: 'index',
      book: bookName(e.book, locale),
      category: e.classId ? subclassCategory(lookup.catalog, e.classId, e.edition, locale) : null,
    },
    idea: ideaOf(lookup, kind, ref, locale),
    selfNames: own.searchNames,
    options: [],
  };
}

/** Every species and race of the catalog (SRD, then the index), then the custom ones. Both editions: see `filterOriginEntries`. */
export function speciesEntries(lookup: OriginLookup, locale: Locale): OriginEntry[] {
  const withOptions = (entry: OriginEntry, name: LocalizedText, species: Species | null): OriginEntry => {
    const options = speciesOptions(lookup, entry.ref, name, species, locale);
    return { ...entry, options, searchNames: [...new Set([...entry.searchNames, ...options.flatMap((o) => o.searchNames)])] };
  };
  const srd = lookup.catalog.file.species.map((s) => {
    const ref = srdRef(s.edition, s.id);
    const own = names(s.name, locale, aliasesOf(lookup.catalog, 'species', ref));
    return withOptions({
      ref,
      tier: 'srd',
      edition: s.edition,
      ...own,
      selfNames: own.searchNames,
      options: [],
      idea: ideaOf(lookup, 'species', ref, locale),
      summary: {
        kind: 'species',
        sizes: s.sizes,
        speedFt: s.speedFt,
        traits: s.traits
          .filter((t) => !BOILERPLATE_TRAITS.has(t.id))
          .slice(0, MAX_SUMMARY_TRAITS)
          .map((t) => localized(t.name, locale)),
        optionCount: s.options.length,
        optionKind: s.options[0]?.kind ?? null,
      },
    }, s.name, s);
  });
  const index = [...lookup.catalog.indexSpecies].map(([ref, e]) => withOptions(indexEntry(lookup, 'species', ref, e, locale), e.name, null));
  const customs = customEntries(lookup, 'species', locale).map((e) => {
    const origin = findCustom(lookup, e.ref);
    return origin ? withOptions(e, origin.name, null) : e;
  });
  return [...srd.sort(byName), ...index.sort(byName), ...customs];
}

export function backgroundEntries(lookup: OriginLookup, locale: Locale): OriginEntry[] {
  const srd = lookup.catalog.file.backgrounds.map<OriginEntry>((b) => {
    const feat = b.feat ? findOriginFeat(lookup.catalog, b.edition, b.feat.id) : null;
    const ref = srdRef(b.edition, b.id);
    const own = names(b.name, locale, aliasesOf(lookup.catalog, 'background', ref));
    return {
      ref,
      tier: 'srd',
      edition: b.edition,
      ...own,
      selfNames: own.searchNames,
      summary: { kind: 'background', abilities: b.abilityOptions, feat: feat ? localized(feat.name, locale) : null, skills: b.skills },
      idea: ideaOf(lookup, 'background', ref, locale),
      options: [],
    };
  });
  const index = [...lookup.catalog.indexBackgrounds].map(([ref, e]) => indexEntry(lookup, 'background', ref, e, locale));
  return [...srd.sort(byName), ...index.sort(byName), ...customEntries(lookup, 'background', locale)];
}

/** The subclasses of `classId`: the SRD ones, the index's, the user's own. */
export function subclassEntries(lookup: OriginLookup, classId: ClassId, locale: Locale): OriginEntry[] {
  const srd = lookup.catalog.file.subclasses
    .filter((s) => s.classId === classId)
    .map<OriginEntry>((s) => {
      const ref = srdRef(s.edition, s.id);
      // Found by the name of the same subclass in the other edition too ("Evoker" finds School of Evocation).
      const alias = findSubclass(lookup.catalog, subclassAliasRef(lookup.catalog, ref));
      const own = names(s.name, locale, aliasesOf(lookup.catalog, 'subclass', ref));
      const searchNames = alias ? [...own.searchNames, normalizeText(alias.name.en), normalizeText(alias.name.fr)] : own.searchNames;
      return {
        ref,
        tier: 'srd',
        edition: s.edition,
        ...own,
        summary: { kind: 'subclass', category: localized(s.category, locale), firstLevel: s.firstLevel },
        idea: ideaOf(lookup, 'subclass', ref, locale),
        searchNames,
        selfNames: searchNames,
        options: [],
      };
    });
  const index = [...lookup.catalog.indexSubclasses]
    .filter(([, e]) => e.classId === classId)
    .map(([ref, e]) => indexEntry(lookup, 'subclass', ref, e, locale));
  return [...srd.sort(byName), ...index.sort(byName), ...customEntries(lookup, 'subclass', locale, classId)];
}

/** Which entries a picker lists: all of them, or one tier only. */
export type TierFilter = 'all' | OriginTier;

/** A picker with more rows than this (entries and options) offers the filter by tier. */
export const TIER_FILTER_ABOVE = 12;

export interface OriginListFilter {
  /** The character's edition. */
  edition: OriginEdition;
  /** Also list the entries of the other edition (they come after, with a badge). */
  includeOtherEdition: boolean;
  query: string;
  /** Default: all. */
  tier?: TierFilter;
}

/** As the grimoire search: every word of the query is in the name, in French or in English, accents and case ignored. */
export function matchesOriginSearch(entry: OriginEntry, query: string): boolean {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return true;
  return entry.searchNames.some((name) => tokens.every((token) => name.includes(token)));
}

const inEdition = (entry: OriginEntry, edition: OriginEdition) => entry.edition === null || entry.edition === edition;

/**
 * The entry as a tier filter shows it: its options of that tier only, and the entry itself when it is of that
 * tier or still has such an option (a species of the SRD that has options of the index stays, as their family).
 */
function restrictToTier(entry: OriginEntry, tier: OriginTier): OriginEntry | null {
  const options = entry.options.filter((o) => o.tier === tier);
  if (entry.tier !== tier && options.length === 0) return null;
  if (options.length === entry.options.length) return entry;
  return { ...entry, options, searchNames: [...new Set([...entry.selfNames, ...options.flatMap((o) => o.searchNames)])] };
}

function applyTier(entries: readonly OriginEntry[], tier: TierFilter | undefined): OriginEntry[] {
  if (!tier || tier === 'all') return [...entries];
  return entries.flatMap((e) => restrictToTier(e, tier) ?? []);
}

/**
 * The entries to show: the character's edition (custom options for both editions included), then, when
 * asked, those of the other edition; each group keeps its order (SRD by name, then the index's, then custom).
 */
export function filterOriginEntries(entries: readonly OriginEntry[], filter: OriginListFilter): OriginEntry[] {
  const matching = applyTier(entries, filter.tier).filter((e) => matchesOriginSearch(e, filter.query));
  const own = matching.filter((e) => inEdition(e, filter.edition));
  if (!filter.includeOtherEdition) return own;
  return [...own, ...matching.filter((e) => !inEdition(e, filter.edition))];
}

/** How many entries of the other edition match the query (to offer "show the other edition"). */
export function countOtherEdition(entries: readonly OriginEntry[], filter: Omit<OriginListFilter, 'includeOtherEdition'>): number {
  return applyTier(entries, filter.tier).filter((e) => !inEdition(e, filter.edition) && matchesOriginSearch(e, filter.query)).length;
}

/** Rows of a picker by tier (each entry and each option is one), for the editions the picker shows. */
export function countTiers(entries: readonly OriginEntry[]): Record<OriginTier, number> {
  const counts: Record<OriginTier, number> = { srd: 0, index: 0, custom: 0 };
  for (const entry of entries) {
    counts[entry.tier] += 1;
    for (const option of entry.options) counts[option.tier] += 1;
  }
  return counts;
}

/** The tier filters worth offering: only when the list is long, and only the tiers that have something. */
export function tierFilterChoices(entries: readonly OriginEntry[]): TierFilter[] {
  const counts = countTiers(entries);
  const total = counts.srd + counts.index + counts.custom;
  if (total <= TIER_FILTER_ABOVE) return [];
  const present = (['srd', 'index', 'custom'] as const).filter((tier) => counts[tier] > 0);
  return present.length < 2 ? [] : ['all', ...present];
}
