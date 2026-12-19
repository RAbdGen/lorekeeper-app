import type { OriginEdition } from '../../data/origins';
import { customOriginName, type CustomOrigin } from '../../db/customOrigins';
import type { Locale } from '../../db/spells';
import { CLASS_IDS, type ClassId } from '../../rules/classes';
import { normalizeText, searchTokens } from '../spells/normalize';
import { describeSpecies, findCustom, localized, type OriginLookup } from './catalog';

/** A species and the user's options under it. */
export interface CustomSpeciesGroup {
  /** Ref of the species. */
  ref: string;
  /** Empty when the species is no longer in the catalog. */
  label: string;
  edition: OriginEdition | null;
  /** The species itself when it is the user's; null for an SRD species that only carries custom options. */
  origin: CustomOrigin | null;
  options: CustomOrigin[];
}

export interface CustomOriginGroups {
  species: CustomSpeciesGroup[];
  backgrounds: CustomOrigin[];
  /** In the order of `classIds`, without the empty ones. */
  subclasses: { classId: ClassId; items: CustomOrigin[] }[];
  /** Options found (a species listed only for its options does not count). */
  count: number;
}

/**
 * The user's own options for "my options": species with their options under them (SRD species included when
 * they have some), backgrounds, subclasses by class, each sorted by name in the current language. The
 * search matches the names in both languages; a species that matches keeps all its options.
 */
export function customOriginGroups(lookup: OriginLookup, locale: Locale, query: string, classIds: readonly ClassId[] = CLASS_IDS): CustomOriginGroups {
  const tokens = searchTokens(query);
  const matches = (names: readonly string[]) =>
    names.some((name) => {
      const normalized = normalizeText(name);
      return tokens.every((token) => normalized.includes(token));
    });
  const matchesOrigin = (o: CustomOrigin) => matches([o.name.fr, o.name.en]);
  const nameOf = (o: CustomOrigin) => normalizeText(customOriginName(o, locale));
  const sortByName = (list: CustomOrigin[]) => list.sort((a, b) => (nameOf(a) < nameOf(b) ? -1 : nameOf(a) > nameOf(b) ? 1 : 0));

  const all = [...lookup.customs.values()];
  const ofKind = (kind: CustomOrigin['kind']) => all.filter((o) => o.kind === kind);

  const refs = new Set(all.flatMap((o) => (o.kind === 'species' ? [o.ref] : o.kind === 'species_option' && o.parentRef ? [o.parentRef] : [])));
  const species = [...refs]
    .flatMap((ref): CustomSpeciesGroup[] => {
      const origin = findCustom(lookup, ref);
      const srd = describeSpecies(lookup.catalog, ref);
      const names = origin ? [origin.name.fr, origin.name.en] : srd ? [srd.name.fr, srd.name.en] : [];
      const speciesMatches = tokens.length === 0 || matches(names);
      const options = sortByName(ofKind('species_option').filter((o) => o.parentRef === ref && (speciesMatches || matchesOrigin(o))));
      if (!speciesMatches && options.length === 0) return [];
      const label = origin ? customOriginName(origin, locale) : srd ? localized(srd.name, locale) : '';
      return [{ ref, label, edition: origin ? origin.edition : (srd?.edition ?? null), origin, options }];
    })
    .sort((a, b) => {
      const x = normalizeText(a.label);
      const y = normalizeText(b.label);
      return x < y ? -1 : x > y ? 1 : 0;
    });

  const backgrounds = sortByName(ofKind('background').filter(matchesOrigin));
  const subclasses = classIds.flatMap((classId) => {
    const items = sortByName(ofKind('subclass').filter((o) => o.classId === classId && matchesOrigin(o)));
    return items.length > 0 ? [{ classId, items }] : [];
  });

  const count =
    species.reduce((sum, g) => sum + (g.origin ? 1 : 0) + g.options.length, 0) +
    backgrounds.length +
    subclasses.reduce((sum, g) => sum + g.items.length, 0);
  return { species, backgrounds, subclasses, count };
}
