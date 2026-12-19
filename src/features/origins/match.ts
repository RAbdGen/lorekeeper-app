import type { LocalizedText, OriginEdition } from '../../data/origins';
import { customOriginName } from '../../db/customOrigins';
import { srdRef } from '../../db/originRefs';
import type { ClassId } from '../../rules/classes';
import { normalizeText } from '../spells/normalize';
import type { NameAliases } from '../../data/officialIndex';
import { aliasesOf, aliasList, subclassAliasRef } from './aliases';
import {
  describeBackground,
  describeSpecies,
  describeSpeciesOption,
  describeSubclass,
  findCustom,
  findSubclass,
  type OriginCatalog,
  type OriginLookup,
} from './catalog';
import { speciesWithOption } from './resolve';

/** Words of a name, whatever their order and punctuation: "Elfe (Drow)" and "drow elfe" are the same key. */
export const nameKey = (name: string): string =>
  [...new Set(normalizeText(name).split(/[^\p{L}\p{N}]+/u))].filter((w) => w !== '').sort().join(' ');

const keysOf = (names: readonly string[]): Set<string> => new Set(names.map(nameKey).filter((k) => k !== ''));

/** Both names of a catalog entry. */
const bothNames = (name: { en: string; fr: string }): string[] => [name.en, name.fr];

/** Every way a species, with or without an option, can be written: "Drow", "Elf (Drow)", "drow elf"… */
function speciesForms(speciesNames: readonly [string, string], optionNames: readonly [string, string] | null): string[] {
  if (!optionNames) return [...speciesNames];
  return [0, 1].flatMap((i) => {
    const species = speciesNames[i];
    const option = optionNames[i];
    return [option, speciesWithOption(species, option), `${species} ${option}`];
  });
}

/**
 * The forms of an option from its aliases ("Drow", "Elf (Drow)", "elf drow"). An alias is explicit, so the bare
 * one counts even where the option's own bare name is too weak to name it.
 */
function aliasForms(species: LocalizedText, aliases: NameAliases | null): string[] {
  return (['en', 'fr'] as const).flatMap((l) => (aliases?.[l] ?? []).flatMap((a) => [a, speciesWithOption(species[l], a), `${species[l]} ${a}`]));
}

/**
 * Names (as comparison keys) of the species, and of its option, a character has chosen, in both languages. A
 * species alone is not its option ("Dwarf" is not "Hill Dwarf"): with an option, only the names that say the
 * option count. Empty when the choice does not resolve.
 */
export function speciesChoiceKeys(lookup: OriginLookup, speciesRef: string | null, optionRef: string | null): Set<string> {
  const catalogSpecies = describeSpecies(lookup.catalog, speciesRef);
  const customSpecies = catalogSpecies ? null : findCustom(lookup, speciesRef);
  const speciesNames: [string, string] | null = catalogSpecies
    ? [catalogSpecies.name.en, catalogSpecies.name.fr]
    : customSpecies?.kind === 'species'
      ? [customOriginName(customSpecies, 'en'), customOriginName(customSpecies, 'fr')]
      : null;
  if (!speciesNames) return new Set();
  if (optionRef === null) return keysOf([...speciesNames, ...aliasList(aliasesOf(lookup.catalog, 'species', speciesRef))]);
  const catalogOption = describeSpeciesOption(lookup.catalog, optionRef);
  if (catalogOption) {
    return catalogOption.speciesRef === speciesRef
      ? keysOf([
          ...speciesForms(speciesNames, [catalogOption.name.en, catalogOption.name.fr]),
          ...aliasForms({ en: speciesNames[0], fr: speciesNames[1] }, aliasesOf(lookup.catalog, 'species_option', optionRef)),
        ])
      : new Set();
  }
  const custom = findCustom(lookup, optionRef);
  if (custom?.kind === 'species_option' && custom.parentRef === speciesRef) {
    return keysOf(speciesForms(speciesNames, [customOriginName(custom, 'en'), customOriginName(custom, 'fr')]));
  }
  return new Set();
}

/** Names of a chosen background, in both languages. */
export function backgroundChoiceKeys(lookup: OriginLookup, ref: string | null): Set<string> {
  const entry = describeBackground(lookup.catalog, ref);
  if (entry) return keysOf([...bothNames(entry.name), ...aliasList(aliasesOf(lookup.catalog, 'background', ref))]);
  const custom = findCustom(lookup, ref);
  return custom?.kind === 'background' ? keysOf([customOriginName(custom, 'en'), customOriginName(custom, 'fr')]) : new Set();
}

/**
 * Names of a chosen subclass of `classId`, in both languages, with those of the same SRD subclass in the other
 * edition when it was renamed (see `SUBCLASS_ALIASES`).
 */
export function subclassChoiceKeys(lookup: OriginLookup, ref: string | null, classId: ClassId | null): Set<string> {
  const entry = describeSubclass(lookup.catalog, ref);
  if (entry) {
    if (entry.classId !== classId) return new Set();
    const alias = findSubclass(lookup.catalog, subclassAliasRef(lookup.catalog, ref));
    return keysOf([
      ...bothNames(entry.name),
      ...aliasList(aliasesOf(lookup.catalog, 'subclass', ref)),
      ...(alias ? bothNames(alias.name) : []),
    ]);
  }
  const custom = findCustom(lookup, ref);
  return custom?.kind === 'subclass' && custom.classId === classId
    ? keysOf([customOriginName(custom, 'en'), customOriginName(custom, 'fr')])
    : new Set();
}

/** Whether a text says one of the names in `keys`. */
export function textIsOneOf(keys: ReadonlySet<string>, text: string): boolean {
  const key = nameKey(text);
  return key !== '' && keys.has(key);
}

// ---------------------------------------------------------------------------
// Recognising a free text as a catalog entry (SRD or index)

/** The only target a name leads to, or null when it leads to none or to several. */
function unique<T>(targets: readonly T[], same: (a: T, b: T) => boolean): T | null {
  const first = targets[0];
  return first !== undefined && targets.every((t) => same(t, first)) ? first : null;
}

export interface RecognizedSpecies {
  speciesRef: string;
  optionRef: string | null;
}

/**
 * The species (and option) of `edition`, of the SRD or of the index, a text names exactly (accents, case,
 * order of the words and language ignored), when there is one and only one: "Hill Dwarf", "Elfe (Drow)",
 * "Drow". The names are tried first, then the aliases (explicit other names, see `aliasesOf`); a name that fits
 * several (an option name shared by two species) or none leaves the text free.
 */
export function recognizeSpecies(catalog: OriginCatalog, text: string, edition: OriginEdition): RecognizedSpecies | null {
  const key = nameKey(text);
  if (key === '') return null;
  const byName: RecognizedSpecies[] = [];
  const byAlias: RecognizedSpecies[] = [];
  const add = (into: RecognizedSpecies[], forms: readonly string[], found: RecognizedSpecies) => {
    if (keysOf(forms).has(key)) into.push(found);
  };
  for (const species of catalog.file.species) {
    if (species.edition !== edition) continue;
    const ref = srdRef(edition, species.id);
    add(byName, speciesForms([species.name.en, species.name.fr], null), { speciesRef: ref, optionRef: null });
    add(byAlias, aliasList(aliasesOf(catalog, 'species', ref)), { speciesRef: ref, optionRef: null });
    for (const option of species.options) {
      const optionRef = `${ref}/${option.id}`;
      const forms = keysOf(speciesForms([species.name.en, species.name.fr], [option.name.en, option.name.fr]));
      // "Black" or "Infernal" alone is too weak to name a species; "Drow" or "Hill Dwarf" is a name of its own.
      if (option.kind !== 'lineage' && option.kind !== 'subrace') {
        for (const bare of keysOf(bothNames(option.name))) forms.delete(bare);
      }
      add(byName, [...forms], { speciesRef: ref, optionRef });
      add(byAlias, aliasForms(species.name, aliasesOf(catalog, 'species_option', optionRef)), { speciesRef: ref, optionRef });
    }
  }
  // The index: species by their names, options by "Species (Option)" and, when their name says the species too
  // ("Hill Dwarf"), by their name alone. An index option has no kind to tell a lineage from a trait, so a bare
  // name that does not say its species is too weak, as "Black" or "Infernal" are (an alias can say it).
  for (const entry of catalog.index.entries) {
    if (entry.edition !== edition || (entry.kind !== 'species' && entry.kind !== 'species_option')) continue;
    if (entry.kind === 'species') {
      const ref = srdRef(edition, entry.id);
      if (catalog.species.has(ref)) continue;
      add(byName, speciesForms([entry.name.en, entry.name.fr], null), { speciesRef: ref, optionRef: null });
      add(byAlias, aliasList(entry.aliases), { speciesRef: ref, optionRef: null });
      continue;
    }
    const parentRef = srdRef(edition, entry.parentId ?? '');
    const optionRef = `${parentRef}/${entry.id}`;
    const parent = describeSpecies(catalog, parentRef);
    if (catalog.indexOptions.get(optionRef) !== entry || !parent) continue;
    const forms = keysOf(speciesForms([parent.name.en, parent.name.fr], [entry.name.en, entry.name.fr]));
    const sayingSpecies = (['en', 'fr'] as const).every((l) => speciesWithOption(parent.name[l], entry.name[l]) === entry.name[l]);
    if (!sayingSpecies) for (const bare of keysOf(bothNames(entry.name))) forms.delete(bare);
    add(byName, [...forms], { speciesRef: parentRef, optionRef });
    add(byAlias, aliasForms(parent.name, entry.aliases ?? null), { speciesRef: parentRef, optionRef });
  }
  const same = (a: RecognizedSpecies, b: RecognizedSpecies) => a.speciesRef === b.speciesRef && a.optionRef === b.optionRef;
  return unique(byName.length > 0 ? byName : byAlias, same);
}

export function recognizeBackground(catalog: OriginCatalog, text: string, edition: OriginEdition): string | null {
  const key = nameKey(text);
  if (key === '') return null;
  const entries = [
    ...catalog.file.backgrounds.filter((b) => b.edition === edition).map((b) => ({ ref: srdRef(edition, b.id), name: b.name })),
    ...[...catalog.indexBackgrounds].filter(([, b]) => b.edition === edition).map(([ref, b]) => ({ ref, name: b.name })),
  ];
  const byName = entries.filter((e) => keysOf(bothNames(e.name)).has(key)).map((e) => e.ref);
  const found = byName.length > 0 ? byName : entries.filter((e) => keysOf(aliasList(aliasesOf(catalog, 'background', e.ref))).has(key)).map((e) => e.ref);
  return unique(found, (a, b) => a === b);
}

/**
 * The subclass (SRD or index) of `classId` and `edition` a text names: by its name, else by one of its aliases,
 * else, for an SRD one, by the name of the same subclass in the other edition. The first step that finds
 * something decides: a name of the right edition wins over an alias, and two entries at the same step leave
 * the text free.
 */
export function recognizeSubclass(catalog: OriginCatalog, text: string, edition: OriginEdition, classId: ClassId): string | null {
  const key = nameKey(text);
  if (key === '') return null;
  const entries = [
    ...catalog.file.subclasses.filter((s) => s.edition === edition && s.classId === classId).map((s) => ({ ref: srdRef(edition, s.id), name: s.name })),
    ...[...catalog.indexSubclasses].filter(([, s]) => s.edition === edition && s.classId === classId).map(([ref, s]) => ({ ref, name: s.name })),
  ];
  const steps: ((e: (typeof entries)[number]) => string[])[] = [
    (e) => bothNames(e.name),
    (e) => aliasList(aliasesOf(catalog, 'subclass', e.ref)),
    (e) => {
      const alias = findSubclass(catalog, subclassAliasRef(catalog, e.ref));
      return alias ? bothNames(alias.name) : [];
    },
  ];
  for (const names of steps) {
    const found = entries.filter((e) => keysOf(names(e)).has(key)).map((e) => e.ref);
    if (found.length > 0) return unique(found, (a, b) => a === b);
  }
  return null;
}

/** The SRD entry (and species option) of the character's edition that the free text of a field names. */
export interface OriginSuggestion {
  ref: string;
  optionRef: string | null;
}

/**
 * What a picker offers at the top for the free text of the field ("Matches your sheet"): the one SRD entry of
 * the edition the text names exactly, never applied by itself. Null when there is none, or several.
 */
export function suggestOrigin(
  catalog: OriginCatalog,
  kind: 'species' | 'background' | 'subclass',
  text: string | null | undefined,
  edition: OriginEdition,
  classId?: ClassId | null,
): OriginSuggestion | null {
  const value = text?.trim() ?? '';
  if (value === '') return null;
  if (kind === 'species') {
    const found = recognizeSpecies(catalog, value, edition);
    return found ? { ref: found.speciesRef, optionRef: found.optionRef } : null;
  }
  const ref = kind === 'background' ? recognizeBackground(catalog, value, edition) : classId ? recognizeSubclass(catalog, value, edition, classId) : null;
  return ref ? { ref, optionRef: null } : null;
}
