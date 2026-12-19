import type { ClassFeature, ClassIndexEntry, FeatCategory, FeatIndexEntry, SrdClass } from '../../data/classes';
import type { LocalizedText } from '../../data/origins';
import type { Locale } from '../../db/spells';
import { localized } from '../origins/catalog';
import { normalizeText, searchTokens } from '../spells/normalize';

/** As the grimoire search: every word of the query is in the name, in French or in English, accents and case ignored. */
export function matchesName(name: LocalizedText, query: string): boolean {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return true;
  const names = [normalizeText(name.en), normalizeText(name.fr)];
  return names.some((n) => tokens.every((token) => n.includes(token)));
}

const byLocalName = (locale: Locale) => (a: { name: LocalizedText }, b: { name: LocalizedText }) =>
  localized(a.name, locale).localeCompare(localized(b.name, locale), locale);

/** The classes matching the query, by name in `locale`. */
export function filterClasses<T extends Pick<ClassIndexEntry, 'name'>>(classes: readonly T[], query: string, locale: Locale): T[] {
  return classes.filter((c) => matchesName(c.name, query)).sort(byLocalName(locale));
}

/** The order of the sections of the feat list. */
export const FEAT_CATEGORIES: readonly FeatCategory[] = ['origin', 'general', 'fighting-style', 'epic-boon'];

export interface FeatSection {
  category: FeatCategory;
  feats: FeatIndexEntry[];
}

/** The feats matching the query, by category (in the order of `FEAT_CATEGORIES`, empty ones left out), then by name. */
export function featSections(feats: readonly FeatIndexEntry[], query: string, locale: Locale): FeatSection[] {
  const matching = feats.filter((f) => matchesName(f.name, query)).sort(byLocalName(locale));
  return FEAT_CATEGORIES.map((category) => ({ category, feats: matching.filter((f) => f.category === category) })).filter(
    (s) => s.feats.length > 0,
  );
}

export interface LevelFeature {
  feature: ClassFeature;
  /** What the features table adds in parentheses ("two uses"). */
  note: LocalizedText | null;
  /** The feature was already gained at an earlier level: show its name and note, not its text again. */
  repeat: boolean;
}

export interface LevelGroup {
  level: number;
  proficiencyBonus: number;
  features: LevelFeature[];
  /** The row says "Subclass feature": see the subclass. */
  subclassFeature: boolean;
}

/**
 * The features of a class by level, as its features table lists them. A level that gains nothing is left out.
 * A feature listed again at a later level (Ability Score Improvement, Extra Attack) is marked `repeat`.
 */
export function classFeaturesByLevel(cls: Pick<SrdClass, 'levels' | 'features'>): LevelGroup[] {
  const byId = new Map(cls.features.map((f) => [f.id, f]));
  const seen = new Set<string>();
  const groups: LevelGroup[] = [];
  for (const row of [...cls.levels].sort((a, b) => a.level - b.level)) {
    const features = row.features.flatMap<LevelFeature>(({ id, note }) => {
      const feature = byId.get(id);
      if (!feature) return [];
      const repeat = seen.has(id);
      seen.add(id);
      return [{ feature, note, repeat }];
    });
    if (features.length > 0 || row.subclassFeature) {
      groups.push({ level: row.level, proficiencyBonus: row.proficiencyBonus, features, subclassFeature: row.subclassFeature });
    }
  }
  return groups;
}
