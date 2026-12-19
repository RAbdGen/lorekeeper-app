import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { colors, hitTarget, spacing } from '@/theme';

/** A feature of a class page: its name, and its text once opened. Closed at first, each one on its own. */
export function FeatureDrawer({ title, children }: { title: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.drawer}>
      <PressableScale
        onPress={() => setExpanded((open) => !open)}
        pressedScale={0.99}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.head}
      >
        <Text variant="bodyStrong" color={expanded ? 'accent' : 'text'} style={styles.title}>
          {title}
        </Text>
        <View style={expanded ? styles.chevronOpen : undefined}>
          <Icon name="chevron-down" color={colors.textMuted} size={20} />
        </View>
      </PressableScale>
      {expanded ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  drawer: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: hitTarget, gap: spacing.md },
  title: { flex: 1 },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  body: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.lg },
});
