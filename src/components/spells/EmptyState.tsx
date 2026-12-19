import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { Icon, PressableScale, Text } from '@/components/ui';
import { colors, radii, screenGutter, spacing } from '@/theme';

interface EmptyStateProps {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Secondary link, e.g. "3 results in 2014". */
  hintLabel?: string;
  onHint?: () => void;
}

/** Shown when no spell matches, with a way back to the full list. */
export function EmptyState({ title, body, actionLabel, onAction, hintLabel, onHint }: EmptyStateProps) {
  return (
    <Animated.View entering={FadeIn.duration(220).reduceMotion(ReduceMotion.System)} style={styles.container}>
      <View style={styles.icon}>
        <Icon name="search" color={colors.textMuted} size={26} />
      </View>
      <Text variant="headline" style={styles.center}>
        {title}
      </Text>
      <Text variant="body" color="textMuted" style={styles.center}>
        {body}
      </Text>
      {actionLabel && onAction ? (
        <PressableScale onPress={onAction} accessibilityRole="button" style={styles.action}>
          <Text variant="bodyStrong" color="accent">
            {actionLabel}
          </Text>
        </PressableScale>
      ) : null}
      {hintLabel && onHint ? (
        <PressableScale
          onPress={onHint}
          accessibilityRole="link"
          hitSlop={{ top: 8, bottom: 8 }}
          style={styles.hint}
        >
          <Text variant="label" color="accent" style={styles.center}>
            {hintLabel}
          </Text>
        </PressableScale>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: screenGutter + spacing.lg,
    paddingTop: spacing.xxxl,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  center: { textAlign: 'center' },
  hint: { marginTop: spacing.sm, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  action: {
    marginTop: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.accent,
  },
});
