import { StyleSheet, Switch, View } from 'react-native';

import { Text } from '@/components/ui';
import { useT } from '@/i18n';
import { colors, spacing } from '@/theme';

/** "Hide the non-SRD options", above a list that has some. */
export function HideNonSrdRow({ value, onChange }: { value: boolean; onChange: (hide: boolean) => void }) {
  const { t } = useT();
  return (
    <View style={styles.row}>
      <Text variant="small" style={styles.flex}>
        {t('origins.official.hide')}
      </Text>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={t('origins.official.hide')}
        trackColor={{ true: colors.accent, false: colors.borderStrong }}
        thumbColor={colors.switchThumb}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  flex: { flex: 1 },
});
