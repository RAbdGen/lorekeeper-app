import { Stack, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { Text } from '@/components/ui';
import { customOriginName, type CustomOrigin } from '@/db';
import { otherLocale } from '@/features/origins';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useLocale, useT } from '@/i18n';
import { spacing } from '@/theme';
import { openCustomForm } from './navigation';
import { ChooseBar, CustomFeatures, DetailSection, EditLink, OriginBadges, UserText, detailStyles } from './parts';

interface CustomOriginDetailProps {
  origin: CustomOrigin;
  /** Category line under the name ("Wizard subclass"). */
  subtitle?: string | null;
  chooseLabel: string | null;
  chooseHint?: string | null;
  onChoose?: () => void;
  /** Extra sections (the options of a custom species). */
  children?: ReactNode;
}

/** Detail of one of the user's own options: names and description. From a picker, "Edit" and "Choose" too; from a sheet, read-only. */
export function CustomOriginDetail({ origin, subtitle, chooseLabel, chooseHint, onChoose, children }: CustomOriginDetailProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const guard = useNavigationGuard();
  const bottom = useBottomInset(spacing.xxl);
  const name = customOriginName(origin, locale);
  const other = customOriginName(origin, otherLocale(locale));
  const description = origin.description[locale].trim() || origin.description[otherLocale(locale)].trim();
  const fallback = origin.description[locale].trim() === '' && description !== '';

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
          {other !== name ? (
            <Text variant="subtitle" color="textMuted" selectable>
              {other}
            </Text>
          ) : null}
          {subtitle ? (
            <Text variant="bodyStrong" color="accent">
              {subtitle}
            </Text>
          ) : null}
          <OriginBadges tier="custom" edition={origin.edition} mode="always" />
          {onChoose ? (
            // Depth 2: deleting the option closes this detail as well.
            <EditLink onPress={() => guard(() => openCustomForm(router, { kind: origin.kind, id: origin.id, depth: 2 }))} />
          ) : null}
        </View>

        <DetailSection title={t('origins.detail.description')}>
          {fallback ? (
            <Text variant="caption" color="textFaint" style={detailStyles.note}>
              {t('origins.detail.fallbackNote')}
            </Text>
          ) : null}
          {description !== '' ? (
            <UserText text={description} />
          ) : (
            <Text variant="body" color="textMuted">
              {t('origins.detail.noDescription')}
            </Text>
          )}
          <CustomFeatures origin={origin} />
        </DetailSection>
        {children}
      </ScrollView>
      {onChoose && chooseLabel ? <ChooseBar label={chooseLabel} hint={chooseHint} onPress={onChoose} /> : null}
    </View>
  );
}
