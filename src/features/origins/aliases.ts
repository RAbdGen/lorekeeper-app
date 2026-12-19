import type { OriginEdition } from '../../data/origins';
import { parseOriginRef, srdRef } from '../../db/originRefs';
import type { NameAliases } from '../../data/officialIndex';
import type { ClassId } from '../../rules/classes';
import { findSpeciesOption, type OriginCatalog } from './catalog';

/**
 * The same SRD subclass under two names: the 2014 and the 2024 SRD renamed some of them (the Evoker is the
 * School of Evocation of 5.1). Only entries that are the same subclass of the same class are listed; the ones
 * that kept their name in both editions need nothing (matching by name finds them). A test checks each pair
 * against the catalog.
 */
export interface SubclassAlias {
  classId: ClassId;
  /** Catalog ids, unique within their edition. */
  ids: Record<OriginEdition, string>;
}

export const SUBCLASS_ALIASES: readonly SubclassAlias[] = [
  { classId: 'monk', ids: { '2014': 'way-of-the-open-hand', '2024': 'warrior-of-the-open-hand' } },
  { classId: 'sorcerer', ids: { '2014': 'draconic-bloodline', '2024': 'draconic-sorcery' } },
  { classId: 'warlock', ids: { '2014': 'the-fiend', '2024': 'fiend-patron' } },
  { classId: 'wizard', ids: { '2014': 'school-of-evocation', '2024': 'evoker' } },
];

/**
 * `srd:2014:school-of-evocation` gives `srd:2024:evoker`, and the reverse; null when the ref has no alias. Only
 * for SRD subclasses: the catalog decides, not the prefix of the ref (an index subclass, which has the same
 * prefix, never has an alias).
 */
export function subclassAliasRef(catalog: OriginCatalog, ref: string | null | undefined): string | null {
  const parsed = parseOriginRef(ref);
  if (parsed?.source !== 'srd' || parsed.optionId || !catalog.subclasses.has(ref ?? '')) return null;
  const alias = SUBCLASS_ALIASES.find((a) => a.ids[parsed.edition] === parsed.id);
  if (!alias) return null;
  const other: OriginEdition = parsed.edition === '2014' ? '2024' : '2014';
  const target = srdRef(other, alias.ids[other]);
  return catalog.subclasses.has(target) ? target : null;
}

export type AliasKind = 'species' | 'species_option' | 'background' | 'subclass';

/**
 * Other names of SRD entries (another translation, the form without an article, the name of the one who
 * follows it), keyed `<kind> <ref>`. They never show; they make the search, the recognition of a sheet's text
 * and the original text a form offers back find the entry. The SRD file itself is never edited. The aliases of
 * index entries are in the index. A test checks that every key exists and that no name or alias is shared by
 * two entries of the same edition and class.
 */
export const SRD_NAME_ALIASES: Readonly<Record<string, NameAliases>> = {
  'subclass srd:2024:path-of-the-berserker': { en: ['Berserker'] },
  'subclass srd:2024:college-of-lore': { en: ['Lore'], fr: ['Savoir'] },
  'subclass srd:2024:life-domain': { en: ['Life', 'Domain of Life'], fr: ['Vie', 'Domaine de Vie'] },
  'subclass srd:2024:circle-of-the-land': { en: ['Land'], fr: ['Terre'] },
  'subclass srd:2024:warrior-of-the-open-hand': { en: ['Open Hand'], fr: ['Paume'] },
  'subclass srd:2024:oath-of-devotion': { en: ['Devotion'], fr: ['Serment de la Dévotion'] },
  'subclass srd:2014:path-of-the-berserker': { en: ['Berserker'] },
  'subclass srd:2014:college-of-lore': { en: ['Lore'], fr: ['Savoir'] },
  'subclass srd:2014:life-domain': { en: ['Life', 'Domain of Life'], fr: ['Vie', 'Domaine de Vie'] },
  'subclass srd:2014:circle-of-the-land': { en: ['Land'], fr: ['Terre'] },
  'subclass srd:2014:way-of-the-open-hand': { en: ['Open Hand'], fr: ['Paume'] },
  'subclass srd:2014:oath-of-devotion': { en: ['Devotion'], fr: ['Serment de la Dévotion'] },
  'subclass srd:2014:the-fiend': { en: ['Fiend'], fr: ['Fiélon'] },
  'subclass srd:2014:school-of-evocation': { en: ['Evocation', 'Evoker'], fr: ['École d’Évocation', 'Évocateur'] },
  'species_option srd:2024:elf/wood-elf': { fr: ['Elfe des bois', 'Elfe sylvain'] },
  'species_option srd:2024:gnome/forest-gnome': { fr: ['Gnome sylvestre', 'Gnome des bois'] },
  'species_option srd:2014:halfling/lightfoot': { fr: ['Halfelin pied-léger'] },
};

/**
 * The aliases of an entry of the catalog, SRD or index; `ref` is an option ref for `species_option`. The SRD
 * table only applies to a ref the catalog's SRD really has (the catalog decides, not the prefix of the ref).
 */
export function aliasesOf(catalog: OriginCatalog, kind: AliasKind, ref: string | null | undefined): NameAliases | null {
  if (!ref) return null;
  const index =
    kind === 'species' ? catalog.indexSpecies : kind === 'species_option' ? catalog.indexOptions : kind === 'background' ? catalog.indexBackgrounds : catalog.indexSubclasses;
  const isSrd =
    kind === 'species' ? catalog.species.has(ref)
    : kind === 'species_option' ? findSpeciesOption(catalog, ref) !== null
    : kind === 'background' ? catalog.backgrounds.has(ref)
    : catalog.subclasses.has(ref);
  return index.get(ref)?.aliases ?? (isSrd ? (SRD_NAME_ALIASES[`${kind} ${ref}`] ?? null) : null);
}

/** The aliases in both languages, as a flat list. */
export const aliasList = (aliases: NameAliases | null | undefined): string[] => [...(aliases?.en ?? []), ...(aliases?.fr ?? [])];
