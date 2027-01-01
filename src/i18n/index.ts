import './instance'; // initialises i18next as a side effect

export { useTranslation as useT } from 'react-i18next';
export { i18n, getLocale, setLocalePreference } from './instance';
export { useLocale, type UseLocale } from './useLocale';
export { bulletList } from './bulletList';
export { sortByLabel } from './sortByLabel';
export { catalogs, type Catalog } from './catalogs';
export {
  SUPPORTED_LOCALES,
  LOCALE_PREFERENCES,
  resolveLocale,
  type Locale,
  type LocalePreference,
} from './locale';
