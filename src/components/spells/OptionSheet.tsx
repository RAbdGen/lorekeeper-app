import { Fragment } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet, Icon, PressableScale, Text } from '@/components/ui';
import { colors, radii, spacing } from '@/theme';

export interface SheetOption<T extends string> {
  value: T;
  label: string;
  /** Small colour marker before the label (school colour). */
  color?: string;
  /** Title above it and those that follow with the same one. */
  group?: string;
}

interface OptionSheetProps<T extends string> {
  visible: boolean;
  title: string;
  /** Label of the option that clears the choice; without it, a value must be picked. */
  allLabel?: string;
  options: readonly SheetOption<T>[];
  selected: T | null;
  onSelect: (value: T | null) => void;
  onClose: () => void;
  closeLabel: string;
}

/** Bottom sheet that lets the user pick one value, or none (`allLabel`, when given). */
export function OptionSheet<T extends string>({
  visible,
  title,
  allLabel,
  options,
  selected,
  onSelect,
  onClose,
  closeLabel,
}: OptionSheetProps<T>) {
  const choose = (value: T | null) => {
    onSelect(value);
    onClose();
  };

  return (
    <BottomSheet visible={visible} title={title} closeLabel={closeLabel} onClose={onClose}>
      <OptionList allLabel={allLabel} options={options} selected={selected} onSelect={choose} />
    </BottomSheet>
  );
}

/** The rows of an option sheet, for a sheet that asks several questions in turn. */
export function OptionList<T extends string>({
  allLabel,
  options,
  selected,
  onSelect,
}: Pick<OptionSheetProps<T>, 'allLabel' | 'options' | 'selected' | 'onSelect'>) {
  return (
    <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
      {allLabel ? <OptionRow label={allLabel} selected={selected === null} onPress={() => onSelect(null)} /> : null}
      {options.map((option, i) => (
        <Fragment key={option.value}>
          {option.group && option.group !== options[i - 1]?.group ? (
            <Text variant="bodyStrong" color="accent" accessibilityRole="header" style={styles.group}>
              {option.group}
            </Text>
          ) : null}
          <OptionRow label={option.label} color={option.color} selected={selected === option.value} onPress={() => onSelect(option.value)} />
        </Fragment>
      ))}
    </ScrollView>
  );
}

function OptionRow({
  label,
  color,
  selected,
  onPress,
}: {
  label: string;
  color?: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={0.99}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={styles.row}
    >
      {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      <Text variant="body" color={selected ? 'accent' : 'text'} style={styles.rowLabel}>
        {label}
      </Text>
      {selected ? <Icon name="check" color={colors.accent} size={20} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  dot: { width: 10, height: 10, borderRadius: radii.pill },
  rowLabel: { flex: 1 },
  group: { marginTop: spacing.lg },
});
