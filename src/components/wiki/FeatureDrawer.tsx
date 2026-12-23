import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { colors, hitTarget, spacing } from '@/theme';

/**
 * A feature: its name, and its text once opened. Closed at first, each one on its own. `accessory` is a control of its
 * own next to the name (pin), which does not open the drawer.
 */
export function FeatureDrawer({ title, detail, accessory, children }: { title: string; detail?: string; accessory?: ReactNode; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.drawer}>
      <View style={styles.row}>
        <PressableScale
          onPress={() => setExpanded((open) => !open)}
          pressedScale={0.99}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={styles.head}
        >
          <View style={styles.title}>
            <Text variant="bodyStrong" color={expanded ? 'accent' : 'text'}>
              {title}
            </Text>
            {detail ? (
              <Text variant="caption" color="textMuted">
                {detail}
              </Text>
            ) : null}
          </View>
          <View style={expanded ? styles.chevronOpen : undefined}>
            <Icon name="chevron-down" color={colors.textMuted} size={20} />
          </View>
        </PressableScale>
        {accessory}
      </View>
      {expanded ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  drawer: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center' },
  head: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: hitTarget, gap: spacing.md },
  title: { flex: 1 },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  body: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.lg },
});
