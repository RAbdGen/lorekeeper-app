import type { Locale } from '../db/spells';

export type { Locale };

/** Locales the UI is translated into. Mirrors `LOCALES` in `src/db/spells.ts`. */
export const SUPPORTED_LOCALES = ['fr', 'en'] as const satisfies readonly Locale[];

/** What the user chose: a forced language, or `system` to follow the phone. */
export type LocalePreference = Locale | 'system';

export const LOCALE_PREFERENCES = ['system', 'fr', 'en'] as const satisfies readonly LocalePreference[];

/** Fallback when the phone language is neither French nor English. */
export const FALLBACK_LOCALE: Locale = 'en';

/** Key of the preference in `expo-sqlite/kv-store` (separate database, not the app schema). */
export const LOCALE_STORAGE_KEY = 'lorekeeper.locale';

export function isLocalePreference(value: unknown): value is LocalePreference {
  return typeof value === 'string' && (LOCALE_PREFERENCES as readonly string[]).includes(value);
}

/** Parses a raw stored value; anything unknown (or missing) means `system`. */
export function parseLocalePreference(raw: string | null | undefined): LocalePreference {
  return isLocalePreference(raw) ? raw : 'system';
}

/**
 * Resolves the UI locale. `systemLanguageCodes` are the phone's preferred
 * languages in order (`getLocales().map(l => l.languageCode)` from
 * expo-localization, e.g. `['de', 'fr']`). The first one that is French or
 * English wins; otherwise the fallback is English.
 */
export function resolveLocale(
  preference: LocalePreference,
  systemLanguageCodes: readonly (string | null | undefined)[],
): Locale {
  if (preference !== 'system') return preference;
  for (const code of systemLanguageCodes) {
    const language = code?.toLowerCase();
    if (language === 'fr' || language === 'en') return language;
  }
  return FALLBACK_LOCALE;
}
