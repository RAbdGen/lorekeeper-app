import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Chip,
  EmptyState,
  ImportSpellButton,
  LevelHeader,
  OptionSheet,
  SearchField,
  SpellRow,
  type SheetOption,
} from '@/components/spells';
import { Button, ChipRow, PressableScale, Segmented, Text, type SegmentOption } from '@/components/ui';
import { SPELL_SCHOOLS, type SpellSchool } from '@/db';
import {
  buildSpellList,
  countActiveFilters,
  editionBadgeMode,
  EMPTY_FILTERS,
  filterByEdition,
  GRIMOIRE_EDITIONS,
  hasActiveFilters,
  otherEditionHint,
  spellListKey,
  type GrimoireEdition,
  type SpellEntry,
  type SpellFilters,
  type SpellListItem,
} from '@/features/spells';
import { useClassIds } from '@/hooks/useClassIds';
import { useClassName } from '@/hooks/useClassName';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useGrimoireEdition } from '@/hooks/useGrimoireEdition';
import { useSpellEntries } from '@/hooks/useSpellEntries';
import { sortByLabel, useLocale, useT } from '@/i18n';
import type { ClassId } from '@/rules/classes';
import { colors, radii, schoolColors, screenGutter, spacing } from '@/theme';

const SEARCH_DEBOUNCE_MS = 150;

const LEVEL_CHOICES: (number | null)[] = [null, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

type Picker = 'school' | 'class' | null;

export default function GrimoireScreen() {
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { status, entries, reload } = useSpellEntries();

  const [filters, setFilters] = useState<SpellFilters>(EMPTY_FILTERS);
  const [picker, setPicker] = useState<Picker>(null);
  // 2024 by default; the choice is remembered on the device. The edition is a scope, not a filter: "reset filters" keeps it.
  const [edition, setEdition] = useGrimoireEdition();
  const scoped = useMemo(() => filterByEdition(entries, edition), [entries, edition]);

  // The search box stays responsive while the list catches up. A debounce and
  // not useDeferredValue: see useDebouncedValue.
  const debouncedSearch = useDebouncedValue(filters.search, SEARCH_DEBOUNCE_MS);
  const effectiveFilters = useMemo(() => ({ ...filters, search: debouncedSearch }), [filters, debouncedSearch]);

  // `items` and `stickyIndices` come out of one call, from the same inputs.
  const { items, stickyIndices, spellCount } = useMemo(
    () => buildSpellList(scoped, effectiveFilters, locale),
    [scoped, effectiveFilters, locale],
  );
  const hint = useMemo(
    () => (spellCount === 0 ? otherEditionHint(entries, effectiveFilters, edition) : null),
    [spellCount, entries, effectiveFilters, edition],
  );
  // New content, new list (starts back at the top): see spellListKey.
  const listKey = `${spellListKey(effectiveFilters, locale)}:${edition}:${scoped.length}`;

  const patch = useCallback((change: Partial<SpellFilters>) => setFilters((f) => ({ ...f, ...change })), []);
  const reset = useCallback(() => setFilters(EMPTY_FILTERS), []);
  const openSpell = useCallback(
    (entry: SpellEntry) => router.push({ pathname: '/spell/[slug]', params: { slug: entry.slug } }),
    [router],
  );

  const editionOptions = useMemo<SegmentOption<GrimoireEdition>[]>(
    () => GRIMOIRE_EDITIONS.map((value) => ({ value, label: t(`grimoire.edition.${value}`) })),
    [t],
  );
  const rowEdition = editionBadgeMode(edition);

  const schoolOptions = useMemo<SheetOption<SpellSchool>[]>(
    () => sortByLabel(SPELL_SCHOOLS.map((value) => ({ value, label: t(`school.${value}`), color: schoolColors[value] })), (o) => o.label, locale),
    [t, locale],
  );
  const classIds = useClassIds();
  const classOptions = useMemo<SheetOption<ClassId>[]>(
    () => classIds.map((value) => ({ value, label: classLabel(value) })),
    [classLabel, classIds],
  );

  const renderItem = useCallback(
    ({ item }: { item: SpellListItem }) =>
      item.kind === 'header' ? (
        <LevelHeader level={item.level} count={item.count} />
      ) : (
        <SpellRow entry={item.entry} locale={locale} onPress={openSpell} editionBadge={rowEdition} />
      ),
    [locale, openSpell, rowEdition],
  );

  const resultLabel =
    status !== 'ready' && entries.length === 0
      ? ''
      : spellCount === 0
        ? t('grimoire.resultNone')
        : spellCount === 1
          ? t('grimoire.resultOne')
          : t('grimoire.resultMany', { count: spellCount });
  const activeCount = countActiveFilters(filters);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.titleLine}>
          <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {t('grimoire.title')}
          </Text>
          <View style={styles.titleEnd}>
            <ImportSpellButton />
            <Button label={t('grimoire.createSpell')} icon="plus" compact onPress={() => router.push('/spell/custom')} />
            <Text variant="small" color="textMuted" accessibilityLiveRegion="polite">
              {resultLabel}
            </Text>
          </View>
        </View>
        <SearchField value={filters.search} onChangeText={(search) => patch({ search })} />
        <Segmented
          options={editionOptions}
          value={edition}
          onChange={setEdition}
          accessibilityLabel={t('grimoire.editionLabel')}
        />
      </View>

      <ChipRow accessibilityLabel={t('grimoire.levelFilterLabel')}>
        {LEVEL_CHOICES.map((level) => (
          <Chip
            key={level ?? 'all'}
            label={level === null ? t('grimoire.all') : level === 0 ? t('grimoire.levelCantrip') : String(level)}
            accessibilityLabel={
              level === null ? t('grimoire.all') : level === 0 ? t('spellLevel.cantrip') : t('spellLevel.level', { level })
            }
            selected={filters.level === level}
            onPress={() => patch({ level })}
          />
        ))}
      </ChipRow>
      <ChipRow>
        <Chip label={t('badge.custom')} selected={filters.custom} onPress={() => patch({ custom: !filters.custom })} />
        <Chip
          dropdown
          label={filters.school ? t(`school.${filters.school}`) : t('grimoire.filterSchool')}
          selected={filters.school !== null}
          onPress={() => setPicker('school')}
        />
        <Chip
          dropdown
          label={filters.classId ? classLabel(filters.classId) : t('grimoire.filterClass')}
          selected={filters.classId !== null}
          onPress={() => setPicker('class')}
        />
        <Chip label={t('grimoire.ritual')} selected={filters.ritual} onPress={() => patch({ ritual: !filters.ritual })} />
        <Chip
          label={t('grimoire.concentration')}
          selected={filters.concentration}
          onPress={() => patch({ concentration: !filters.concentration })}
        />
        {activeCount > 0 ? (
          <PressableScale onPress={reset} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="button" style={styles.reset}>
            <Text variant="label" color="textMuted">
              {t('grimoire.resetFilters')}
            </Text>
          </PressableScale>
        ) : null}
      </ChipRow>

      {status === 'loading' && entries.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
          <Text variant="small" color="textMuted">
            {t('grimoire.loading')}
          </Text>
        </View>
      ) : status === 'error' && entries.length === 0 ? (
        <View style={styles.center}>
          <Text variant="body" color="textMuted">
            {t('grimoire.loadError')}
          </Text>
          <PressableScale onPress={reload} accessibilityRole="button" style={styles.retry}>
            <Text variant="bodyStrong" color="accent">
              {t('grimoire.retry')}
            </Text>
          </PressableScale>
        </View>
      ) : (
        <FlashList
          key={listKey}
          data={items}
          renderItem={renderItem}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.kind}
          stickyHeaderIndices={stickyIndices}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              title={t('grimoire.emptyTitle')}
              body={t('grimoire.emptyBody')}
              actionLabel={hasActiveFilters(filters) ? t('grimoire.resetFilters') : undefined}
              onAction={reset}
              hintLabel={
                hint
                  ? t(hint.count === 1 ? 'grimoire.otherEditionOne' : 'grimoire.otherEditionMany', {
                      count: hint.count,
                      edition: hint.edition,
                    })
                  : undefined
              }
              onHint={hint ? () => setEdition(hint.edition) : undefined}
            />
          }
        />
      )}

      <OptionSheet
        visible={picker === 'school'}
        title={t('grimoire.filterSchool')}
        allLabel={t('grimoire.all')}
        closeLabel={t('grimoire.close')}
        options={schoolOptions}
        selected={filters.school}
        onSelect={(school) => patch({ school })}
        onClose={() => setPicker(null)}
      />
      <OptionSheet
        visible={picker === 'class'}
        title={t('grimoire.filterClass')}
        allLabel={t('grimoire.all')}
        closeLabel={t('grimoire.close')}
        options={classOptions}
        selected={filters.classId}
        onSelect={(classId) => patch({ classId })}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: screenGutter, paddingTop: spacing.md, gap: spacing.md },
  titleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.sm },
  title: { flexShrink: 1 },
  titleEnd: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.xs },
  reset: {
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  retry: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  listContent: { paddingBottom: spacing.xl },
});
