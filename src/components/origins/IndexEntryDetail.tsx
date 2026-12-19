import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { Text } from '@/components/ui';
import { bookName } from '@/data/officialBooks';
import type { OfficialDigest, OfficialIndexEntry } from '@/data/officialIndex';
import { localized, otherLocale } from '@/features/origins';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useLocale } from '@/i18n';
import { spacing } from '@/theme';
import { ChooseBar, DigestCard, FullTextSlot, OfficialLine, OriginBadges, detailStyles } from './parts';

interface IndexEntryDetailProps {
  entry: OfficialIndexEntry;
  digest: OfficialDigest | null;
  /** Line under the name ("Primal Path"). */
  subtitle?: string | null;
  chooseLabel: string | null;
  onChoose?: () => void;
}

/**
 * Detail of an entry of the official index that has nothing below it (a background, a subclass): its name,
 * "Official option, not in the SRD", its book, the short summary written for Lorekeeper, and the place of
 * the full text. No licence footer: nothing of the SRD is shown here.
 */
export function IndexEntryDetail({ entry, digest, subtitle, chooseLabel, onChoose }: IndexEntryDetailProps) {
  const { locale } = useLocale();
  const bottom = useBottomInset(spacing.xxl);
  const name = localized(entry.name, locale);
  const otherName = localized(entry.name, otherLocale(locale));
  return (
    <View style={detailStyles.screen}>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView
        style={detailStyles.screen}
        contentContainerStyle={[detailStyles.content, { paddingBottom: onChoose ? spacing.xl : bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={detailStyles.titleBlock}>
          <Text variant="display" accessibilityRole="header" selectable>
            {name}
          </Text>
          {otherName !== name ? (
            <Text variant="subtitle" color="textMuted" selectable>
              {otherName}
            </Text>
          ) : null}
          {subtitle ? (
            <Text variant="bodyStrong" color="accent">
              {subtitle}
            </Text>
          ) : null}
          <OriginBadges tier="index" edition={entry.edition} mode="always" />
          <OfficialLine book={bookName(entry.book, locale)} />
        </View>
        {digest ? <DigestCard digest={digest} locale={locale} /> : null}
        <FullTextSlot />
      </ScrollView>
      {onChoose && chooseLabel ? <ChooseBar label={chooseLabel} onPress={onChoose} /> : null}
    </View>
  );
}
