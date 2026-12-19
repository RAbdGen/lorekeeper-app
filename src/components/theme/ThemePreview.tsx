import { StyleSheet, View } from 'react-native';

import { radii, spacing, type Theme } from '@/theme';

/**
 * Miniature screen painted from the preset's own palette (background, a card, text lines, an
 * accent button and the school dots), so the preview can never drift from the real colours.
 * Decorative: the option that holds it carries the label.
 */
export function ThemePreview({ theme }: { theme: Theme }) {
  const c = theme.colors;
  const schools = Object.values(theme.schoolColors).slice(0, 4);
  return (
    <View
      style={[styles.screen, { backgroundColor: c.background, borderColor: c.border }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.title, { backgroundColor: c.text }]} />
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <View style={[styles.line, { width: '78%', backgroundColor: c.text }]} />
        <View style={[styles.line, { width: '52%', backgroundColor: c.textMuted }]} />
        <View style={styles.dots}>
          {schools.map((color) => (
            <View key={color} style={[styles.dot, { backgroundColor: color }]} />
          ))}
        </View>
      </View>
      <View style={[styles.button, { backgroundColor: c.accent }]}>
        <View style={[styles.buttonLabel, { backgroundColor: c.onAccent }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  title: { width: '46%', height: 6, borderRadius: radii.pill },
  card: {
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
  },
  line: { height: 4, borderRadius: radii.pill },
  dots: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xxs },
  dot: { width: 6, height: 6, borderRadius: radii.pill },
  button: {
    alignSelf: 'flex-start',
    height: 16,
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  buttonLabel: { width: 26, height: 3, borderRadius: radii.pill },
});
