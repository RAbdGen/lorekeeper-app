import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { colors, radii, spacing } from '@/theme';

interface TableBlockProps {
  header: readonly string[];
  rows: readonly (readonly string[])[];
  selectable?: boolean;
}

/** Relative width of each column, from the longest word and the longest cell. */
function columnWeights(header: readonly string[], rows: readonly (readonly string[])[]): number[] {
  return header.map((title, column) => {
    const cells = [title, ...rows.map((row) => row[column] ?? '')];
    const longestWord = Math.max(...cells.map((cell) => Math.max(0, ...cell.split(/\s+/).map((w) => w.length))));
    const longestCell = Math.max(...cells.map((cell) => cell.length));
    return longestWord + 0.35 * Math.min(longestCell, 80);
  });
}

/** A real table: header row, wrapping cells, column widths that follow the content. */
export function TableBlock({ header, rows, selectable = true }: TableBlockProps) {
  const weights = columnWeights(header, rows);
  const dense = header.length >= 4;
  const denseText = dense ? styles.denseText : undefined;
  return (
    <View style={styles.table} accessibilityRole="none">
      <View style={[styles.row, styles.headerRow]}>
        {header.map((title, column) => (
          <View key={column} style={[styles.cell, { flex: weights[column] }]}>
            <Text variant="smallStrong" color="accent" style={denseText}>
              {title}
            </Text>
          </View>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={[styles.row, r < rows.length - 1 && styles.rowRule]}>
          {header.map((_, column) => (
            <View key={column} style={[styles.cell, { flex: weights[column] }]}>
              <Text variant="small" style={denseText} selectable={selectable}>
                {row[column] ?? ''}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row' },
  headerRow: {
    backgroundColor: colors.surfaceRaised,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
  },
  rowRule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  denseText: { fontSize: 13, lineHeight: 18 },
  cell: { paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.sm, justifyContent: 'center' },
});
