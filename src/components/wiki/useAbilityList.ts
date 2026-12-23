import { useCallback } from 'react';

import { cardAbilities, loadSrdClassesIndex, type PrimaryAbility } from '@/data/classes';
import { useCustomClasses } from '@/hooks/useClassName';
import { useT } from '@/i18n';
import type { ClassId } from '@/rules';

/** "Strength or Dexterity" (Fighter), "Dexterity and Wisdom" (Monk). */
export function useAbilityList(): (primary: PrimaryAbility) => string {
  const { t } = useT();
  return useCallback(
    (primary) => primary.abilities.map((a) => t(`ability.${a}.name`)).join(t(primary.mode === 'all' ? 'wiki.and' : 'wiki.or')),
    [t],
  );
}

/** "d12 · Strength, then Constitution": hit die, then the abilities of `cardAbilities`, or those of a class of the user. */
export function useClassCardLine(): (id: ClassId) => string {
  const { t } = useT();
  const abilities = useAbilityList();
  const custom = useCustomClasses();
  return useCallback(
    (id) => {
      const own = custom.get(id);
      if (own) return [`d${own.hitDie}`, ...own.primaryAbilities.map((a) => t(`ability.${a}.name`))].join(' · ');
      const c = loadSrdClassesIndex().classes.find((x) => x.id === id);
      if (!c) return '';
      const { main, then: secondary } = cardAbilities(c);
      const params = { die: c.hitDie, abilities: abilities(main), secondary: abilities({ abilities: secondary, mode: 'all' }) };
      return t(secondary.length > 0 ? 'wiki.class.cardLineThen' : 'wiki.class.cardLine', params);
    },
    [t, abilities, custom],
  );
}
