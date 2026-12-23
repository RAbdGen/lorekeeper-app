import { useMemo } from 'react';

import { useLocale } from '@/i18n';
import { CLASS_IDS, classIdsByName, type ClassId } from '@/rules';

import { useClassName, useCustomClasses } from './useClassName';

/** The classes, the user's own included, in the order of their names in the current language: what every list of classes shows. */
export function useClassIds(): ClassId[] {
  const { locale } = useLocale();
  const nameOf = useClassName();
  const custom = useCustomClasses();
  return useMemo(() => classIdsByName(nameOf, locale, [...CLASS_IDS, ...custom.keys()]), [nameOf, locale, custom]);
}
