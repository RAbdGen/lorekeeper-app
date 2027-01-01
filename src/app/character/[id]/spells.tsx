import { FlashList } from '@shopify/flash-list';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { SpellAssignSheet } from '@/components/characters';
import { Chip, EmptyState, LevelHeader, OptionSheet, SearchField, SpellRow, type SheetOption } from '@/components/spells';
import { Button, ChipRow, Text } from '@/components/ui';
import { SPELL_SCHOOLS, addCharacterSpell, removeCharacterSpell, type SpellSchool } from '@/db';
import {
  castingClasses,
  filterByClasses,
  filterByRuleset,
  filterOwned,
  outOfMode,
  spellEditionBadgeMode,
  spellsById,
} from '@/features/characters';
import {
  EMPTY_FILTERS,
  buildSpellList,
  hasActiveFilters,
  otherEditionHint,
  spellListKey,
  type SpellEntry,
  type SpellFilters,
  type SpellListItem,
} from '@/features/spells';
import { useCharacterSheet } from '@/hooks/useCharacters';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useSpellEntries } from '@/hooks/useSpellEntries';
import { sortByLabel, useLocale, useT } from '@/i18n';
import { isSrdClassId, type ClassId } from '@/rules';
import { colors, schoolColors, screenGutter, spacing } from '@/theme';

const LEVEL_CHOICES: (number | null)[] = [null, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const SEARCH_DEBOUNCE_MS = 150;

/**
 * Spell picker of a character: the grimoire search and filters, prefiltered
 * on the character's spellcasting classes ("My classes", on by default), with
 * an "On the sheet" filter to review and remove spells.
 */
export default function CharacterSpellsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const guard = useNavigationGuard();
  const { t } = useT();
  const { locale } = useLocale();
  const sheet = useCharacterSheet(Number(id), locale);
  const { status, entries } = useSpellEntries();
  // Edge-to-edge: the last spell must scroll above the system navigation bar.
  const bottomInset = useBottomInset();

  const [filters, setFilters] = useState<SpellFilters>(EMPTY_FILTERS);
  const [mine, setMine] = useState(true);
  const [onSheet, setOnSheet] = useState(false);
  /** Lists the other edition too, once the user asked for it from an empty search. */
  const [bothEditions, setBothEditions] = useState(false);
  const [picker, setPicker] = useState<'school' | null>(null);
  const [selected, setSelected] = useState<SpellEntry | null>(null);

  const character = sheet.status === 'ready' ? sheet.data.character : null;
  const classIds = useMemo<ClassId[]>(() => character?.classes.map((c) => c.classId) ?? [], [character]);
  const casters = useMemo(() => castingClasses(classIds), [classIds]);
  const owned = useMemo(() => spellsById(sheet.status === 'ready' ? sheet.data.spells : []), [sheet]);

  const debouncedSearch = useDebouncedValue(filters.search, SEARCH_DEBOUNCE_MS);
  const effective = useMemo(() => ({ ...filters, search: debouncedSearch }), [filters, debouncedSearch]);
  const ruleset = character?.spellRuleset ?? '2024';
  const listed = bothEditions ? 'homebrew' : ruleset;
  const allowed = useMemo(() => filterByRuleset(entries, listed, owned), [entries, listed, owned]);
  const editionBadge = spellEditionBadgeMode(listed);
  const scoped = useMemo(() => {
    // A class of the user that no spell names yet would hide everything.
    const withSpells = casters.filter((c) => isSrdClassId(c) || entries.some((e) => e.classes.includes(c)));
    const byClass = mine ? filterByClasses(allowed, withSpells) : allowed;
    return onSheet ? filterOwned(byClass, owned) : byClass;
  }, [allowed, entries, mine, casters, onSheet, owned]);
  // Items and sticky indices from one call (see buildSpellList), and a new list when the content changes.
  const { items, stickyIndices } = useMemo(() => buildSpellList(scoped, effective, locale), [scoped, effective, locale]);
  const listKey = `${spellListKey(effective, locale)}:${mine}:${onSheet}:${scoped.length}`;
  const hint = useMemo(
    () => (items.length === 0 && listed !== 'homebrew' && !onSheet ? otherEditionHint(entries, effective, listed) : null),
    [items, listed, onSheet, entries, effective],
  );

  const resetAll = useCallback(() => {
    setFilters(EMPTY_FILTERS);
    setMine(false);
    setOnSheet(false);
  }, []);
  const patch = useCallback((change: Partial<SpellFilters>) => setFilters((f) => ({ ...f, ...change })), []);
  const schoolOptions = useMemo<SheetOption<SpellSchool>[]>(
    () => sortByLabel(SPELL_SCHOOLS.map((value) => ({ value, label: t(`school.${value}`), color: schoolColors[value] })), (o) => o.label, locale),
    [t, locale],
  );

  const renderItem = useCallback(
    ({ item }: { item: SpellListItem }) => {
      if (item.kind === 'header') return <LevelHeader level={item.level} count={item.count} />;
      const statuses = owned.get(item.entry.id)?.map((s) => t(`spellStatus.${s.status}`));
      // Kept on the sheet although the ruleset does not allow it: say why it is listed.
      const outYear = statuses ? outOfMode(item.entry, ruleset) : null;
      const badges = statuses
        ? [...new Set(statuses), ...(outYear ? [t('spellRuleset.outOfMode', { year: outYear })] : [])]
        : undefined;
      return (
        <SpellRow
          entry={item.entry}
          locale={locale}
          onPress={setSelected}
          extraBadges={badges}
          editionBadge={editionBadge}
        />
      );
    },
    [locale, owned, ruleset, editionBadge, t],
  );

  if (sheet.status !== 'ready' || !character) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Stack.Screen options={{ title: t('spellPicker.title') }} />
        {sheet.status === 'loading' ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Text variant="body" color="textMuted">
            {t('sheet.notFoundBody')}
          </Text>
        )}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: `${t('spellPicker.title')} · ${character.name}` }} />
      <View style={styles.header}>
        <SearchField value={filters.search} onChangeText={(search) => patch({ search })} />
        <Button
          label={t('grimoire.createSpell')}
          icon="plus"
          compact
          onPress={() => guard(() => router.push({ pathname: '/spell/custom', params: { classId: casters[0], back: '1' } }))}
          style={styles.create}
        />
      </View>
      <ChipRow>
        {casters.length > 0 ? <Chip label={t('spellPicker.myClasses')} selected={mine} onPress={() => setMine((v) => !v)} /> : null}
        <Chip label={t('spellPicker.onSheet')} selected={onSheet} onPress={() => setOnSheet((v) => !v)} />
        <Chip
          dropdown
          label={filters.school ? t(`school.${filters.school}`) : t('grimoire.filterSchool')}
          selected={filters.school !== null}
          onPress={() => setPicker('school')}
        />
        <Chip label={t('grimoire.ritual')} selected={filters.ritual} onPress={() => patch({ ritual: !filters.ritual })} />
      </ChipRow>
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

      {status === 'loading' && entries.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <FlashList
          key={listKey}
          data={items}
          renderItem={renderItem}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.kind}
          stickyHeaderIndices={stickyIndices}
          extraData={owned}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: bottomInset }}
          ListEmptyComponent={
            <EmptyState
              title={t('grimoire.emptyTitle')}
              body={t('grimoire.emptyBody')}
              actionLabel={hasActiveFilters(filters) || mine || onSheet ? t('grimoire.resetFilters') : undefined}
              onAction={resetAll}
              hintLabel={
                hint
                  ? t(hint.count === 1 ? 'grimoire.otherEditionOne' : 'grimoire.otherEditionMany', { count: hint.count, edition: hint.edition })
                  : undefined
              }
              onHint={hint ? () => setBothEditions(true) : undefined}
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
      <SpellAssignSheet
        entry={selected}
        locale={locale}
        characterClasses={classIds}
        existing={selected ? (owned.get(selected.id) ?? []) : []}
        onClose={() => setSelected(null)}
        onViewSpell={(entry) => {
          setSelected(null);
          router.push({ pathname: '/spell/[slug]', params: { slug: entry.slug, mode: ruleset } });
        }}
        onSave={async ({ sourceClass, status: spellStatus }) => {
          if (!selected) return;
          await addCharacterSpell(db, character.id, { spellId: selected.id, status: spellStatus, sourceClass });
          sheet.reload();
          setSelected(null);
        }}
        onRemove={async (characterSpellId) => {
          await removeCharacterSpell(db, characterSpellId);
          sheet.reload();
          setSelected(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  header: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, gap: spacing.sm },
  create: { alignSelf: 'flex-start' },
});
