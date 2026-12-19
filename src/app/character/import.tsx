import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CharacterForm } from '@/components/characters';
import { ImportReview } from '@/components/import';
import { Button, Text } from '@/components/ui';
import type { NewCharacterInput } from '@/db';
import { speedUnitFor, validateDraft, type CharacterDraft } from '@/features/characters';
import {
  ImportError,
  draftFromImport,
  matchSpells,
  planSpells,
  saveImportedCharacter,
  sourceForFile,
  withResolution,
  type ImportedCharacterDraft,
  type SpellPlanItem,
  type SpellResolution,
} from '@/features/import';
import { takePendingImport } from '@/features/import/pendingImport';
import { FileReadError, pickImportFile, readFileBytes, type PickedFile } from '@/features/import/pickFile';
import { getOriginCatalog } from '@/features/origins';
import { loadSpellEntries } from '@/features/spells';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useLocale, useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

type State =
  /** Opened with no file waiting (the app was reloaded, or a deep link): offer the picker. */
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'review'; draft: ImportedCharacterDraft; plan: SpellPlanItem[] }
  | { status: 'edit'; draft: ImportedCharacterDraft; plan: SpellPlanItem[]; form: CharacterDraft };

/**
 * Import of a character from a picked file: read, parse, match the spells,
 * then a review screen. Nothing is written until "Save", which goes through
 * the same validation as the form ("Edit before saving" opens the form,
 * pre-filled with what was read).
 */
export default function ImportCharacterScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { isHere } = useScreenExit();
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const { locale } = useLocale();
  const unit = speedUnitFor(locale);
  // What the sheet names exactly in the SRD of its edition is linked; the text stays its original.
  const link = useMemo(() => ({ catalog: getOriginCatalog(), locale }), [locale]);

  // The file comes from the picker through a module store, taken once when the screen opens
  // (a state initialiser keeps it through re-renders; React keeps the first result in development).
  const [pending] = useState(takePendingImport);
  const [file, setFile] = useState<Pick<PickedFile, 'uri' | 'size'> | null>(
    pending ? { uri: pending.uri, size: pending.size } : null,
  );
  const [state, setState] = useState<State>(pending ? { status: 'loading' } : { status: 'idle' });
  const [saving, setSaving] = useState(false);
  // Set synchronously: `saving` only changes on the next render, after a quick second tap.
  const savingRef = useRef(false);
  const [message, setMessage] = useState<string | null>(null);

  const errorMessage = useCallback(
    (e: unknown): string => {
      if (e instanceof FileReadError) return t(`import.error.${e.code}`, { mb: e.mb });
      if (e instanceof ImportError) return t(`import.error.${e.code}`);
      return t('import.error.readFailed');
    },
    [t],
  );

  // Read, parse and match whenever the file changes. The first await lets the
  // loading state paint before the CPU-bound parsing starts.
  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    (async () => {
      // Which step failed: logged so that an unexpected error is never silent.
      let stage = 'read';
      try {
        await new Promise((resolve) => setTimeout(resolve, 0));
        const bytes = await readFileBytes(file);
        stage = 'parse';
        const draft = await sourceForFile().parse(bytes);
        stage = 'match';
        const entries = await loadSpellEntries(db);
        const plan = planSpells(matchSpells(draft.spells, entries, draft.character.edition ?? '2014'));
        if (!cancelled) setState({ status: 'review', draft, plan });
      } catch (e) {
        // The technical detail stays in the console, never on screen. An expected ImportError
        // (an invalid file) is only a warning, so it does not raise the LogBox alert.
        if (e instanceof ImportError || e instanceof FileReadError) {
          console.warn(`[import] failed at stage "${stage}"`, e.name, e.message);
        } else {
          console.error(`[import] failed at stage "${stage}"`, e, e instanceof Error ? e.stack : '');
        }
        if (!cancelled) setState({ status: 'error', message: errorMessage(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file, db, errorMessage]);

  const pickAnother = useCallback(async () => {
    try {
      const picked = await pickImportFile();
      if (picked) {
        setMessage(null);
        setState({ status: 'loading' });
        setFile({ uri: picked.uri, size: picked.size });
      }
    } catch (e) {
      setState({ status: 'error', message: errorMessage(e) });
    }
  }, [errorMessage]);

  const resolve = useCallback((index: number, resolution: SpellResolution) => {
    setState((s) => (s.status === 'review' || s.status === 'edit' ? { ...s, plan: withResolution(s.plan, index, resolution) } : s));
  }, []);

  // Used by the review button and by the form ("Edit before saving"): one save at a
  // time, and a failure is logged here (the form only shows its own generic message).
  const save = useCallback(
    async (patch: NewCharacterInput, plan: SpellPlanItem[]) => {
      if (savingRef.current) return;
      savingRef.current = true;
      try {
        const id = await saveImportedCharacter(db, patch, plan, t('import.spells.noteHeading'));
        // Not over another screen, if the user left during the save.
        if (isHere()) router.replace({ pathname: '/character/[id]', params: { id: String(id) } });
      } catch (e) {
        // Released only on failure: after a success the screen is being replaced.
        savingRef.current = false;
        console.error('[import] save failed', e, e instanceof Error ? e.stack : '');
        throw e;
      }
    },
    [db, router, t, isHere],
  );

  const saveFromReview = useCallback(async () => {
    if (saving || savingRef.current || state.status !== 'review') return;
    const form = draftFromImport(state.draft.character, unit, link);
    const result = validateDraft(form, unit);
    if (!result.ok) {
      // Something the sheet did not give (or gave wrong): let the user finish it in the form.
      setMessage(t('import.saveIncomplete'));
      setState({ status: 'edit', draft: state.draft, plan: state.plan, form });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await save(result.patch, state.plan);
    } catch {
      setMessage(t('import.saveFailed'));
      setSaving(false);
    }
  }, [state, saving, unit, link, save, t]);

  if (state.status === 'edit') {
    return (
      <>
        <Stack.Screen options={{ title: t('import.editTitle') }} />
        <CharacterForm
          initial={state.form}
          unit={unit}
          submitLabel={t('import.action.save')}
          onCancel={() => setState({ status: 'review', draft: state.draft, plan: state.plan })}
          onSubmit={(patch) => save(patch, state.plan)}
        />
      </>
    );
  }

  if (state.status === 'review') {
    return (
      <>
        <Stack.Screen options={{ title: t('import.reviewTitle') }} />
        <ImportReview
          draft={state.draft}
          plan={state.plan}
          onResolve={resolve}
          onEdit={() => {
            setMessage(null);
            setState({ status: 'edit', draft: state.draft, plan: state.plan, form: draftFromImport(state.draft.character, unit, link) });
          }}
          onSave={saveFromReview}
          saving={saving}
          message={message}
        />
      </>
    );
  }

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + spacing.xl }]}>
      <Stack.Screen options={{ title: t('import.title') }} />
      {state.status === 'loading' ? (
        <View style={styles.center} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.accent} size="large" />
          <Text variant="headline">{t('import.loading')}</Text>
          <Text variant="small" color="textMuted" style={styles.centerText}>
            {t('import.loadingHint')}
          </Text>
        </View>
      ) : state.status === 'idle' ? (
        <View style={styles.center} accessibilityLiveRegion="polite">
          <Text variant="body" style={styles.centerText}>
            {t('import.noFile')}
          </Text>
          <Button label={t('import.pick')} variant="primary" onPress={pickAnother} />
          <Button label={t('import.back')} variant="ghost" onPress={() => router.back()} />
        </View>
      ) : (
        <View style={styles.center} accessibilityLiveRegion="polite">
          <Text variant="body" color="danger" style={styles.centerText} accessibilityRole="alert">
            {state.message}
          </Text>
          <Button label={t('import.pickAnother')} variant="primary" onPress={pickAnother} />
          <Button label={t('import.back')} variant="ghost" onPress={() => router.back()} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: screenGutter },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  centerText: { textAlign: 'center' },
});
