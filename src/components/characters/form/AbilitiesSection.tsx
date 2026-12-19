import { View } from 'react-native';

import { TextField } from '@/components/ui';
import { useT } from '@/i18n';
import { ABILITIES, abilityModifier, formatModifier } from '@/rules';

import { styles } from './styles';
import type { SectionProps } from './types';

export function AbilitiesSection({ draft, update, errorText, derived }: SectionProps) {
  const { t } = useT();
  return (
    <View style={styles.grid3}>
      {ABILITIES.map((ability) => (
        <View key={ability} style={styles.gridCell}>
          <TextField
            label={t(`ability.${ability}.name`)}
            value={draft.abilities[ability]}
            onChangeText={(value) => update((d) => ({ ...d, abilities: { ...d.abilities, [ability]: value } }))}
            keyboardType="number-pad"
            numeric
            maxLength={2}
            error={errorText(`abilities.${ability}`)}
            hint={formatModifier(abilityModifier(derived.scores[ability]))}
          />
        </View>
      ))}
    </View>
  );
}
