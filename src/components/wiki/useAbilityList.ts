import { useCallback } from 'react';

import { cardAbilities, loadSrdClassesIndex, type PrimaryAbility } from '@/data/classes';
import { useT } from '@/i18n';

/** "Strength or Dexterity" (Fighter), "Dexterity and Wisdom" (Monk). */
export function useAbilityList(): (primary: PrimaryAbility) => string {
  const { t } = useT();
  return useCallback(
    (primary) => primary.abilities.map((a) => t(`ability.${a}.name`)).join(t(primary.mode === 'all' ? 'wiki.and' : 'wiki.or')),
    [t],
  );
}

/** "d12 · Strength, then Constitution": hit die, then the abilities of `cardAbilities`. */
export function useClassCardLine(): (id: string) => string {
  const { t } = useT();
  const abilities = useAbilityList();
  return useCallback(
    (id) => {
      const c = loadSrdClassesIndex().classes.find((x) => x.id === id);
      if (!c) return '';
      const { main, then: secondary } = cardAbilities(c);
      const params = { die: c.hitDie, abilities: abilities(main), secondary: abilities({ abilities: secondary, mode: 'all' }) };
      return t(secondary.length > 0 ? 'wiki.class.cardLineThen' : 'wiki.class.cardLine', params);
    },
    [t, abilities],
  );
}
