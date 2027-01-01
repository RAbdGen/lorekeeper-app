import { loadSrdEquipment, type Weapon } from '../../data/equipment';
import type { Locale } from '../../db/spells';
import type { AbilityScores } from '../../rules/abilities';
import { weaponBuild } from '../../rules/weapons';
import { localized } from '../origins/catalog';
import { emptyAttackDraft, type AttackDraft } from './form';

/** "Finesse, Light, Thrown (20/60 ft)", "Versatile (1d10)". */
function weaponNotes(weapon: Weapon, locale: Locale): string {
  const { weaponProperties } = loadSrdEquipment();
  return weapon.properties
    .map((id) => {
      const name = localized(weaponProperties.find((p) => p.id === id)?.name, locale);
      const detail =
        id === 'versatile'
          ? weapon.versatile
          : weapon.range && (id === 'thrown' || id === 'ammunition')
            ? `${localized(weapon.range.text, locale)} ${locale === 'fr' ? 'm' : 'ft'}`
            : null;
      return detail ? `${name} (${detail})` : name;
    })
    .join(', ');
}

/** The attack of a weapon of the SRD, worked out from the scores of the character. */
export const weaponAttack = (weapon: Weapon, scores: AbilityScores, locale: Locale, key?: string): AttackDraft => ({
  ...emptyAttackDraft(),
  ...(key && { key }),
  name: localized(weapon.name, locale),
  notes: weaponNotes(weapon, locale),
  build: weaponBuild(weapon, scores),
});
