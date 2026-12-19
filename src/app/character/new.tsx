import { Redirect, Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { DraftList, ModeCard } from '@/components/creation';
import { Button, Segmented, Text } from '@/components/ui';
import { CHARACTER_EDITIONS, deleteCharacterDraft, type CharacterEdition } from '@/db';
import { GUIDED_CREATION_ENABLED, listDrafts, startDraft, type StoredDraft } from '@/features/creation';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useFocusedLoad } from '@/hooks/useCharacters';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

/** New character: the rules, the mode, and the drafts to resume. Until the guided mode is ready, the free form. */
export default function NewCharacterScreen() {
  return GUIDED_CREATION_ENABLED ? <NewCharacter /> : <Redirect href="/character/free" />;
}

function NewCharacter() {
  const { t } = useT();
  const db = useSQLiteContext();
  const router = useRouter();
  const bottom = useBottomInset(spacing.xxl);
  const { isHere } = useScreenExit();
  const guard = useNavigationGuard();
  const [edition, setEdition] = useState<CharacterEdition>('2024');
  const [busy, setBusy] = useState(false);
  // Set synchronously: `busy` only changes on the next render, after a quick second tap.
  const starting = useRef(false);
  const [failed, setFailed] = useState(false);
  const drafts = useFocusedLoad<StoredDraft[]>(useCallback(() => listDrafts(db), [db]));
  const editions = CHARACTER_EDITIONS.map((value) => ({ value, label: t(`edition.${value}`) }));

  const open = (id: number) => guard(() => router.push({ pathname: '/character/guided', params: { draft: String(id) } }));

  const start = async () => {
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const id = await startDraft(db, edition);
      if (isHere()) open(id);
    } catch (e) {
      console.error('[creation] start failed', e);
      setFailed(true);
    } finally {
      starting.current = false;
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    await deleteCharacterDraft(db, id);
    drafts.reload();
  };

  return (
    <>
      <Stack.Screen options={{ title: t('creation.newTitle') }} />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <Text variant="headline" accessibilityRole="header">
            {t('creation.editionTitle')}
          </Text>
          <Segmented<CharacterEdition>
            options={editions}
            value={edition}
            onChange={setEdition}
            accessibilityLabel={t('creation.editionTitle')}
          />
          <Text variant="small" color="textMuted">
            {t('creation.editionHelp')}
          </Text>
        </View>

        <View style={styles.section}>
          <Text variant="headline" accessibilityRole="header">
            {t('creation.modeTitle')}
          </Text>
          <ModeCard
            title={t('creation.guided.title')}
            who={t('creation.guided.who')}
            why={t('creation.guided.why')}
            action={t('creation.guided.action')}
            primary
            busy={busy}
            onPress={() => void start()}
          />
          {failed ? (
            <Text variant="small" color="danger" accessibilityLiveRegion="polite">
              {t('creation.startError')}
            </Text>
          ) : null}
          <ModeCard
            title={t('creation.free.title')}
            who={t('creation.free.who')}
            why={t('creation.free.why')}
            action={t('creation.free.action')}
            disabled={busy}
            onPress={() => guard(() => router.push({ pathname: '/character/free', params: { edition, from: 'new' } }))}
          />
        </View>

        {drafts.status === 'error' ? (
          <View style={styles.section}>
            <Text variant="small" color="danger">
              {t('creation.drafts.loadError')}
            </Text>
            <Button label={t('creation.drafts.retry')} compact onPress={drafts.reload} />
          </View>
        ) : null}
        {drafts.status === 'ready' && drafts.data.length > 0 ? (
          <View style={styles.section}>
            <Text variant="headline" accessibilityRole="header">
              {t('creation.drafts.title')}
            </Text>
            <Text variant="small" color="textMuted">
              {t('creation.drafts.note')}
            </Text>
            <DraftList drafts={drafts.data} onResume={open} onDelete={remove} />
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, gap: spacing.xxl },
  section: { gap: spacing.md },
});
