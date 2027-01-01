import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import { OriginBadges, openClassForm } from '@/components/origins';
import { EmptyState, SearchField } from '@/components/spells';
import { Button, Text } from '@/components/ui';
import { WikiCard, useClassCardLine } from '@/components/wiki';
import { loadSrdClassesIndex } from '@/data/classes';
import type { LocalizedText, OriginEdition } from '@/data/origins';
import { localized } from '@/features/origins';
import { filterClasses } from '@/features/wiki';
import { ORIGIN_EDITIONS } from '@/db';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomClasses } from '@/hooks/useClassName';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useGrimoireEdition } from '@/hooks/useGrimoireEdition';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useLocale, useT } from '@/i18n';
import { isCustomClassId, type ClassId } from '@/rules';
import { colors, screenGutter, spacing } from '@/theme';

/** Wiki: the 12 SRD classes in the chosen edition (once for each when both) and the user's own, searchable. */
export default function WikiClassesScreen() {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const guard = useNavigationGuard();
  const cardLine = useClassCardLine();
  const bottom = useBottomInset(spacing.xxl, useKeyboardVisible());
  const headerHeight = useHeaderHeight();
  const [edition] = useGrimoireEdition();
  const editions = edition === 'both' ? ORIGIN_EDITIONS : [edition];
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query, 120);
  const custom = useCustomClasses();
  const classes = useMemo(() => {
    const own = [...custom.values()].map((c) => ({ id: c.classId, name: c.name }));
    return filterClasses<{ id: ClassId; name: LocalizedText }>([...loadSrdClassesIndex().classes, ...own], search, locale);
  }, [custom, search, locale]);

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
          {t('wiki.section.classes.title')}
        </Text>
        <Text variant="small" color="textMuted">
          {t('wiki.intros.classes')}
        </Text>
        <SearchField value={query} onChangeText={setQuery} placeholder={t('wiki.searchPlaceholder')} accessibilityLabel={t('wiki.searchLabel')} />
        <View style={styles.create}>
          <Button label={t('customClass.create')} icon="plus" compact onPress={() => guard(() => openClassForm(router))} />
        </View>
        {classes.length === 0 ? <EmptyState title={t('origins.noResultTitle')} body={t('wiki.noResultBody')} /> : null}
        <View style={styles.list}>
          {classes.flatMap<{ id: ClassId; name: LocalizedText; edition: OriginEdition | null }>((c) => (isCustomClassId(c.id) ? [{ ...c, edition: null }] : editions.map((e) => ({ ...c, edition: e })))).map((c) => (
            <WikiCard
              key={`${c.id}-${c.edition}`}
              title={localized(c.name, locale)}
              lines={[cardLine(c.id)]}
              badgeLabel={c.edition ?? t('badge.custom')}
              badges={c.edition === null ? <OriginBadges tier="custom" edition={null} /> : <OriginBadges tier="srd" edition={c.edition} mode="always" />}
              onPress={() => guard(() => router.push({ pathname: '/wiki/class/[id]', params: { id: c.id, ...(c.edition && { edition: c.edition }) } }))}
            />
          ))}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, gap: spacing.md },
  create: { flexDirection: 'row' },
  list: { gap: spacing.md },
});
