import { useCallback } from 'react';

import type { PrimaryAbility } from '@/data/classes';
import { useT } from '@/i18n';

/** "Strength or Dexterity" (Fighter), "Dexterity and Wisdom" (Monk). */
export function useAbilityList(): (primary: PrimaryAbility) => string {
  const { t } = useT();
  return useCallback(
    (primary) => primary.abilities.map((a) => t(`ability.${a}.name`)).join(t(primary.mode === 'all' ? 'wiki.and' : 'wiki.or')),
    [t],
  );
}
