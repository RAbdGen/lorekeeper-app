import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { colors, hitTarget, radii, spacing } from '@/theme';

interface WikiCardProps {
  title: string;
  /** Lines under the title, the first one in the stronger muted colour. */
  lines?: string[];
  /** Badges at the end of the title line. */
  badges?: ReactNode;
  /** What the badges say, for screen readers. */
  badgeLabel?: string;
  onPress: () => void;
}

/** A tappable row of the wiki (a section, a class, a feat): the look of a picker card. */
export function WikiCard({ title, lines = [], badges, badgeLabel, onPress }: WikiCardProps) {
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={0.985}
      accessibilityRole="button"
      accessibilityLabel={[title, badgeLabel, ...lines].filter(Boolean).join(', ')}
      style={styles.card}
    >
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text variant="item" style={styles.name} numberOfLines={2}>
            {title}
          </Text>
          {badges}
        </View>
        {lines.map((line, i) => (
          <Text key={i} variant="small" color={i === 0 ? 'textMuted' : 'textFaint'} numberOfLines={2}>
            {line}
          </Text>
        ))}
      </View>
      <Icon name="chevron-right" color={colors.textMuted} size={20} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: hitTarget,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  body: { flex: 1, gap: spacing.xxs },
  titleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  name: { flexShrink: 1 },
});
