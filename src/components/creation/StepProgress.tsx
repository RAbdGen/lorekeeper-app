import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

interface StepProgressProps {
  /** From 1. */
  index: number;
  count: number;
  /** Title of the step. */
  step: string;
}

/** Where the user is: one bar, its text, and the title of the step. Read as one progress bar. */
export function StepProgress({ index, count, step }: StepProgressProps) {
  const { t } = useT();
  const label = t('creation.progressLabel', { index, count, step });
  return (
    <View style={styles.container}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: count, now: index, text: t('creation.progress', { index, count }) }}
        style={styles.progress}
      >
        <Text variant="label" color="textMuted">
          {t('creation.progress', { index, count })}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(index / count) * 100}%` }]} />
        </View>
      </View>
      <Text variant="title" accessibilityRole="header">
        {step}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  progress: { gap: spacing.xs },
  track: { height: 6, borderRadius: radii.pill, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radii.pill, backgroundColor: colors.accent },
});
