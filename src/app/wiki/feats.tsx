import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import { EmptyState, SearchField } from '@/components/spells';
import { Text } from '@/components/ui';
import { WikiCard } from '@/components/wiki';
import { loadSrdClassesIndex } from '@/data/classes';
import { localized } from '@/features/origins';
import { featSections } from '@/features/wiki';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useLocale, useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

/** Wiki: the feats of the SRD 5.2.1, by category, searchable. */
export default function WikiFeatsScreen() {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const guard = useNavigationGuard();
  const bottom = useBottomInset(spacing.xxl, useKeyboardVisible());
  const headerHeight = useHeaderHeight();
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query, 120);
  const sections = useMemo(() => featSections(loadSrdClassesIndex().feats, search, locale), [search, locale]);

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <Text variant="title" accessibilityRole="header">
          {t('wiki.section.feats.title')}
        </Text>
        <Text variant="small" color="textMuted">
          {t('wiki.intros.feats')}
        </Text>
        <SearchField value={query} onChangeText={setQuery} placeholder={t('wiki.searchPlaceholder')} accessibilityLabel={t('wiki.searchLabel')} />
        {sections.length === 0 ? <EmptyState title={t('origins.noResultTitle')} body={t('wiki.noResultBody')} /> : null}
        {sections.map((section) => (
          <View key={section.category} style={styles.list}>
            <Text variant="headline" color="accent" accessibilityRole="header">
              {t(`wiki.feat.category.${section.category}`)}
            </Text>
            {section.feats.map((feat) => (
              <WikiCard
                key={feat.id}
                title={localized(feat.name, locale)}
                lines={feat.prerequisite ? [localized(feat.prerequisite.text, locale)] : []}
                onPress={() => guard(() => router.push({ pathname: '/wiki/feat/[id]', params: { id: feat.id } }))}
              />
            ))}
          </View>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, gap: spacing.lg },
  list: { gap: spacing.md },
});
