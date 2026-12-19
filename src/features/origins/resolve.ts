import type { OriginEdition } from '../../data/origins';
import { customOriginName } from '../../db/customOrigins';
import type { Locale } from '../../db/spells';
import type { ClassId } from '../../rules/classes';
import { normalizeText } from '../spells/normalize';
import { describeBackground, describeSpecies, describeSpeciesOption, describeSubclass, findCustom, localized, type OriginLookup } from './catalog';

/**
 * Where a label comes from:
 * - `srd`, `index`, `custom`: the ref resolved, the label is in the current language (custom: with the other
 *   language as fallback) and the detail page can open. This is the tier of the entry, found in the catalog,
 *   never read from the prefix of the ref (`srd:` is also the prefix of the index);
 * - `text`: no ref, or a ref the catalog no longer knows: the free text as stored (an imported sheet);
 * - `none`: nothing at all.
 */
export type LabelSource = 'srd' | 'index' | 'custom' | 'text' | 'none';

export interface ResolvedLabel {
  label: string;
  source: LabelSource;
  /** The ref to open in the detail page, when it resolved. */
  ref: string | null;
  /** Edition of a catalog entry or a custom option (null: both, or text). */
  edition: OriginEdition | null;
}

export interface ResolvedSpecies extends ResolvedLabel {
  /** The species alone, and the option alone (null when none or unresolved). */
  speciesLabel: string;
  optionLabel: string | null;
  optionRef: string | null;
}

const fromText = (text: string | null | undefined): ResolvedLabel => {
  const label = (text ?? '').trim();
  return { label, source: label === '' ? 'none' : 'text', ref: null, edition: null };
};

/**
 * "Elf (Drow)", but "High Elf" alone when the option name already says the
 * species (2014 subraces: "Hill Dwarf", "Rock Gnome").
 */
export function speciesWithOption(species: string, option: string | null): string {
  if (!option) return species;
  const words = normalizeText(option).split(' ');
  if (normalizeText(species).split(' ').every((w) => words.includes(w))) return option;
  return `${species} (${option})`;
}

export interface SpeciesFields {
  species: string;
  speciesRef: string | null;
  speciesOptionRef: string | null;
}

export function resolveSpecies(lookup: OriginLookup, fields: SpeciesFields, locale: Locale): ResolvedSpecies {
  const catalogSpecies = describeSpecies(lookup.catalog, fields.speciesRef);
  const found = catalogSpecies ? null : findCustom(lookup, fields.speciesRef);
  const custom = found?.kind === 'species' ? found : null;
  if (!catalogSpecies && !custom) {
    const text = fromText(fields.species);
    return { ...text, speciesLabel: text.label, optionLabel: null, optionRef: null };
  }
  const speciesLabel = catalogSpecies ? localized(catalogSpecies.name, locale) : customOriginName(custom!, locale);
  const catalogOption = describeSpeciesOption(lookup.catalog, fields.speciesOptionRef);
  const customOption = catalogOption ? null : findCustom(lookup, fields.speciesOptionRef);
  const optionLabel =
    catalogOption && catalogOption.speciesRef === fields.speciesRef
      ? localized(catalogOption.name, locale)
      : customOption && customOption.kind === 'species_option' && customOption.parentRef === fields.speciesRef
        ? customOriginName(customOption, locale)
        : null;
  // An option that no longer resolves: the stored text says more than the species alone.
  const text = fields.speciesOptionRef !== null && optionLabel === null ? fields.species.trim() : '';
  return {
    label: text !== '' ? text : speciesWithOption(speciesLabel, optionLabel),
    source: catalogSpecies ? catalogSpecies.tier : 'custom',
    ref: fields.speciesRef,
    edition: catalogSpecies ? catalogSpecies.edition : custom!.edition,
    speciesLabel,
    optionLabel,
    optionRef: optionLabel !== null ? fields.speciesOptionRef : null,
  };
}

export function resolveBackground(
  lookup: OriginLookup,
  fields: { background: string; backgroundRef: string | null },
  locale: Locale,
): ResolvedLabel {
  const entry = describeBackground(lookup.catalog, fields.backgroundRef);
  if (entry) return { label: localized(entry.name, locale), source: entry.tier, ref: fields.backgroundRef, edition: entry.edition };
  const custom = findCustom(lookup, fields.backgroundRef);
  if (custom?.kind === 'background') {
    return { label: customOriginName(custom, locale), source: 'custom', ref: fields.backgroundRef, edition: custom.edition };
  }
  return fromText(fields.background);
}

export function resolveSubclass(
  lookup: OriginLookup,
  fields: { subclass: string | null; subclassRef: string | null; classId: ClassId | null },
  locale: Locale,
): ResolvedLabel {
  // A subclass of another class is not this row's: the text is shown instead.
  const entry = describeSubclass(lookup.catalog, fields.subclassRef);
  if (entry && entry.classId === fields.classId) {
    return { label: localized(entry.name, locale), source: entry.tier, ref: fields.subclassRef, edition: entry.edition };
  }
  const custom = findCustom(lookup, fields.subclassRef);
  if (custom?.kind === 'subclass' && custom.classId === fields.classId) {
    return { label: customOriginName(custom, locale), source: 'custom', ref: fields.subclassRef, edition: custom.edition };
  }
  return fromText(fields.subclass);
}
