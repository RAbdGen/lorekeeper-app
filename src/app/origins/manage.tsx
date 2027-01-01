import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import { OriginBadges, SectionTitle, openClassForm, openCustomForm, useOriginBadges, withBadges } from '@/components/origins';
import { EmptyState, OptionList, SearchField, type SheetOption } from '@/components/spells';
import { BottomSheet, Button, Icon, PressableScale, Text } from '@/components/ui';
import {
  CUSTOM_ORIGIN_KINDS,
  customOriginName,
  countCustomClassCharacters,
  listCustomOriginUsage,
  type CustomOrigin,
  type CustomOriginKind,
  type LocalizedPair,
  type OriginEdition,
} from '@/db';
import { EMPTY_FILTERS, filterSpells, type SpellEntry } from '@/features/spells';
import { customOriginGroups, excerpt, localized, speciesEntries } from '@/features/origins';
import { matchesName } from '@/features/wiki';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useClassIds } from '@/hooks/useClassIds';
import { useClassName, useCustomClasses } from '@/hooks/useClassName';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useSpellEntries } from '@/hooks/useSpellEntries';
import { sortByLabel, useLocale, useT } from '@/i18n';
import type { ClassId } from '@/rules';
import { colors, radii, screenGutter, spacing } from '@/theme';

/** What the creation asks for before the form: the kind, then the class or the species. */
type CreateStep = 'kind' | 'class' | 'species' | null;

/**
 * "My options": every option the user created, whatever the character, with how many characters use each.
 * A card opens the edit form, which also deletes it with the same safeguards as from a picker.
 */
export default function ManageCustomOriginsScreen() {
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const db = useSQLiteContext();
  const router = useRouter();
  const bottom = useBottomInset(spacing.xxl, useKeyboardVisible());
  const headerHeight = useHeaderHeight();
  const guard = useNavigationGuard();
  const { lookup, status, reload } = useOriginLookup();
  /** Characters of each option and of each class, null until read. */
  const [usage, setUsage] = useState<{ options: ReadonlyMap<number, number>; classes: ReadonlyMap<number, number> } | null>(null);
  const [query, setQuery] = useState('');
  const [step, setStep] = useState<CreateStep>(null);
  const search = useDebouncedValue(query, 120);

  // Read on each focus: a form above may have created, edited or deleted an option.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([listCustomOriginUsage(db), countCustomClassCharacters(db)]).then(
        ([options, classes]) =>
          !cancelled && setUsage({ options: new Map([...options].map(([id, { characters }]) => [id, characters])), classes }),
        () => undefined, // The counts are missing, the list is still usable.
      );
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  const classIds = useClassIds();
  const groups = customOriginGroups(lookup, locale, search, classIds);
  const custom = useCustomClasses();
  // In the order of their names, as every list of classes.
  const classes = classIds.flatMap((id) => custom.get(id) ?? []).filter((c) => matchesName(c.name, search));
  const { status: spellStatus, entries } = useSpellEntries();
  const mySpells = filterSpells(entries, { ...EMPTY_FILTERS, custom: true });
  const spells = sortByLabel(filterSpells(mySpells, { ...EMPTY_FILTERS, search }), (s) => s.text[locale].name, locale);
  const empty = spellStatus !== 'loading' && lookup.customs.size + custom.size + mySpells.length === 0;

  const edit = (origin: CustomOrigin) => guard(() => openCustomForm(router, { kind: origin.kind, id: origin.id, depth: 1 }));
  const create = (kind: CustomOriginKind, extra: { classId?: ClassId; parentRef?: string } = {}) =>
    guard(() => openCustomForm(router, { kind, ...extra }));

  const close = (then: () => void) => {
    setStep(null);
    then();
  };

  const kindOptions: SheetOption<CustomOriginKind | 'class' | 'spell'>[] = [
    ...CUSTOM_ORIGIN_KINDS.map((value) => ({ value, label: t(`origins.customForm.kind.${value}`) })),
    { value: 'class', label: t('customClass.kind') },
    { value: 'spell', label: t('origins.manage.spell') },
  ];
  const classOptions: SheetOption<ClassId>[] = classIds.map((value) => ({ value, label: classLabel(value) }));
  const speciesOptions: SheetOption<string>[] = sortByLabel(speciesEntries(lookup, locale), (e) => e.name, locale).map((e) => ({
    value: e.ref,
    label:
      e.tier === 'custom'
        ? `${e.name} · ${t('badge.custom')}`
        : e.tier === 'index'
          ? `${e.name} · ${e.edition} · ${t('origins.official.badge')}`
          : `${e.name} · ${e.edition}`,
  }));

  const card = (origin: CustomOrigin) => (
    <OptionCard key={origin.ref} option={origin} edition={origin.edition} characters={usage?.options.get(origin.id) ?? null} onPress={() => edit(origin)} />
  );

  return (
    <>
      <Stack.Screen options={{ title: t('origins.manage.title') }} />
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <Text variant="small" color="textMuted">
            {t('origins.manage.intro')}
          </Text>
          {status === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
          {status === 'error' ? (
            <EmptyState title={t('origins.loadError')} body="" actionLabel={t('origins.retry')} onAction={reload} />
          ) : null}
          {status === 'ready' && empty ? (
            <EmptyState
              title={t('origins.manage.emptyTitle')}
              body={t('origins.manage.emptyBody')}
              actionLabel={t('origins.manage.create')}
              onAction={() => setStep('kind')}
            />
          ) : null}
          {status === 'ready' && !empty ? (
            <>
              <SearchField
                value={query}
                onChangeText={setQuery}
                placeholder={t('origins.searchPlaceholder')}
                accessibilityLabel={t('origins.searchLabel')}
              />
              <View style={styles.createLine}>
                <Button label={t('origins.manage.create')} icon="plus" compact onPress={() => setStep('kind')} />
              </View>
              {groups.count + classes.length + spells.length === 0 ? <EmptyState title={t('origins.noResultTitle')} body={t('origins.manage.noResultBody')} /> : null}
              {groups.species.length > 0 ? (
                <Section title={t('origins.manage.species')}>
                  {groups.species.map((group) => (
                    <View key={group.ref} style={styles.group}>
                      {group.origin ? (
                        card(group.origin)
                      ) : (
                        <View style={styles.groupHead}>
                          <Text variant="bodyStrong" style={styles.shrink}>
                            {group.label || t('origins.manage.unknownSpecies')}
                          </Text>
                          <OriginBadges tier={null} edition={group.edition} mode="always" />
                        </View>
                      )}
                      {/* Set back only under a parent card: under a plain title, cards line up with the rest of the page. */}
                      {group.options.length > 0 ? (
                        <View style={group.origin ? styles.nested : styles.group}>{group.options.map(card)}</View>
                      ) : null}
                    </View>
                  ))}
                </Section>
              ) : null}
              {groups.backgrounds.length > 0 ? (
                <Section title={t('origins.manage.backgrounds')}>{groups.backgrounds.map(card)}</Section>
              ) : null}
              {classes.length > 0 ? (
                <Section title={t('wiki.section.classes.title')}>
                  {classes.map((c) => (
                    <OptionCard
                      key={c.classId}
                      option={c}
                      edition={null}
                      characters={usage ? (usage.classes.get(c.id) ?? 0) : null}
                      onPress={() => guard(() => openClassForm(router, { id: c.id }))}
                    />
                  ))}
                </Section>
              ) : null}
              {groups.subclasses.length > 0 ? (
                <Section title={t('origins.manage.subclasses')}>
                  {groups.subclasses.map((group) => (
                    <View key={group.classId} style={styles.group}>
                      <Text variant="bodyStrong">{classLabel(group.classId)}</Text>
                      {group.items.map(card)}
                    </View>
                  ))}
                </Section>
              ) : null}
              {spells.length > 0 ? (
                <Section title={t('origins.manage.spells')}>
                  {spells.map((spell) => (
                    <SpellCard
                      key={spell.id}
                      spell={spell}
                      onPress={() => guard(() => router.push({ pathname: '/spell/[slug]', params: { slug: spell.slug } }))}
                    />
                  ))}
                </Section>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* One sheet for the whole question: Android has no signal that a Modal is really closed (`onDismiss` is
          iOS only), so nothing closes or opens between the steps, only the content changes. */}
      <BottomSheet
        visible={step !== null}
        title={step === 'class' ? t('origins.manage.chooseClass') : step === 'species' ? t('origins.manage.chooseSpecies') : t('origins.manage.chooseKind')}
        closeLabel={t('grimoire.close')}
        onClose={() => setStep(null)}
      >
        {step === 'kind' ? (
          <OptionList
            options={kindOptions}
            selected={null}
            onSelect={(kind) => {
              if (kind === 'subclass') setStep('class');
              else if (kind === 'species_option') setStep('species');
              else if (kind === 'class') close(() => guard(() => openClassForm(router)));
              else if (kind === 'spell') close(() => guard(() => router.push({ pathname: '/spell/custom', params: { back: '1' } })));
              else if (kind) close(() => create(kind));
            }}
          />
        ) : null}
        {step === 'class' ? (
          <OptionList
            options={classOptions}
            selected={null}
            onSelect={(classId) => {
              if (classId) close(() => create('subclass', { classId }));
            }}
          />
        ) : null}
        {step === 'species' ? (
          <OptionList
            options={speciesOptions}
            selected={null}
            onSelect={(parentRef) => {
              if (parentRef) close(() => create('species_option', { parentRef }));
            }}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  );
}

/** One option: name, first line of its description, and how many characters use it. */
function OptionCard({
  option,
  edition,
  characters,
  onPress,
}: {
  option: { name: LocalizedPair; description: LocalizedPair };
  edition: OriginEdition | null;
  /** Null: not known. */
  characters: number | null;
  onPress: () => void;
}) {
  const { t } = useT();
  const { locale } = useLocale();
  const name = customOriginName(option, locale);
  const spoken = withBadges(name, useOriginBadges()({ tier: null, edition, mode: 'always' }));
  const line = excerpt(localized(option.description, locale));
  const used =
    characters === null
      ? null
      : characters === 0
        ? t('origins.manage.unused')
        : characters === 1
          ? t('origins.manage.used.one')
          : t('origins.manage.used.many', { count: characters });
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={0.985}
      accessibilityRole="button"
      accessibilityLabel={[`${t('origins.detail.edit')} ${spoken}`, used].filter(Boolean).join(', ')}
      style={styles.card}
    >
      <View style={styles.cardBody}>
        <View style={styles.groupHead}>
          <Text variant="item" style={styles.shrink} numberOfLines={2}>
            {name}
          </Text>
          {edition ? <OriginBadges tier={null} edition={edition} mode="always" /> : null}
        </View>
        {line !== '' ? (
          <Text variant="small" color="textMuted" numberOfLines={2}>
            {line}
          </Text>
        ) : null}
        {used ? (
          <Text variant="caption" color={characters ? 'accent' : 'textFaint'}>
            {used}
          </Text>
        ) : null}
      </View>
      <Icon name="edit" color={colors.textMuted} size={18} />
    </PressableScale>
  );
}

/** One of the user's spells. Opens its page, which has the edit and delete buttons. */
function SpellCard({ spell, onPress }: { spell: SpellEntry; onPress: () => void }) {
  const { t } = useT();
  const { locale } = useLocale();
  return (
    <PressableScale onPress={onPress} pressedScale={0.985} accessibilityRole="button" style={styles.card}>
      <View style={styles.cardBody}>
        <Text variant="item" numberOfLines={2}>
          {spell.text[locale].name}
        </Text>
        <Text variant="small" color="textMuted">
          {spell.level === 0
            ? t(`spell.cantripOf.${spell.school}`)
            : t('spell.levelOf', { level: spell.level, school: t(`school.${spell.school}`) })}
        </Text>
      </View>
      <Icon name="chevron-right" color={colors.textMuted} size={18} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, gap: spacing.md },
  createLine: { flexDirection: 'row' },
  section: { gap: spacing.md, paddingTop: spacing.md },
  group: { gap: spacing.sm },
  groupHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  nested: { gap: spacing.sm, paddingLeft: spacing.lg },
  shrink: { flexShrink: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardBody: { flex: 1, gap: spacing.xxs },
});
