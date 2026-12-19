import { Switch, View } from 'react-native';

import { Text } from '@/components/ui';
import { useT } from '@/i18n';
import { ABILITIES, abilityModifier, checkBonus, type Ability } from '@/rules';
import { colors } from '@/theme';

import { Hint, OverrideField } from './parts';
import { styles } from './styles';
import type { SectionProps } from './types';

export function SavesSection({ draft, update, errorText, derived }: SectionProps) {
  const { t } = useT();
  return (
    <>
      {ABILITIES.map((ability: Ability) => {
        const s = draft.savingThrows[ability];
        const computed = checkBonus(abilityModifier(derived.scores[ability]), derived.pb, s.proficient ? 1 : 0);
        return (
          <View key={ability} style={styles.checkRow}>
            <View style={styles.flex}>
              <Text variant="body">{t(`ability.${ability}.name`)}</Text>
              <View style={styles.switchInline}>
                <Switch
                  value={s.proficient}
                  onValueChange={(proficient) =>
                    update((d) => ({ ...d, savingThrows: { ...d.savingThrows, [ability]: { ...s, proficient } } }))
                  }
                  accessibilityLabel={`${t(`ability.${ability}.name`)}, ${t('characterForm.proficient')}`}
                  trackColor={{ true: colors.accent, false: colors.borderStrong }}
                  thumbColor={colors.switchThumb}
                />
                <Text variant="caption" color="textMuted">
                  {t('characterForm.proficient')}
                </Text>
              </View>
            </View>
            <OverrideField
              label={t(`ability.${ability}.name`)}
              value={s.override}
              onChange={(override) =>
                update((d) => ({ ...d, savingThrows: { ...d.savingThrows, [ability]: { ...s, override } } }))
              }
              computed={computed}
              error={errorText(`savingThrows.${ability}`)}
            />
          </View>
        );
      })}
      <Hint>{t('characterForm.overrideHint')}</Hint>
    </>
  );
}
