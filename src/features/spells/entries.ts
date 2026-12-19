import type { Locale, SpellEdition, SpellSchool, SpellSource, SpellSummary } from '../../db/spells';
import type { ClassId } from '../../rules/classes';
import { normalizeText } from './normalize';

/** Text shown in a list row, in one locale (with the repository's language fallback applied). */
export interface SpellRowText {
  name: string;
  castingTime: string;
  range: string;
  duration: string;
}

/**
 * A spell as the grimoire list needs it: language-neutral data plus the row
 * text and a normalised search key in **both** locales, so that the search
 * finds "Boule de feu" and "Fireball" whatever the UI language.
 */
export interface SpellEntry {
  id: number;
  slug: string;
  level: number;
  school: SpellSchool;
  ritual: boolean;
  concentration: boolean;
  classes: readonly ClassId[];
  source: SpellSource;
  edition: SpellEdition;
  text: Record<Locale, SpellRowText>;
  /** Normalised names, for search and for sorting. */
  searchName: Record<Locale, string>;
}

function rowText(summary: SpellSummary): SpellRowText {
  return {
    name: summary.name,
    castingTime: summary.castingTime,
    range: summary.range,
    duration: summary.duration,
  };
}

/**
 * Merges `listSpells` results of each locale (same spells, text with fallback)
 * into one entry per spell.
 */
export function buildSpellEntries(byLocale: Record<Locale, readonly SpellSummary[]>): SpellEntry[] {
  const merged = new Map<number, { base: SpellSummary; fr?: SpellSummary; en?: SpellSummary }>();
  for (const locale of ['fr', 'en'] as const) {
    for (const summary of byLocale[locale]) {
      const slot = merged.get(summary.id) ?? { base: summary };
      slot[locale] = summary;
      merged.set(summary.id, slot);
    }
  }
  const entries: SpellEntry[] = [];
  for (const { base, fr, en } of merged.values()) {
    const text = { fr: rowText(fr ?? base), en: rowText(en ?? base) };
    entries.push({
      id: base.id,
      slug: base.slug,
      level: base.level,
      school: base.school,
      ritual: base.ritual,
      concentration: base.concentration,
      classes: base.classes,
      source: base.source,
      edition: base.edition,
      text,
      searchName: { fr: normalizeText(text.fr.name), en: normalizeText(text.en.name) },
    });
  }
  return entries;
}
