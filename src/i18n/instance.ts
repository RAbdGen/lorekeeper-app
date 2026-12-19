import { getLocales } from 'expo-localization';
import Storage from 'expo-sqlite/kv-store';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { catalogs, type Catalog } from './catalogs';
import {
  FALLBACK_LOCALE,
  LOCALE_STORAGE_KEY,
  parseLocalePreference,
  resolveLocale,
  type Locale,
  type LocalePreference,
} from './locale';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: Catalog };
  }
}

function readPreference(): LocalePreference {
  try {
    return parseLocalePreference(Storage.getItemSync(LOCALE_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

function systemLanguageCodes(): (string | null)[] {
  try {
    return getLocales().map((l) => l.languageCode);
  } catch {
    return [];
  }
}

let preference = readPreference();
const listeners = new Set<() => void>();

export const i18n = createInstance();

void i18n.use(initReactI18next).init({
  lng: resolveLocale(preference, systemLanguageCodes()),
  fallbackLng: FALLBACK_LOCALE,
  resources: {
    fr: { translation: catalogs.fr },
    en: { translation: catalogs.en },
  },
  interpolation: { escapeValue: false }, // React Native does not need HTML escaping
  initAsync: false, // bundled resources: init synchronously so the first render is translated
});

export function getPreference(): LocalePreference {
  return preference;
}

export function subscribePreference(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Current UI locale (snapshot; components should use `useLocale`). */
export function getLocale(): Locale {
  return i18n.language === 'fr' ? 'fr' : 'en';
}

/** Persists the preference (kv-store, not the SQLite schema) and switches language. */
export async function setLocalePreference(next: LocalePreference): Promise<void> {
  preference = next;
  listeners.forEach((l) => l());
  await i18n.changeLanguage(resolveLocale(next, systemLanguageCodes()));
  try {
    await Storage.setItem(LOCALE_STORAGE_KEY, next);
  } catch {
    // Best effort: the language still changed for this session.
  }
}
