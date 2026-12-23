import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { OptionSheet, type SheetOption } from '@/components/spells';
import { Icon, PressableScale, Text } from '@/components/ui';
import { useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

interface SelectFieldProps<T extends string> {
  label: string;
  options: readonly SheetOption<T>[];
  value: T | null;
  /** Label of "none"; without it a value is always chosen. */
  noneLabel?: string;
  onChange: (value: T | null) => void;
  style?: StyleProp<ViewStyle>;
}

/** A dropdown that looks like a `TextField` and opens a sheet of options. */
export function SelectField<T extends string>({ label, options, value, noneLabel, onChange, style }: SelectFieldProps<T>) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const shown = options.find((o) => o.value === value)?.label ?? noneLabel ?? '—';
  return (
    <View style={[styles.container, style]}>
      <Text variant="label" color="textMuted" numberOfLines={2}>
        {label}
      </Text>
      <PressableScale
        onPress={() => setOpen(true)}
        pressedScale={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        accessibilityState={{ expanded: open }}
        style={styles.field}
      >
        <Text variant="body" numberOfLines={1} style={styles.value}>
          {shown}
        </Text>
        <Icon name="chevron-down" color={colors.textMuted} size={16} />
      </PressableScale>
      <OptionSheet
        visible={open}
        title={label}
        closeLabel={t('grimoire.close')}
        allLabel={noneLabel}
        options={options}
        selected={value}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  value: { flex: 1 },
});
