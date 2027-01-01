import { useCallback } from 'react';

import type { CharacterAttack } from '@/db';
import { useT } from '@/i18n';
import { attackNumbers, findDice, formatFormula, withMartialArts, type DamagePart, type DiceFormula } from '@/rules';

export interface AttackLine {
  /** null: no attack roll. */
  bonus: number | null;
  /** "1d8 + 3 tranchants + 2d6 feu", or the text typed by hand. */
  damage: string;
  rolls: (DiceFormula & { type?: string })[];
}

/** The numbers of an attack as shown and rolled: worked out from the sheet, or as typed by hand. */
export function useAttackLine(): (
  attack: Pick<CharacterAttack, 'attackBonus' | 'damage' | 'damageType' | 'build'>,
  sheet: Parameters<typeof withMartialArts>[1],
  proficiency: number,
) => AttackLine {
  const { t } = useT();
  return useCallback(
    (attack, sheet, proficiency) => {
      if (!attack.build) {
        return {
          bonus: attack.attackBonus,
          damage: [attack.damage, attack.damageType].filter((s) => s !== '').join(' '),
          rolls: findDice(attack.damage),
        };
      }
      const { bonus, damage } = attackNumbers(withMartialArts(attack.build, sheet), sheet.abilities, proficiency);
      const typeOf = (part: DamagePart) => (part.type ? t(`damageType.${part.type}`).toLowerCase() : undefined);
      return {
        bonus,
        damage: damage.map((part) => [formatFormula(part.formula) || '0', typeOf(part)].filter(Boolean).join(' ')).join(' + '),
        rolls: damage.map((part) => ({ ...part.formula, type: typeOf(part) })),
      };
    },
    [t],
  );
}
