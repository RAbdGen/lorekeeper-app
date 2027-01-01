import { Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useMemo, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { EmptyState, SearchField } from '@/components/spells';
import { Segmented, Text, type SegmentOption } from '@/components/ui';
import type { OriginEdition } from '@/db';
import {
  countOtherEdition,
  filterOriginEntries,
  hasEntryNamed,
  hasNonSrd,
  type OriginSuggestion,
  speciesRows,
  tierFilterChoices,
  type OriginEntry,
  type OriginOption,
  type SpeciesRow,
  type TierFilter,
  withoutNonSrd,
} from '@/features/origins';
import { otherEdition } from '@/features/spells';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useHideNonSrd } from '@/hooks/useHideNonSrd';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';
import { HideNonSrdRow } from './HideNonSrdRow';
import { CreateCard, FamilyToggle, OptionRow, OriginCard, useSummaryLines } from './OriginCard';

interface OriginPickerProps {
  title: string;
  intro: string;
  /** Both editions: the picker filters them. */
  entries: readonly OriginEntry[];
  edition: OriginEdition;
  currentRef: string | null;
  /** Option of the current species (a species picker). */
  currentOption?: string | null;
  /** The SRD entry the free text of the field names: offered at the top, never applied by itself. */
  suggestion?: OriginSuggestion | null;
  /** Free text of the field (an imported sheet), offered as the name of a new option when nothing has it. */
  freeText: string | null;
  /** Title of the family the list is (the category of the subclasses of a class: "Primal Path"). */
  heading?: string | null;
  status: 'loading' | 'ready' | 'error';
  onRetry: () => void;
  /** `option`: the user touched an option listed under the species, which opens with it selected. */
  onOpen: (entry: OriginEntry, option?: OriginOption) => void;
  /** Without it the list is read-only (the wiki): no "create" cards. */
  onCreate?: (name?: string) => void;
  /** Start with the other edition shown (the wiki, when both editions are chosen). */
  showOtherEditionAtStart?: boolean;
}

/**
 * List of a picker: the character's edition (and, on demand, the other one), searchable in both
 * languages, the custom options with a "Custom" badge, then an entry to create one. A species lists its
 * options under it, foldable (see `speciesRows`).
 */
export function OriginPicker({
  title,
  intro,
  entries: all,
  edition,
  currentRef,
  currentOption = null,
  suggestion = null,
  freeText,
  heading = null,
  status,
  onRetry,
  onOpen,
  onCreate,
  showOtherEditionAtStart = false,
}: OriginPickerProps) {
  const { t } = useT();
  const bottom = useBottomInset(spacing.xxl, useKeyboardVisible());
  const headerHeight = useHeaderHeight();
  const summaryLines = useSummaryLines();
  const [query, setQuery] = useState('');
  const [hideNonSrd, setHideNonSrd] = useHideNonSrd();
  const entries = useMemo(() => (hideNonSrd ? withoutNonSrd(all, [currentRef, currentOption]) : all), [all, hideNonSrd, currentRef, currentOption]);
  // Until the user touches the switch, the other edition shows when the current choice belongs to it.
  const [otherChoice, setOtherChoice] = useState<boolean | null>(null);
  const showOther = otherChoice ?? (showOtherEditionAtStart || entries.some((e) => e.ref === currentRef && e.edition !== null && e.edition !== edition));
  const guard = useNavigationGuard();
  const search = useDebouncedValue(query, 120);
  // The filter by provenance only shows when the list is long, and only for the tiers that have something.
  const [tierChoice, setTierChoice] = useState<TierFilter>('all');
  const tierChoices = useMemo(
    () => tierFilterChoices(filterOriginEntries(entries, { edition, includeOtherEdition: showOther, query: '' })),
    [entries, edition, showOther],
  );
  const tier = tierChoices.includes(tierChoice) ? tierChoice : 'all';
  const visible = useMemo(
    () => filterOriginEntries(entries, { edition, includeOtherEdition: showOther, query: search, tier }),
    [entries, edition, showOther, search, tier],
  );
  const otherCount = useMemo(() => countOtherEdition(entries, { edition, query: search, tier }), [entries, edition, search, tier]);
  const tierOptions = useMemo<SegmentOption<TierFilter>[]>(
    () => tierChoices.map((value) => ({ value, label: t(`origins.official.filter.${value}`) })),
    [tierChoices, t],
  );
  const other = otherEdition(edition);
  const text = freeText?.trim() ?? '';
  // An entry already matches the text of the sheet: no option of that name to create.
  const offerFromText = !!onCreate && text !== '' && suggestion === null && !hasEntryNamed(entries, text);
  const suggested = useMemo(() => {
    const entry = suggestion && search.trim() === '' ? visible.find((e) => e.ref === suggestion.ref) : undefined;
    if (!suggestion || !entry) return null;
    const option = suggestion.optionRef ? (entry.options.find((o) => o.ref === suggestion.optionRef) ?? null) : null;
    // What is chosen already needs no suggestion.
    if (entry.ref === currentRef && (option?.ref ?? null) === currentOption) return null;
    return { entry, option };
  }, [suggestion, search, visible, currentRef, currentOption]);
  // Stable props for the cards: a key typed in the search or the keyboard coming up redraws none of them.
  const open = useCallback((entry: OriginEntry) => guard(() => onOpen(entry)), [guard, onOpen]);
  const openOption = useCallback((entry: OriginEntry, option: OriginOption) => guard(() => onOpen(entry, option)), [guard, onOpen]);
  // What the user folded or unfolded counts for the search it was made in only.
  const [toggles, setToggles] = useState<{ query: string; byRef: Record<string, boolean> }>({ query: '', byRef: {} });
  const toggled = toggles.query === search ? toggles.byRef : NO_TOGGLES;
  const rows = useMemo(
    () => speciesRows(visible, { query: search, currentRef, currentOption, toggled }),
    [visible, search, currentRef, currentOption, toggled],
  );
  const groups = useMemo(() => {
    const out: { family: Extract<SpeciesRow, { type: 'family' }>; options: Extract<SpeciesRow, { type: 'option' }>[] }[] = [];
    for (const row of rows) {
      if (row.type === 'family') out.push({ family: row, options: [] });
      else out[out.length - 1]?.options.push(row);
    }
    return out;
  }, [rows]);
  const lines = useMemo(() => new Map(visible.map((entry) => [entry.ref, summaryLines(entry)])), [visible, summaryLines]);
  const toggle = useCallback(
    (entry: OriginEntry) => {
      const row = rows.find((r) => r.type === 'family' && r.entry.ref === entry.ref);
      const expanded = row?.type === 'family' && row.expanded;
      setToggles({ query: search, byRef: { ...toggled, [entry.ref]: !expanded } });
    },
    [rows, search, toggled],
  );

  return (
    <>
      <Stack.Screen options={{ title }} />
      {/* Android is edge-to-edge: the last cards stay reachable above the keyboard while searching. */}
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <Text variant="small" color="textMuted">
            {intro}
          </Text>
          <SearchField value={query} onChangeText={setQuery} placeholder={t('origins.searchPlaceholder')} accessibilityLabel={t('origins.searchLabel')} />
          <View style={styles.switchRow}>
            <Text variant="small" style={styles.flex}>
              {t('origins.showOtherEdition', { edition: other })}
            </Text>
            {otherCount > 0 && !showOther ? (
              <Text variant="caption" color="textFaint">
                {otherCount === 1 ? t('origins.otherEditionCount.one') : t('origins.otherEditionCount.many', { count: otherCount })}
              </Text>
            ) : null}
            <Switch
              value={showOther}
              onValueChange={setOtherChoice}
              accessibilityLabel={t('origins.showOtherEdition', { edition: other })}
              trackColor={{ true: colors.accent, false: colors.borderStrong }}
              thumbColor={colors.switchThumb}
            />
          </View>

          {hasNonSrd(all) ? <HideNonSrdRow value={hideNonSrd} onChange={setHideNonSrd} /> : null}
          {tierOptions.length > 0 ? (
            <Segmented options={tierOptions} value={tier} onChange={setTierChoice} accessibilityLabel={t('origins.official.filter.label')} />
          ) : null}
          {heading && visible.length > 0 ? (
            <Text variant="headline" color="accent" accessibilityRole="header">
              {heading}
            </Text>
          ) : null}

          {status === 'error' ? (
            <EmptyState title={t('origins.loadError')} body="" actionLabel={t('origins.retry')} onAction={onRetry} />
          ) : null}
          {visible.length === 0 && status !== 'error' ? (
            <EmptyState title={t('origins.noResultTitle')} body={onCreate ? t('origins.noResultBody') : t('wiki.noResultBody')} />
          ) : null}

          <View style={styles.list}>
            {suggested ? (
              suggested.option ? (
                <OptionRow
                  entry={suggested.entry}
                  option={suggested.option}
                  characterEdition={edition}
                  current={false}
                  matchesSheet
                  withSpecies
                  onPress={openOption}
                />
              ) : (
                <OriginCard
                  entry={suggested.entry}
                  characterEdition={edition}
                  current={false}
                  matchesSheet
                  lines={lines.get(suggested.entry.ref) ?? []}
                  onPress={open}
                />
              )
            ) : null}
            {groups.map(({ family, options }) => (
              <View key={family.key} style={styles.family}>
                <OriginCard
                  entry={family.entry}
                  characterEdition={edition}
                  current={family.current}
                  lines={lines.get(family.entry.ref) ?? []}
                  onPress={open}
                />
                {family.optionCount > 0 ? (
                  <FamilyToggle entry={family.entry} count={family.optionCount} expanded={family.expanded} onPress={toggle} />
                ) : null}
                {options.length > 0 ? (
                  // Options hang under their species, on a rail, so that the family reads at a glance.
                  <View style={styles.options}>
                    {options.map((row) => (
                      <OptionRow
                        key={row.key}
                        entry={row.entry}
                        option={row.option}
                        characterEdition={edition}
                        current={row.current}
                        onPress={openOption}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            ))}
            {offerFromText ? (
              <CreateCard title={t('origins.createFromText', { name: text })} onPress={() => guard(() => onCreate?.(text))} />
            ) : null}
            {onCreate ? (
              <CreateCard title={t('origins.createTitle')} body={t('origins.createBody')} onPress={() => guard(() => onCreate())} />
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}

const NO_TOGGLES: Record<string, boolean> = {};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, gap: spacing.md },
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  list: { gap: spacing.md },
  family: { gap: spacing.xxs },
  options: {
    gap: spacing.sm,
    marginLeft: spacing.lg,
    paddingLeft: spacing.md,
    borderLeftWidth: 2,
    borderLeftColor: colors.borderStrong,
  },
});
