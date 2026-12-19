import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet, Button, Text } from '@/components/ui';
import type { ChangelogEntry } from '@/data/changelog';
import { useLocale, useT } from '@/i18n';
import { spacing } from '@/theme';

interface ChangelogSheetProps {
  visible: boolean;
  entries: readonly ChangelogEntry[];
  onClose: () => void;
}

export function ChangelogSheet({ visible, entries, onClose }: ChangelogSheetProps) {
  const { t } = useT();
  const { locale } = useLocale();
  // The date is a plain day: read and written in UTC, so no time zone moves it.
  const day = (date: string) => new Date(date).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' });
  return (
    <BottomSheet visible={visible} title={t('updates.whatsNew')} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {entries.map((entry) => (
          <View key={entry.id} style={styles.entry}>
            <Text variant="label" color="accent" accessibilityRole="header">
              {day(entry.date)}
            </Text>
            {entry.changes[locale].map((change) => (
              <Text key={change} variant="body">
                {change}
              </Text>
            ))}
          </View>
        ))}
      </ScrollView>
      <Button label={t('updates.gotIt')} variant="primary" onPress={onClose} block />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  content: { gap: spacing.lg, paddingBottom: spacing.lg },
  entry: { gap: spacing.sm },
});
