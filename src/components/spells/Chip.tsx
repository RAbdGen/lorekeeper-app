import { createContext, useContext } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { colors, hitTarget, radii, spacing } from '@/theme';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Shows a chevron: the chip opens a picker. */
  dropdown?: boolean;
  accessibilityLabel?: string;
}

const InList = createContext(false);

/** Choices one under the other, each on its own line: a list to read. Numbers and filters stay side by side. */
export function ChipList(props: Omit<ViewProps, 'style'>) {
  return (
    <InList.Provider value>
      <View {...props} style={styles.list} />
    </InList.Provider>
  );
}

/** Filter chip. 36 dp tall, with a vertical hit slop that brings the touch area to 48 dp. In a `ChipList`, a line as wide as it. */
export function Chip({ label, selected = false, onPress, dropdown = false, accessibilityLabel }: ChipProps) {
  const line = useContext(InList);
  const foreground = selected ? colors.accent : colors.textMuted;
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={line ? undefined : { top: 6, bottom: 6, left: 2, right: 2 }}
      accessibilityRole={dropdown ? 'button' : 'checkbox'}
      accessibilityState={dropdown ? { expanded: false } : { checked: selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      pressedScale={line ? 0.985 : 0.94}
      style={[styles.chip, line && styles.line, selected && styles.selected]}
    >
      <Text variant={line ? 'body' : 'label'} style={[line && styles.lineLabel, { color: foreground }]}>
        {label}
      </Text>
      {line && selected ? <Icon name="check" color={colors.accent} size={20} /> : null}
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
  list: { gap: spacing.xs },
  line: { height: undefined, minHeight: hitTarget, paddingVertical: spacing.sm, gap: spacing.sm, borderRadius: radii.md },
  lineLabel: { flex: 1 },
  selected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSubtle,
  },
  chevron: {
    marginLeft: spacing.xs,
  },
});
