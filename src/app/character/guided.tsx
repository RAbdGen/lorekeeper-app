import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { DeleteDraftSheet, GuidedCreation } from '@/components/creation';
import { intParam } from '@/components/origins';
import { Button, Text } from '@/components/ui';
import { deleteCharacterDraft } from '@/db';
import { GUIDED_CREATION_ENABLED, loadDraft, type StoredDraft } from '@/features/creation';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

/** Guided creation of the draft `?draft=<id>`. */
export default function GuidedCreationScreen() {
  const { draft } = useLocalSearchParams<{ draft?: string }>();
  const id = intParam(draft, 0);
  // Another draft in the same screen starts over, with its own state and its own writer.
  return GUIDED_CREATION_ENABLED ? <DraftScreen key={id} id={id} /> : <Redirect href="/character/free" />;
}

type State = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | StoredDraft;

/** Read once: the screen then owns the draft. */
function DraftScreen({ id }: { id: number }) {
  const { t } = useT();
  const db = useSQLiteContext();
  const { leave } = useScreenExit();
  const bottom = useBottomInset(spacing.xl);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [deleting, setDeleting] = useState<StoredDraft | null>(null);

  const load = useCallback(
    () =>
      loadDraft(db, id).then(
        (found): State => found ?? { status: 'missing' },
        (e): State => {
          console.error('[creation] draft not loaded', e);
          return { status: 'error' };
        },
      ),
    [db, id],
  );
  useEffect(() => {
    let cancelled = false;
    void load().then((next) => !cancelled && setState(next));
    return () => {
      cancelled = true;
    };
  }, [load]);

  if (state.status === 'ready') return <GuidedCreation draft={state.draft} />;

  return (
    <View style={[styles.center, { paddingBottom: bottom }]}>
      <Stack.Screen options={{ title: t('creation.guidedTitle') }} />
      {state.status === 'loading' ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <>
          <Text variant="headline" style={styles.centerText} accessibilityRole="header">
            {state.status === 'unreadable'
              ? t('creation.drafts.unreadable')
              : state.status === 'missing'
                ? t('creation.notFoundTitle')
                : t('creation.loadError')}
          </Text>
          {state.status === 'error' ? (
            <Button label={t('creation.drafts.retry')} onPress={() => void load().then(setState)} />
          ) : (
            <Text variant="body" color="textMuted" style={styles.centerText}>
              {state.status === 'unreadable' ? t(`creation.drafts.unreadableReason.${state.reason}`) : t('creation.notFoundBody')}
            </Text>
          )}
          {state.status === 'unreadable' ? (
            <Button label={t('creation.drafts.deleteConfirm')} variant="danger" icon="trash" onPress={() => setDeleting(state)} />
          ) : null}
          <Button label={t('creation.back')} variant="ghost" onPress={() => leave()} />
        </>
      )}
      <DeleteDraftSheet
        draft={deleting}
        onClose={() => setDeleting(null)}
        onDelete={async (draftId) => {
          await deleteCharacterDraft(db, draftId);
          leave();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: screenGutter,
    backgroundColor: colors.background,
  },
  centerText: { textAlign: 'center' },
});
