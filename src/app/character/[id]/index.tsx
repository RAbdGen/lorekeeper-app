import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import {
  DeleteSheet,
  DuplicateSheet,
  FeaturesTab,
  NewSessionSheet,
  OverviewTab,
  ProfileTab,
  SheetOrigins,
  SkillsTab,
  SpellsTab,
  useClassLine,
} from '@/components/characters';
import { XpSheet } from '@/components/play';
import { Badge, Chip } from '@/components/spells';
import { Button, ChipRow, Text } from '@/components/ui';
import {
  changeXp,
  deleteCharacter,
  duplicateCharacter,
  setFeaturePinned,
  setInspiration,
  startNewSession,
  type CharacterSpell,
} from '@/db';
import { autoFeatures, formatInteger, sheetNumbers } from '@/features/characters';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCharacterSheet, type CharacterSheetData } from '@/hooks/useCharacters';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useLocale, useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

const TABS = ['overview', 'skills', 'spells', 'features', 'profile'] as const;
type Tab = (typeof TABS)[number];

const TAB_LABEL = {
  overview: 'sheet.tabOverview',
  skills: 'sheet.tabSkills',
  spells: 'sheet.tabSpells',
  features: 'sheet.tabFeatures',
  profile: 'sheet.tabProfile',
} as const;

export default function CharacterSheetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const sheet = useCharacterSheet(Number(id), locale);
  const { t } = useT();

  if (sheet.status === 'loading') {
    return (
      <View style={[styles.screen, styles.center]}>
        <Stack.Screen options={{ title: '' }} />
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (sheet.status !== 'ready') {
    return (
      <View style={[styles.screen, styles.center]}>
        <Stack.Screen options={{ title: '' }} />
        <Text variant="headline">{t('sheet.notFoundTitle')}</Text>
        <Text variant="body" color="textMuted">
          {t('sheet.notFoundBody')}
        </Text>
      </View>
    );
  }
  return <Sheet data={sheet.data} reload={sheet.reload} />;
}

function Sheet({ data, reload }: { data: CharacterSheetData; reload: () => void }) {
  const { character, sheetSpells, slots, resources, featureUses } = data;
  const { t } = useT();
  const { locale } = useLocale();
  const db = useSQLiteContext();
  const router = useRouter();
  const bottomInset = useBottomInset(spacing.xxl);
  const classLine = useClassLine();
  const [tab, setTab] = useState<Tab>('overview');
  const [sheet, setSheet] = useState<'duplicate' | 'delete' | 'newSession' | 'xp' | null>(null);
  const numbers = useMemo(() => sheetNumbers(character), [character]);
  // Species, background and subclass labels come from the catalog, in the current language.
  const { lookup } = useOriginLookup();
  const { isHere, leave } = useScreenExit();
  const features = useMemo(() => autoFeatures(character, lookup, locale), [character, lookup, locale]);
  // One write at a time: a quick second tap would act on what is still on screen.
  const writing = useRef(false);
  const write = (action: () => Promise<unknown>) => {
    if (writing.current) return;
    writing.current = true;
    action()
      .catch(() => Alert.alert(t('play.error')))
      .finally(() => {
        writing.current = false;
        reload();
      });
  };

  // One push per visit: a quick second tap would stack the same screen twice.
  const guard = useNavigationGuard();
  const openEdit = () => guard(() => router.push({ pathname: '/character/[id]/edit', params: { id: String(character.id) } }));
  const openPlay = () => guard(() => router.push({ pathname: '/character/[id]/play', params: { id: String(character.id) } }));
  const openSpells = () => guard(() => router.push({ pathname: '/character/[id]/spells', params: { id: String(character.id) } }));
  const openSpell = (s: CharacterSpell) =>
    guard(() => router.push({ pathname: '/spell/[slug]', params: { slug: s.spell.slug, mode: character.spellRuleset } }));

  const tabProps = { character, numbers, locale };

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[1]}
      >
        <Animated.View entering={FadeInDown.duration(320).reduceMotion(ReduceMotion.System)} style={styles.head}>
          <Text variant="display" accessibilityRole="header" selectable>
            {character.name}
          </Text>
          <View style={styles.classLine}>
            <Text variant="bodyStrong" color="accent" style={styles.flex}>
              {`${t('sheet.level', { level: character.level })} · ${classLine(character.classes)}`}
            </Text>
            {character.edition === '2014' ? <Badge label={t('edition.2014')} /> : null}
          </View>
          <SheetOrigins character={character} lookup={lookup} />
          <View style={styles.play}>
            <Button label={t('play.open')} icon="sparkle" variant="primary" onPress={openPlay} style={styles.flex} />
            <Button label={t('play.newSession.button')} compact onPress={() => setSheet('newSession')} />
          </View>
          <View style={styles.actions}>
            <Button label={t('sheet.edit')} icon="edit" compact onPress={openEdit} />
            <Button label={t('sheet.duplicate')} icon="copy" compact onPress={() => setSheet('duplicate')} />
            <Button label={t('sheet.delete')} icon="trash" compact variant="danger" onPress={() => setSheet('delete')} />
          </View>
        </Animated.View>

        <View style={styles.tabsBar}>
          <ChipRow>
            {TABS.map((value) => (
              <Chip key={value} label={t(TAB_LABEL[value])} selected={tab === value} onPress={() => setTab(value)} />
            ))}
          </ChipRow>
        </View>

        <View style={styles.body}>
          {tab === 'overview' ? (
            <OverviewTab
              {...tabProps}
              onOpenPlay={openPlay}
              onOpenXp={() => setSheet('xp')}
              onToggleInspiration={() => write(() => setInspiration(db, character.id, !character.inspiration))}
            />
          ) : null}
          {tab === 'skills' ? <SkillsTab {...tabProps} /> : null}
          {tab === 'spells' ? (
            <SpellsTab {...tabProps} spells={sheetSpells} slots={slots} onOpenSpell={openSpell} onManageSpells={openSpells} />
          ) : null}
          {tab === 'features' ? (
            <FeaturesTab
              {...tabProps}
              resources={resources}
              featureUses={featureUses}
              groups={features}
              onPin={(feature, pinned) => write(() => setFeaturePinned(db, character.id, feature, pinned))}
            />
          ) : null}
          {tab === 'profile' ? <ProfileTab {...tabProps} /> : null}
        </View>
      </ScrollView>

      <NewSessionSheet
        visible={sheet === 'newSession'}
        onClose={() => setSheet(null)}
        onConfirm={async () => {
          await startNewSession(db, character.id);
          setSheet(null);
          reload();
          if (isHere()) openPlay();
        }}
      />
      {sheet === 'xp' ? (
        <XpSheet
          total={t('sheet.xp', { xp: formatInteger(character.xp, locale) })}
          next={numbers.nextLevelXp === null ? null : t('sheet.nextLevel', { xp: formatInteger(numbers.nextLevelXp, locale) })}
          onClose={() => setSheet(null)}
          onConfirm={(delta) => {
            setSheet(null);
            write(() => changeXp(db, character.id, delta));
          }}
        />
      ) : null}
      <DuplicateSheet
        visible={sheet === 'duplicate'}
        character={character}
        locale={locale}
        onClose={() => setSheet(null)}
        onConfirm={async ({ name, levelChanges }) => {
          const copy = await duplicateCharacter(db, character.id, { name, levelChanges, locale });
          setSheet(null);
          if (isHere()) router.replace({ pathname: '/character/[id]', params: { id: String(copy.id) } });
        }}
      />
      <DeleteSheet
        visible={sheet === 'delete'}
        name={character.name}
        onClose={() => setSheet(null)}
        onConfirm={async () => {
          await deleteCharacter(db, character.id);
          setSheet(null);
          leave();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: screenGutter },
  content: { gap: spacing.lg },
  flex: { flex: 1 },
  head: { paddingHorizontal: screenGutter, gap: spacing.xs },
  classLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  play: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  tabsBar: { backgroundColor: colors.background },
  body: { paddingHorizontal: screenGutter },
});
