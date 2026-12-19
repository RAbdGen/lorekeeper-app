import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { getPreference, setLocalePreference, subscribePreference } from './instance';
import type { Locale, LocalePreference } from './locale';

export interface UseLocale {
  /** Resolved UI language; pass it to the `src/db` repositories. */
  locale: Locale;
  /** What the user chose (`system`, `fr` or `en`). */
  preference: LocalePreference;
  setPreference: (preference: LocalePreference) => Promise<void>;
}

export function useLocale(): UseLocale {
  const { i18n } = useTranslation(); // re-renders when the language changes
  const preference = useSyncExternalStore(subscribePreference, getPreference);
  return {
    locale: i18n.language === 'fr' ? 'fr' : 'en',
    preference,
    setPreference: setLocalePreference,
  };
}
