import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import {
  DeleteSheet,
  DuplicateSheet,
  FeaturesTab,
  OverviewTab,
  ProfileTab,
  SheetOrigins,
  SkillsTab,
  SpellsTab,
  useClassLine,
} from '@/components/characters';
import { Badge, Chip } from '@/components/spells';
import { Button, ChipRow, Text } from '@/components/ui';
import { deleteCharacter, duplicateCharacter, type CharacterSpell } from '@/db';
import { formatInteger, sheetNumbers } from '@/features/characters';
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
  return <Sheet data={sheet.data} />;
}

function Sheet({ data }: { data: CharacterSheetData }) {
  const { character, spells, slots, resources } = data;
  const { t } = useT();
  const { locale } = useLocale();
  const db = useSQLiteContext();
  const router = useRouter();
  const bottomInset = useBottomInset(spacing.xxl);
  const classLine = useClassLine();
  const [tab, setTab] = useState<Tab>('overview');
  const [sheet, setSheet] = useState<'duplicate' | 'delete' | null>(null);
  const numbers = useMemo(() => sheetNumbers(character), [character]);
  // Species, background and subclass labels come from the catalog, in the current language.
  const { lookup } = useOriginLookup();
  const { isHere, leave } = useScreenExit();
  const xpLine = [
    t('sheet.xp', { xp: formatInteger(character.xp, locale) }),
    numbers.nextLevelXp !== null ? t('sheet.nextLevel', { xp: formatInteger(numbers.nextLevelXp, locale) }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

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
          <Text variant="caption" color="textFaint">
            {xpLine}
          </Text>
          <Button label={t('play.open')} icon="sparkle" variant="primary" onPress={openPlay} block style={styles.play} />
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
          {tab === 'overview' ? <OverviewTab {...tabProps} /> : null}
          {tab === 'skills' ? <SkillsTab {...tabProps} /> : null}
          {tab === 'spells' ? (
            <SpellsTab {...tabProps} spells={spells} slots={slots} onOpenSpell={openSpell} onManageSpells={openSpells} />
          ) : null}
          {tab === 'features' ? <FeaturesTab {...tabProps} resources={resources} /> : null}
          {tab === 'profile' ? <ProfileTab {...tabProps} /> : null}
        </View>
      </ScrollView>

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
  play: { marginTop: spacing.md },
  tabsBar: { backgroundColor: colors.background },
  body: { paddingHorizontal: screenGutter },
});
