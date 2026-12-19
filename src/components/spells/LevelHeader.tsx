import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

interface LevelHeaderProps {
  level: number;
  count: number;
}

/** Section header of the grimoire list (sticky): "Niveau 3" and how many spells follow. */
export const LevelHeader = memo(function LevelHeader({ level, count }: LevelHeaderProps) {
  const { t } = useT();
  const title = level === 0 ? t('spellLevel.cantrip') : t('spellLevel.level', { level });
  return (
    <View style={styles.header} accessibilityRole="header">
      <Text variant="headline" color="accent">
        {title}
      </Text>
      <View style={styles.rule} />
      <Text variant="caption" color="textFaint">
        {count}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
  },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
});
