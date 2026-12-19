import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { colors, radii, spacing, type Theme } from '@/theme';
import { ThemePreview } from './ThemePreview';

interface ThemeOptionProps {
  theme: Theme;
  name: string;
  /** Badge under the name: "Current", "Next launch". */
  badge?: string;
  selected: boolean;
  width: number;
  accessibilityLabel: string;
  onSelect: () => void;
}

/** One preset of the grid: preview, name, a check when chosen. A radio of the theme radio group. */
export function ThemeOption({ theme, name, badge, selected, width, accessibilityLabel, onSelect }: ThemeOptionProps) {
  return (
    <PressableScale
      onPress={onSelect}
      pressedScale={0.97}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={accessibilityLabel}
      style={[styles.option, { width }, selected && styles.selected]}
    >
      <ThemePreview theme={theme} />
      <View style={styles.caption}>
        <Text variant="smallStrong" numberOfLines={2} style={styles.name}>
          {name}
        </Text>
        {selected ? <Icon name="check" color={colors.accent} size={18} /> : null}
      </View>
      {badge ? (
        <Text variant="caption" color="textMuted" numberOfLines={2}>
          {badge}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  option: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  caption: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 20 },
  name: { flex: 1 },
});
