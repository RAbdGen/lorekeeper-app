import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackupSettingsCard } from '@/components/backup';
import { Icon, PressableScale, Text } from '@/components/ui';
import { ChangelogSheet } from '@/components/updates';
import {
  SRD51_ATTRIBUTION,
  SRD51_ATTRIBUTION_FR,
  SRD51_LICENSE_URL,
  SRD51_SOURCE_URL,
  SRD_ATTRIBUTION,
  SRD_ATTRIBUTION_FR,
  SRD_LICENSE_URL,
  SRD_SOURCE_URL,
} from '@/data/attribution';
import { CHANGELOG } from '@/data/changelog';
import { getSchemaVersion } from '@/db';
import { useHideNonSrd } from '@/hooks/useHideNonSrd';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { usePlayEffects } from '@/hooks/usePlayEffects';
import { LOCALE_PREFERENCES, useLocale, useT } from '@/i18n';
import { activeTheme, colors, radii, screenGutter, spacing } from '@/theme';

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const guard = useNavigationGuard();
  const { t } = useT();
  const { locale, preference, setPreference } = useLocale();
  const [playEffects, setPlayEffects] = usePlayEffects();
  const [hideNonSrd, setHideNonSrd] = useHideNonSrd();
  const insets = useSafeAreaInsets();
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [schemaVersion, setSchemaVersion] = useState<number | null>(null);

  useEffect(() => {
    getSchemaVersion(db).then(setSchemaVersion, () => setSchemaVersion(-1));
  }, [db]);

  const schemaLabel =
    schemaVersion === null
      ? t('settings.schemaLoading')
      : schemaVersion < 0
        ? t('settings.schemaError')
        : t('settings.schemaVersion', { version: schemaVersion });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}
      showsVerticalScrollIndicator={false}
    >
      <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {t('settings.title')}
      </Text>

      <View style={styles.section}>
        <Text variant="headline" accessibilityRole="header">
          {t('settings.languageSection')}
        </Text>
        <View style={styles.segmented} accessibilityRole="radiogroup" accessibilityLabel={t('language.label')}>
          {LOCALE_PREFERENCES.map((option) => {
            const selected = preference === option;
            return (
              <PressableScale
                key={option}
                onPress={() => void setPreference(option)}
                pressedScale={0.97}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={t(`language.${option}`)}
                style={[styles.segment, selected && styles.segmentSelected]}
              >
                <Text variant="bodyStrong" color={selected ? 'accent' : 'textMuted'}>
                  {t(`language.${option}`)}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text variant="headline" accessibilityRole="header">
          {t('theme.settingsSection')}
        </Text>
        <PressableScale
          onPress={() => guard(() => router.push('/theme'))}
          accessibilityRole="button"
          accessibilityLabel={t('theme.title')}
          accessibilityHint={t('theme.settingsHint', { name: t(`theme.name.${activeTheme.id}`) })}
          pressedScale={0.985}
          style={[styles.card, styles.navCard]}
        >
          <View style={styles.navText}>
            <Text variant="bodyStrong">{t('theme.title')}</Text>
            <Text variant="small" color="textMuted">
              {t('theme.settingsHint', { name: t(`theme.name.${activeTheme.id}`) })}
            </Text>
          </View>
          <Icon name="chevron-right" color={colors.textMuted} size={20} />
        </PressableScale>
      </View>

      <View style={styles.section}>
        <Text variant="headline" accessibilityRole="header">
          {t('play.settingsSection')}
        </Text>
        <View style={[styles.card, styles.navCard]}>
          <View style={styles.navText}>
            <Text variant="bodyStrong">{t('play.effects')}</Text>
            <Text variant="small" color="textMuted">
              {t('play.effectsHint')}
            </Text>
          </View>
          <Switch
            value={playEffects}
            onValueChange={setPlayEffects}
            accessibilityLabel={t('play.effects')}
            trackColor={{ false: colors.borderStrong, true: colors.accent }}
            thumbColor={colors.switchThumb}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text variant="headline" accessibilityRole="header">
          {t('origins.manage.settingsSection')}
        </Text>
        <PressableScale
          onPress={() => guard(() => router.push('/origins/manage'))}
          accessibilityRole="button"
          accessibilityLabel={t('origins.manage.title')}
          accessibilityHint={t('origins.manage.settingsHint')}
          pressedScale={0.985}
          style={[styles.card, styles.navCard]}
        >
          <View style={styles.navText}>
            <Text variant="bodyStrong">{t('origins.manage.title')}</Text>
            <Text variant="small" color="textMuted">
              {t('origins.manage.settingsHint')}
            </Text>
          </View>
          <Icon name="chevron-right" color={colors.textMuted} size={20} />
        </PressableScale>
        <View style={[styles.card, styles.navCard]}>
          <View style={styles.navText}>
            <Text variant="bodyStrong">{t('origins.official.hide')}</Text>
            <Text variant="small" color="textMuted">
              {t('origins.official.hideHint')}
            </Text>
          </View>
          <Switch
            value={hideNonSrd}
            onValueChange={setHideNonSrd}
            accessibilityLabel={t('origins.official.hide')}
            trackColor={{ false: colors.borderStrong, true: colors.accent }}
            thumbColor={colors.switchThumb}
          />
        </View>
      </View>

      <BackupSettingsCard />

      <View style={styles.section}>
        <Text variant="headline" accessibilityRole="header">
          {t('settings.aboutSection')}
        </Text>
        <PressableScale
          onPress={() => setChangelogOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('updates.whatsNew')}
          accessibilityHint={t('updates.settingsHint')}
          pressedScale={0.985}
          style={[styles.card, styles.navCard]}
        >
          <View style={styles.navText}>
            <Text variant="bodyStrong">{t('updates.whatsNew')}</Text>
            <Text variant="small" color="textMuted">
              {t('updates.settingsHint')}
            </Text>
          </View>
          <Icon name="chevron-right" color={colors.textMuted} size={20} />
        </PressableScale>
        <View style={styles.card}>
          <Text variant="bodyStrong">{t('settings.srdTitle')}</Text>
          <Text variant="small" color="textMuted" style={styles.attribution} selectable>
            {locale === 'fr' ? SRD_ATTRIBUTION_FR : SRD_ATTRIBUTION}
          </Text>
          <View style={styles.links}>
            <LinkButton label={t('settings.openLicense')} url={SRD_LICENSE_URL} />
            <LinkButton label={t('settings.openSource')} url={SRD_SOURCE_URL} />
          </View>
        </View>
        <View style={styles.card}>
          <Text variant="bodyStrong">{t('settings.srd51Title')}</Text>
          <Text variant="small" color="textMuted" style={styles.attribution} selectable>
            {locale === 'fr' ? SRD51_ATTRIBUTION_FR : SRD51_ATTRIBUTION}
          </Text>
          <View style={styles.links}>
            <LinkButton label={t('settings.openLicense')} url={SRD51_LICENSE_URL} />
            <LinkButton label={t('settings.openSource51')} url={SRD51_SOURCE_URL} />
          </View>
        </View>
        <Text variant="small" color="textMuted">
          {t('settings.changesNotice')}
        </Text>
        <Text variant="small" color="textMuted">
          {t('settings.notAffiliated')}
        </Text>
      </View>

      <View style={styles.footer}>
        <Text variant="caption" color="textFaint">
          {t('settings.appVersion', { version: Constants.expoConfig?.version ?? '' })}
        </Text>
        {Updates.createdAt ? (
          <Text variant="caption" color="textFaint">
            {t('updates.publishedAt', {
              date: Updates.createdAt.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }),
            })}
          </Text>
        ) : null}
        <Text variant="caption" color="textFaint">
          {schemaLabel}
        </Text>
      </View>
      <ChangelogSheet visible={changelogOpen} entries={CHANGELOG} onClose={() => setChangelogOpen(false)} />
    </ScrollView>
  );
}

function LinkButton({ label, url }: { label: string; url: string }) {
  return (
    <PressableScale
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={styles.link}
    >
      <Text variant="bodyStrong" color="accent">
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingBottom: spacing.xxl, gap: spacing.xl },
  title: { flexShrink: 1 },
  section: { gap: spacing.md },
  segmented: {
    flexDirection: 'row',
    padding: spacing.xs,
    gap: spacing.xs,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  segment: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segmentSelected: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  navCard: { flexDirection: 'row', alignItems: 'center' },
  navText: { flex: 1, gap: spacing.xxs },
  attribution: { lineHeight: 21 },
  links: { marginTop: spacing.xs },
  link: { minHeight: 48, justifyContent: 'center' },
  footer: { gap: spacing.xs, alignItems: 'center', paddingTop: spacing.md },
});
