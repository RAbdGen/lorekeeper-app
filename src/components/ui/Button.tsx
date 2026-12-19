import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, hitTarget, radii, spacing, type ColorToken } from '@/theme';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  /** Stretch to the parent width. */
  block?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const FOREGROUND: Record<Variant, ColorToken> = {
  primary: 'onAccent',
  secondary: 'accent',
  ghost: 'textMuted',
  danger: 'danger',
};

/** Pill button. Primary is filled gold; secondary and danger are outlined; ghost is text only. */
export function Button({
  label,
  onPress,
  variant = 'secondary',
  icon,
  disabled = false,
  busy = false,
  block = false,
  compact = false,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const fg = FOREGROUND[variant];
  const inactive = disabled || busy;
  return (
    <PressableScale
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy }}
      hitSlop={compact ? { top: 6, bottom: 6 } : undefined}
      style={[
        styles.base,
        compact && styles.compact,
        styles[variant],
        block && styles.block,
        inactive && styles.inactive,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={colors[fg]} size="small" />
      ) : icon ? (
        <View>
          <Icon name={icon} color={colors[fg]} size={compact ? 16 : 18} />
        </View>
      ) : null}
      <Text variant={compact ? 'label' : 'bodyStrong'} color={fg} style={styles.label}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: hitTarget,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  compact: { minHeight: 36, paddingHorizontal: spacing.md, gap: spacing.xs },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  secondary: { borderColor: colors.accent },
  ghost: {},
  danger: { borderColor: colors.danger, backgroundColor: colors.dangerSubtle },
  label: { flexShrink: 1, textAlign: 'center' },
  block: { alignSelf: 'stretch' },
  inactive: { opacity: 0.5 },
});
