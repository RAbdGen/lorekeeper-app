import { StyleSheet, View } from 'react-native';

import { PressableScale, Text } from '@/components/ui';
import { ALIGNMENTS, type Alignment } from '@/db';
import { useT } from '@/i18n';
import { colors, hitTarget, radii, spacing } from '@/theme';

/** Good, neutral, evil from top to bottom; lawful, neutral, chaotic from left to right. */
const ROWS = [ALIGNMENTS.slice(0, 3), ALIGNMENTS.slice(3, 6), ALIGNMENTS.slice(6, 9)];

/** The two axes of the alignment, as a table. */
export function AlignmentGrid({ value, onChange }: { value: Alignment | null; onChange: (value: Alignment) => void }) {
  const { t } = useT();
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t('characterForm.alignment')}>
      {ROWS.map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map((alignment) => {
            const selected = alignment === value;
            return (
              <PressableScale
                key={alignment}
                onPress={() => onChange(alignment)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={t(`alignment.${alignment}`)}
                style={[styles.cell, selected && styles.selected]}
              >
                <Text variant="label" color={selected ? 'accent' : 'text'} style={styles.label}>
                  {t(`alignment.${alignment}`)}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.xs },
  cell: {
    flex: 1,
    minHeight: hitTarget + spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xs,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  label: { textAlign: 'center' },
});
