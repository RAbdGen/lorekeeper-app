import { useCallback, useSyncExternalStore } from 'react';

import { className } from '@/features/characters/className';
import { useLocale, useT } from '@/i18n';
import { getCustomClasses, onCustomClassesChange, type ClassId, type CustomClasses } from '@/rules';

/** The user's own classes, followed: the screen renders again when one changes. */
export const useCustomClasses = (): CustomClasses => useSyncExternalStore(onCustomClassesChange, getCustomClasses);

/** Names of the classes in the current language, the user's own included. The only way a screen names a class. */
export function useClassName(): (id: ClassId) => string {
  const { t } = useT();
  const { locale } = useLocale();
  const classes = useCustomClasses();
  return useCallback((id) => className(id, classes, t, locale), [classes, t, locale]);
}
