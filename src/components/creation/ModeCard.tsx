import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { colors, radii, spacing } from '@/theme';

interface ModeCardProps {
  title: string;
  /** For whom it is made. */
  who: string;
  /** Why one would take it. */
  why: string;
  action: string;
  primary?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

/** One way to create a character: its name, for whom, why, and the button that starts it. */
export function ModeCard({ title, who, why, action, primary = false, busy, disabled, onPress }: ModeCardProps) {
  return (
    <View style={styles.card}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="bodyStrong">{who}</Text>
      <Text variant="small" color="textMuted">
        {why}
      </Text>
      <Button label={action} variant={primary ? 'primary' : 'secondary'} block busy={busy} disabled={disabled} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
