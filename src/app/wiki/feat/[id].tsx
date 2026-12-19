import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { FactCard, Markup, OriginBadges, OriginMissing, SrdFooter, detailStyles, stringParam } from '@/components/origins';
import { Text } from '@/components/ui';
import { loadSrdClassesIndex, loadSrdFeatText } from '@/data/classes';
import { localized, otherLocale } from '@/features/origins';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useLocale, useT } from '@/i18n';
import { spacing } from '@/theme';

/** Wiki: one feat of the SRD 5.2.1 (2024): category, prerequisite, whether it can be taken again, then its text. */
export default function WikiFeatScreen() {
  const { t } = useT();
  const { locale } = useLocale();
  const bottom = useBottomInset(spacing.xxl);
  const id = stringParam(useLocalSearchParams<{ id?: string | string[] }>().id);
  const feat = useMemo(() => loadSrdClassesIndex().feats.find((f) => f.id === id) ?? null, [id]);
  const text = useMemo(() => (feat ? loadSrdFeatText(feat.id) : null), [feat]);
  if (!feat || !text) return <OriginMissing loading={false} />;

  const name = localized(feat.name, locale);
  const otherName = localized(feat.name, otherLocale(locale));
  const facts = [
    { label: t('wiki.feat.categoryLabel'), value: t(`wiki.feat.category.${feat.category}`) },
    ...(feat.prerequisite ? [{ label: t('wiki.feat.prerequisite'), value: localized(feat.prerequisite.text, locale) }] : []),
    { label: t('wiki.feat.repeatable'), value: feat.repeatable ? t('wiki.feat.repeatableYes') : t('wiki.feat.repeatableNo') },
  ];
  return (
    <ScrollView
      style={detailStyles.screen}
      contentContainerStyle={[detailStyles.content, { paddingBottom: bottom }]}
      showsVerticalScrollIndicator={false}
    >
      <Stack.Screen options={{ title: '' }} />
      <View style={detailStyles.titleBlock}>
        <Text variant="display" accessibilityRole="header" selectable>
          {name}
        </Text>
        {otherName !== name ? (
          <Text variant="subtitle" color="textMuted" selectable>
            {otherName}
          </Text>
        ) : null}
        <OriginBadges tier="srd" edition="2024" mode="always" />
      </View>
      <FactCard rows={facts} />
      <Markup text={localized(text, locale)} />
      <SrdFooter edition="2024" />
    </ScrollView>
  );
}
