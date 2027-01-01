import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import { CharacterForm } from '@/components/characters';
import { Button, Text } from '@/components/ui';
import { createCharacterFromDraft, listCustomOrigins, listSpells, type NewCharacterInput } from '@/db';
import { speedUnitFor, validateDraft, type CharacterDraft } from '@/features/characters';
import {
  deriveCharacter,
  deriveSpells,
  dropMissingChoices,
  isPristine,
  reconcileChoices,
  resumeStep,
  visibleSteps,
  type GuidedDraft,
  type GuidedSpell,
  type StepContext,
  type StepId,
} from '@/features/creation';
import { keptLabel, makeLookup, withDeletedOrigins, type OriginLookup } from '@/features/origins';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomClasses } from '@/hooks/useClassName';
import { useCustomSpells } from '@/hooks/useCustomSpells';
import { useGuidedDraft } from '@/hooks/useGuidedDraft';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useScreenExit } from '@/hooks/useScreenExit';
import { bulletList, useLocale, useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';
import { ExitSheet } from './ExitSheet';
import { StepProgress } from './StepProgress';
import { availableSteps, guidedStep } from './steps/registry';
import type { StepProps } from './steps/types';
import { useStepTitle } from './useStepTitle';

/**
 * The guided creation of one draft, on one screen: the step is in the draft, not in the route, so "back" goes
 * to the previous step, and from the first one asks before leaving. Saving the character deletes the draft.
 */
export function GuidedCreation({ draft }: { draft: GuidedDraft }) {
  const { t } = useT();
  const { locale } = useLocale();
  const [unit] = useState(() => speedUnitFor(locale));
  const db = useSQLiteContext();
  const router = useRouter();
  const { leave } = useScreenExit();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();
  const footerInset = useBottomInset(spacing.md, keyboardVisible);
  const titleOf = useStepTitle();
  const { edition } = draft;
  const { state, change, status, writer } = useGuidedDraft(draft);
  const { lookup, newest, status: lookupStatus, reload } = useOriginLookup();
  const customSpells = useCustomSpells(locale);
  const customClasses = useCustomClasses();

  const [shownErrors, setShownErrors] = useState<StepId | null>(null);
  const [exiting, setExiting] = useState<'no' | 'ask' | 'failed'>('no');
  // Set once, to go: how many screens to close, then the sheet to open.
  const [leaving, setLeaving] = useState<{ count: number; sheet: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  // Set synchronously: `busy` only changes on the next render, after a quick second tap.
  const working = useRef(false);
  const [createFailed, setCreateFailed] = useState(false);
  // What the guided creation cannot fill in yet is completed in the form.
  const [form, setForm] = useState<CharacterDraft | null>(null);

  // The options deleted since they were chosen, as on the sheets: the name stays.
  const withoutDeleted = useCallback(
    (ctx: StepContext, known: OriginLookup, upTo?: number) => {
      const names = withDeletedOrigins(known);
      const kept = dropMissingChoices({ ...ctx, lookup: known }, new Set(known.customs.keys()), {
        newest: upTo,
        label: (use) => keptLabel(names, use, locale),
      });
      // What an earlier choice made impossible goes too (a draft written before a fix, a changed background).
      return reconcileChoices({ ...ctx, choices: kept, lookup: known });
    },
    [locale],
  );
  useEffect(() => {
    if (lookupStatus !== 'ready') return;
    change((s) => {
      const choices = withoutDeleted({ edition, choices: s.choices, lookup, customSpells, customClasses }, lookup, newest);
      return choices === s.choices ? s : { ...s, choices };
    }, 'choice');
  }, [change, edition, lookup, lookupStatus, newest, withoutDeleted, customSpells, customClasses]);

  const ctx = useMemo<StepContext>(
    () => ({ edition, choices: state.choices, lookup, customSpells, customClasses }),
    [edition, state.choices, lookup, customSpells, customClasses],
  );
  const available = useMemo(() => availableSteps(edition), [edition]);
  const steps = visibleSteps(ctx, available);
  const step = resumeStep(ctx, available, state.step);
  const index = steps.indexOf(step);
  const { Component, errors: errorsOf } = guidedStep(step);
  const errors = errorsOf(ctx);
  const onRecap = step === 'recap';
  const incomplete = onRecap ? steps.filter((id) => guidedStep(id).errors(ctx).length > 0) : [];
  const derived = useMemo(() => (onRecap ? validateDraft(deriveCharacter(ctx, unit, locale), unit) : null), [onRecap, ctx, unit, locale]);

  const announcement = t('creation.progressLabel', { index: index + 1, count: steps.length, step: titleOf(step, edition) });
  const announced = useRef(step);
  useEffect(() => {
    if (announced.current === step) return;
    announced.current = step;
    AccessibilityInfo.announceForAccessibility(announcement);
  }, [step, announcement]);

  const goTo = (id: StepId) => {
    setShownErrors(null);
    setCreateFailed(false);
    change((s) => (s.step === id ? s : { ...s, step: id }), 'choice');
  };
  // Every change goes through `reconcileChoices`: a choice that the new one made impossible does not stay.
  const update: StepProps['update'] = (make, kind = 'choice') =>
    change((s) => {
      const made = make(s.choices);
      const choices = made === s.choices ? made : reconcileChoices({ edition, choices: made, lookup, customSpells });
      return choices === s.choices ? s : { ...s, choices };
    }, kind);

  const next = () => {
    if (errors.length > 0) setShownErrors(step);
    else if (index + 1 < steps.length) goTo(steps[index + 1]);
  };

  // Leaving. The draft is written first: what cannot be written is told, and only then lost on purpose.
  const exit = async (anyway: boolean) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    const stored = await writer.flush();
    working.current = false;
    setBusy(false);
    if (!stored && !anyway) {
      setExiting('failed');
      return;
    }
    setExiting('no');
    setLeaving({ count: 1, sheet: null });
  };
  const askExit = () => {
    if (isPristine(state.choices)) void exit(true);
    else setExiting('ask');
  };
  const previous = () => {
    if (index > 0) goTo(steps[index - 1]);
    else askExit();
  };

  usePreventRemove(leaving === null, () => {
    if (working.current) return;
    if (form) setForm(null);
    else previous();
  });
  // Once the prevention above is off (it follows the state).
  useEffect(() => {
    if (leaving === null || !leave(leaving.count)) return;
    if (leaving.sheet !== null) router.push({ pathname: '/character/[id]', params: { id: String(leaving.sheet) } });
  }, [leaving, leave, router]);

  /** Creates the character and deletes the draft, together. Nothing of the draft is written meanwhile or after. */
  const save = async (input: NewCharacterInput, spells: readonly GuidedSpell[]) => {
    await writer.stop();
    let id: number;
    try {
      ({ id } = await createCharacterFromDraft(db, draft.id, input, spells));
    } catch (e) {
      console.error('[creation] character not created', e);
      void writer.resume();
      throw e;
    }
    // The screen of the two modes goes too: back from the sheet is the list.
    setLeaving({ count: 2, sheet: id });
  };

  // Read again: a ref to an option or a spell deleted meanwhile would be refused.
  const freshContext = async (): Promise<StepContext> => {
    const [customs, spells] = await Promise.all([listCustomOrigins(db), listSpells(db, { locale, source: 'custom' })]);
    const known = makeLookup(lookup.catalog, customs);
    const base: StepContext = { ...ctx, customSpells: spells };
    return { ...base, choices: withoutDeleted(base, known), lookup: known };
  };

  const saveFromForm = async (input: NewCharacterInput) => {
    if (working.current) return;
    working.current = true;
    try {
      await save(input, deriveSpells(await freshContext()));
    } catch (e) {
      // Released only on failure: after a success the screen is going away.
      working.current = false;
      throw e;
    }
  };

  const finish = async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setCreateFailed(false);
    try {
      const fresh = await freshContext();
      const character = deriveCharacter(fresh, unit, locale);
      const result = validateDraft(character, unit);
      if (result.ok) {
        await save(result.patch, deriveSpells(fresh));
        return;
      }
      setForm(character);
    } catch {
      setCreateFailed(true);
    }
    working.current = false;
    setBusy(false);
  };

  if (form) {
    return (
      <>
        <Stack.Screen options={{ title: t('creation.recap.formTitle'), headerRight: undefined }} />
        <CharacterForm
          initial={form}
          unit={unit}
          submitLabel={t('creation.recap.create')}
          onCancel={() => {
            if (!working.current) setForm(null);
          }}
          onSubmit={saveFromForm}
        />
      </>
    );
  }

  const shown = shownErrors === step ? errors : [];
  return (
    <>
      <Stack.Screen
        options={{
          title: t('creation.guidedTitle'),
          headerRight: () => <Button label={t('creation.quit')} variant="ghost" compact disabled={busy} onPress={askExit} />,
        }}
      />
      {/* Android is edge-to-edge: lift the step above the keyboard (offset: the native header). */}
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
        {/* By key: each step starts at its top. */}
        <ScrollView
          key={step}
          style={styles.screen}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <StepProgress index={index + 1} count={steps.length} step={titleOf(step, edition)} />
          <Component
            ctx={ctx}
            update={update}
            errors={shown}
            steps={steps}
            goTo={goTo}
            optionsFailed={lookupStatus === 'error'}
            retryOptions={reload}
          />
          {onRecap && derived && !derived.ok && incomplete.length === 0 ? (
            <Text variant="small" color="textMuted">
              {t('creation.recap.toForm')}
            </Text>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerInset }]}>
          {shown.map((code) => (
            <Text key={code} variant="small" color="danger" accessibilityLiveRegion="polite">
              {t(`creation.error.${code}`)}
            </Text>
          ))}
          {incomplete.length > 0 ? (
            <Text variant="small" color="danger" accessibilityLiveRegion="polite">
              {`${t('creation.recap.incomplete')} ${bulletList(incomplete.map((id) => titleOf(id, edition)))}`}
            </Text>
          ) : null}
          {createFailed ? (
            <Text variant="small" color="danger" accessibilityLiveRegion="polite">
              {t('creation.recap.createError')}
            </Text>
          ) : null}
          {status === 'error' ? (
            <View style={styles.row}>
              <Text variant="small" color="danger" accessibilityLiveRegion="polite" style={styles.flex}>
                {t('creation.saveError')}
              </Text>
              <Button label={t('creation.retrySave')} compact onPress={() => void writer.flush()} />
            </View>
          ) : null}
          <View style={styles.row}>
            <Button label={t('creation.previous')} variant="ghost" disabled={busy} onPress={previous} />
            {onRecap ? (
              <Button
                label={busy ? t('creation.recap.creating') : t(derived?.ok ? 'creation.recap.create' : 'creation.recap.completeInForm')}
                variant="primary"
                busy={busy}
                disabled={incomplete.length > 0}
                onPress={() => void finish()}
                style={styles.flex}
              />
            ) : (
              <Button label={t('creation.next')} variant="primary" disabled={busy} onPress={next} style={styles.flex} />
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
      <ExitSheet
        visible={exiting !== 'no'}
        failed={exiting === 'failed'}
        busy={busy}
        onStay={() => setExiting('no')}
        onLeave={() => void exit(exiting === 'failed')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  footer: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: screenGutter,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
});
