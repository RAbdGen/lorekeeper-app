import { View } from 'react-native';

import { TextField } from '@/components/ui';
import { COINS } from '@/db';
import { useT } from '@/i18n';

import { styles } from './styles';
import type { SectionProps } from './types';

export function InventorySection({ draft, update, errorText }: SectionProps) {
  const { t } = useT();
  return (
    <>
      <View style={styles.coins}>
        {COINS.map((coin) => (
          <TextField
            key={coin}
            label={t(`coin.${coin}.abbr`)}
            value={draft.coins[coin]}
            onChangeText={(value) => update((d) => ({ ...d, coins: { ...d.coins, [coin]: value } }))}
            keyboardType="number-pad"
            numeric
            maxLength={7}
            placeholder="0"
            error={errorText(`coins.${coin}`)}
            style={styles.flex}
          />
        ))}
      </View>
      <TextField
        label={t('characterForm.equipment')}
        value={draft.equipment}
        onChangeText={(equipment) => update((d) => ({ ...d, equipment }))}
        multiline
      />
    </>
  );
}
