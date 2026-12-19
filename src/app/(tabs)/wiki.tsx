import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Segmented, Text, type SegmentOption } from '@/components/ui';
import { WikiCard } from '@/components/wiki';
import { GRIMOIRE_EDITIONS, type GrimoireEdition } from '@/features/spells';
import { useGrimoireEdition } from '@/hooks/useGrimoireEdition';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

const SECTIONS = [
  { key: 'classes', href: '/wiki/classes' },
  { key: 'species', href: '/wiki/species' },
  { key: 'background', href: '/wiki/background' },
  { key: 'feats', href: '/wiki/feats' },
  // The grimoire is a tab of its own: the wiki only points to it.
  { key: 'spells', href: '/' },
] as const satisfies readonly { key: string; href: Href }[];

/** Player wiki: the sections. Player rules only, never monsters. */
export default function WikiScreen() {
  const { t } = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const guard = useNavigationGuard();
  // The edition of the grimoire: one choice for the app, so that the wiki and the grimoire agree.
  const [edition, setEdition] = useGrimoireEdition();
  const editionOptions = useMemo<SegmentOption<GrimoireEdition>[]>(
    () => GRIMOIRE_EDITIONS.map((value) => ({ value, label: t(`grimoire.edition.${value}`) })),
    [t],
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text variant="title" accessibilityRole="header">
          {t('wiki.title')}
        </Text>
        <Text variant="small" color="textMuted">
          {t('wiki.intro')}
        </Text>
        <Segmented options={editionOptions} value={edition} onChange={setEdition} accessibilityLabel={t('grimoire.editionLabel')} />
        <View style={styles.list}>
          {SECTIONS.map(({ key, href }) => (
            <WikiCard
              key={key}
              title={key === 'species' && edition === '2014' ? t('origins.title.race') : t(`wiki.section.${key}.title`)}
              lines={[t(`wiki.section.${key}.body`)]}
              onPress={() => guard(() => router.navigate(href))}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  list: { gap: spacing.md },
});
