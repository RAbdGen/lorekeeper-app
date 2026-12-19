import { useMemo } from 'react';

import { useLocale, useT } from '@/i18n';
import { classIdsByName, type ClassId } from '@/rules';

/** The classes in the order of their names in the current language: what every list of classes shows. */
export function useClassIds(): ClassId[] {
  const { t } = useT();
  const { locale } = useLocale();
  return useMemo(() => classIdsByName((id) => t(`class.${id}`), locale), [t, locale]);
}
