import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import type { Locale } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

/** Titled card of the backup screens. */
export function BackupCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

export interface Notice {
  text: string;
  failed: boolean;
}

/** Outcome of an action, read aloud when it appears. */
export function NoticeText({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  return (
    <Text
      variant="body"
      color={notice.failed ? 'danger' : 'accent'}
      accessibilityLiveRegion="polite"
      accessibilityRole={notice.failed ? 'alert' : undefined}
    >
      {notice.text}
    </Text>
  );
}

export const formatDate = (iso: string, locale: Locale): string =>
  new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
