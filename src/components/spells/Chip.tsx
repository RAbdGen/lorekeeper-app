import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { colors, radii, spacing } from '@/theme';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Shows a chevron: the chip opens a picker. */
  dropdown?: boolean;
  accessibilityLabel?: string;
}

/** Filter chip. 36 dp tall, with a vertical hit slop that brings the touch area to 48 dp. */
export function Chip({ label, selected = false, onPress, dropdown = false, accessibilityLabel }: ChipProps) {
  const foreground = selected ? colors.accent : colors.textMuted;
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      accessibilityRole={dropdown ? 'button' : 'checkbox'}
      accessibilityState={dropdown ? { expanded: false } : { checked: selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      pressedScale={0.94}
      style={[styles.chip, selected && styles.selected]}
    >
      <Text variant="label" style={{ color: foreground }}>
        {label}
      </Text>
      {dropdown ? (
        <View style={styles.chevron}>
          <Icon name="chevron-down" color={foreground} size={14} />
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSubtle,
  },
  chevron: {
    marginLeft: spacing.xs,
  },
});
