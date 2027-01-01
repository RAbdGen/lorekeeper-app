import { Stack, useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/spells';
import { BottomSheet, Button, Text, TextField } from '@/components/ui';
import { SPELL_SCHOOLS, getSpellBySlug } from '@/db';
import { notifyDataImported } from '@/features/backup/events';
import {
  emptySpellDraft,
  saveSpellDraft,
  spellDraftErrors,
  spellToDraft,
  type SpellDraft,
  type SpellDraftField,
  type SpellFormTarget,
} from '@/features/spells';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useClassIds } from '@/hooks/useClassIds';
import { useClassName } from '@/hooks/useClassName';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useScreenExit } from '@/hooks/useScreenExit';
import { sortByLabel, useLocale, useT } from '@/i18n';
import { isClassId } from '@/rules';
import { colors, screenGutter, spacing } from '@/theme';

const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

type Loaded = { draft: SpellDraft; target: SpellFormTarget } | 'loading' | 'missing';

/**
 * Create one of the user's own spells (`classId` preselects a class), edit it (`edit=<slug>`) or start from a copy
 * of any spell (`copy=<slug>`): nothing is written before "Save". `back`: return to the caller after saving
 * instead of showing the new spell.
 */
export default function CustomSpellScreen() {
  const params = useLocalSearchParams<{ edit?: string; copy?: string; classId?: string; back?: string }>();
  const { edit, copy, classId } = params;
  const db = useSQLiteContext();
  const { locale } = useLocale();
  const [loaded, setLoaded] = useState<Loaded>('loading');

  useEffect(() => {
    let cancelled = false;
    (async (): Promise<Loaded> => {
      const slug = edit ?? copy;
      if (!slug) return { draft: emptySpellDraft(classId && isClassId(classId) ? classId : null), target: { kind: 'new', locale } };
      const [spell, other] = await Promise.all([
        getSpellBySlug(db, slug, locale),
        getSpellBySlug(db, slug, locale === 'fr' ? 'en' : 'fr'),
      ]);
      // An SRD spell is read-only: it can only be copied.
      if (!spell || (edit && spell.source === 'srd')) return 'missing';
      return { draft: spellToDraft(spell), target: edit ? { kind: 'edit', spell } : { kind: 'copy', spell, other } };
    })().then(
      (next) => !cancelled && setLoaded(next),
      () => !cancelled && setLoaded('missing'),
    );
    return () => {
      cancelled = true;
    };
    // The form keeps what was read when it opened: a change of language must not reload over what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, edit, copy, classId]);

  if (typeof loaded === 'string') return <Waiting missing={loaded === 'missing'} />;
  return <SpellForm initial={loaded.draft} target={loaded.target} back={params.back === '1'} />;
}

function Waiting({ missing }: { missing: boolean }) {
  const { t } = useT();
  return (
    <View style={[styles.screen, styles.center]}>
      <Stack.Screen options={{ title: '' }} />
      {missing ? (
        <Text variant="headline">{t('spell.notFoundTitle')}</Text>
      ) : (
        <ActivityIndicator color={colors.accent} />
      )}
    </View>
  );
}

function SpellForm({ initial, target, back }: { initial: SpellDraft; target: SpellFormTarget; back: boolean }) {
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const db = useSQLiteContext();
  const router = useRouter();
  const classIds = useClassIds();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();
  const footerInset = useBottomInset(spacing.md, keyboardVisible);
  const { isHere, leave } = useScreenExit();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<SpellDraftField[]>([]);
  const [busy, setBusy] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  // Set synchronously: `busy` only changes on the next render, after a quick second tap.
  const saving = useRef(false);

  // Leaving with unsaved changes asks first, as the character form does; saving lifts the guard before it navigates.
  const [discard, setDiscard] = useState<{ repeat: () => void } | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const startJson = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = useMemo(() => JSON.stringify(draft) !== startJson, [draft, startJson]);
  const disablePrevention = usePreventRemove(dirty && !busy && !discarding, ({ repeat }) => setDiscard({ repeat }));

  const set = <K extends keyof SpellDraft>(key: K, value: SpellDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((list) => list.filter((field) => field !== key));
  };
  const errorText = (field: SpellDraftField) => (errors.includes(field) ? t('spellForm.required') : null);
  const toggle = (key: 'ritual' | 'concentration' | 'verbal' | 'somatic' | 'material', label: string, name = label) => (
    <Chip label={label} accessibilityLabel={name} selected={draft[key]} onPress={() => set(key, !draft[key])} />
  );

  const save = async () => {
    const missing = spellDraftErrors(draft);
    setErrors(missing);
    if (missing.length > 0 || saving.current) return;
    saving.current = true;
    setBusy(true);
    setSaveFailed(false);
    try {
      const slug = await saveSpellDraft(db, draft, target);
      disablePrevention();
      // The grimoire and the pickers keep the spells in memory.
      notifyDataImported();
      if (back || target.kind === 'edit') leave();
      else if (isHere()) router.replace({ pathname: '/spell/[slug]', params: { slug } });
    } catch (e) {
      console.warn('[spells] not saved', e instanceof Error ? e.message : e);
      saving.current = false;
      setSaveFailed(true);
      setBusy(false);
    }
  };

  const title = t(target.kind === 'edit' ? 'spellForm.editTitle' : target.kind === 'copy' ? 'spellForm.copyTitle' : 'spellForm.newTitle');

  return (
    <>
      <Stack.Screen options={{ title }} />
      {/* Android is edge-to-edge: lift the form above the keyboard (offset: the native header). */}
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {target.kind !== 'new' && target.spell.locale !== locale ? (
            <Text variant="caption" color="textFaint">
              {t('spell.fallbackNote', { language: t(`spell.languageName.${target.spell.locale}`) })}
            </Text>
          ) : null}
          <TextField
            label={t('spellForm.name')}
            value={draft.name}
            onChangeText={(v) => set('name', v)}
            maxLength={80}
            error={errorText('name')}
          />
          <Group label={t('spellForm.level')} error={errorText('level')}>
            {LEVELS.map((level) => (
              <Chip
                key={level}
                label={level === 0 ? t('grimoire.levelCantrip') : String(level)}
                accessibilityLabel={level === 0 ? t('spellLevel.cantrip') : t('spellLevel.level', { level })}
                selected={draft.level === level}
                onPress={() => set('level', level)}
              />
            ))}
          </Group>
          <Group label={t('spellForm.school')} error={errorText('school')}>
            {sortByLabel(SPELL_SCHOOLS, (s) => t(`school.${s}`), locale).map((school) => (
              <Chip key={school} label={t(`school.${school}`)} selected={draft.school === school} onPress={() => set('school', school)} />
            ))}
          </Group>
          <Group label={t('spell.classes')} hint={t('spellForm.classesHint')}>
            {classIds.map((id) => (
              <Chip
                key={id}
                label={classLabel(id)}
                selected={draft.classes.includes(id)}
                onPress={() => set('classes', draft.classes.includes(id) ? draft.classes.filter((c) => c !== id) : [...draft.classes, id])}
              />
            ))}
          </Group>
          <TextField
            label={t('spell.castingTime')}
            value={draft.castingTime}
            onChangeText={(v) => set('castingTime', v)}
            placeholder={t('spellForm.castingTimePlaceholder')}
            maxLength={200}
            error={errorText('castingTime')}
          />
          <TextField
            label={t('spell.range')}
            value={draft.range}
            onChangeText={(v) => set('range', v)}
            placeholder={t('spellForm.rangePlaceholder')}
            maxLength={200}
            error={errorText('range')}
          />
          <Group label={t('spell.components')}>
            {toggle('verbal', t('spell.componentVerbal'), t('spellForm.verbal'))}
            {toggle('somatic', t('spell.componentSomatic'), t('spellForm.somatic'))}
            {toggle('material', t('spell.componentMaterial'), t('spellForm.material'))}
          </Group>
          {draft.material ? (
            <TextField label={t('spellForm.materialText')} value={draft.materialText} onChangeText={(v) => set('materialText', v)} maxLength={500} />
          ) : null}
          <TextField
            label={t('spell.duration')}
            value={draft.duration}
            onChangeText={(v) => set('duration', v)}
            placeholder={t('spellForm.durationPlaceholder')}
            maxLength={200}
            error={errorText('duration')}
          />
          <View style={styles.chips}>
            {toggle('concentration', t('spell.concentration'))}
            {toggle('ritual', t('spell.ritual'))}
          </View>
          <TextField
            label={t('spellForm.description')}
            value={draft.description}
            onChangeText={(v) => set('description', v)}
            multiline
            error={errorText('description')}
          />
          <TextField label={t('spell.higherLevels')} value={draft.higherLevels} onChangeText={(v) => set('higherLevels', v)} multiline />
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerInset }]}>
          {errors.length > 0 ? (
            <Text variant="small" color="danger" accessibilityLiveRegion="polite">
              {t('spellForm.errorSummary')}
            </Text>
          ) : null}
          {saveFailed ? (
            <Text variant="small" color="danger" accessibilityLiveRegion="polite">
              {t('spellForm.saveError')}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button label={t('spellForm.cancel')} variant="ghost" onPress={() => router.back()} />
            <Button
              label={t(busy ? 'spellForm.saving' : 'spellForm.save')}
              variant="primary"
              icon="check"
              busy={busy}
              onPress={() => void save()}
              style={styles.flex}
            />
          </View>
        </View>
      </KeyboardAvoidingView>

      <BottomSheet
        visible={discard !== null}
        title={t('characterForm.discard.title')}
        closeLabel={t('characterForm.discard.stay')}
        onClose={() => setDiscard(null)}
      >
        <View style={styles.sheetBody}>
          <Text variant="body" color="textMuted">
            {t('characterForm.discard.body')}
          </Text>
          <View style={styles.sheetActions}>
            <Button label={t('characterForm.discard.stay')} variant="ghost" onPress={() => setDiscard(null)} />
            <Button
              label={t('characterForm.discard.leave')}
              variant="danger"
              onPress={() => {
                const pending = discard;
                setDiscard(null);
                setDiscarding(true);
                pending?.repeat();
              }}
            />
          </View>
        </View>
      </BottomSheet>
    </>
  );
}

/** A labelled set of chips, with its error or its hint. */
function Group({ label, error, hint, children }: { label: string; error?: string | null; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      <View style={styles.chips}>{children}</View>
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textFaint">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: screenGutter },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  flex: { flex: 1 },
  field: { gap: spacing.sm },
  // The row gap leaves room for the hit slop of the chips.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.md },
  footer: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: screenGutter,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sheetBody: { gap: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  sheetActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, flexWrap: 'wrap' },
});
