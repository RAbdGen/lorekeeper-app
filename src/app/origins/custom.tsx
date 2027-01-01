import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CustomFeatureFields, SubclassMagicFields, editionParam, intParam, stringParam, usePickFlow } from '@/components/origins';
import { ScoreStepper } from '@/components/creation/steps/parts';
import { Chip, ChipList } from '@/components/spells';
import { BottomSheet, Button, Segmented, Text, TextField } from '@/components/ui';
import {
  CUSTOM_ORIGIN_KINDS,
  MAX_ABILITY_BONUS,
  customOriginName,
  getCustomOrigin,
  getCustomOriginUsage,
  isSpeciesKind,
  type CustomFeature,
  type CustomOrigin,
  type CustomOriginKind,
  type CustomOriginUsage,
  type Locale,
  type OriginEdition,
  type ScoreBonuses,
  type SubclassSpell,
  type SubclassSpellcasting,
} from '@/db';
import { createOrigin, deleteOrigin, findCustom, findSpecies, localized, updateOrigin, type PickResult } from '@/features/origins';
import { useClassName } from '@/hooks/useClassName';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useScreenExit } from '@/hooks/useScreenExit';
import { sortByLabel, useLocale, useT } from '@/i18n';
import { ABILITIES, SKILL_IDS, isClassId, type ClassId, type SkillId } from '@/rules';
import { colors, screenGutter, spacing } from '@/theme';

type EditionChoice = OriginEdition | 'both';

interface Draft {
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  edition: EditionChoice;
  features: CustomFeature[];
  skills: SkillId[];
  spells: readonly SubclassSpell[];
  spellcasting: SubclassSpellcasting | null;
  abilityBonuses: ScoreBonuses;
}

const isKind = (value: string | undefined): value is CustomOriginKind =>
  value !== undefined && (CUSTOM_ORIGIN_KINDS as readonly string[]).includes(value);

/**
 * Create or edit one of the user's own options: name and description in French and English, edition.
 * Opened from a picker ("Other: create an option"), the new option is chosen right away and the form of
 * the character comes back. Opened from a custom option's detail (`id`), edits it, or deletes it.
 */
export default function CustomOriginScreen() {
  const params = useLocalSearchParams<{
    kind?: string;
    id?: string;
    classId?: string;
    parentRef?: string;
    edition?: string;
    name?: string;
    requestId?: string;
    depth?: string;
  }>();
  const db = useSQLiteContext();
  const { locale } = useLocale();
  const id = intParam(params.id, 0);
  const kindParam = stringParam(params.kind);
  const [existing, setExisting] = useState<CustomOrigin | null | 'loading'>(id > 0 ? 'loading' : null);

  useEffect(() => {
    if (id <= 0) return;
    let cancelled = false;
    getCustomOrigin(db, id).then(
      (origin) => !cancelled && setExisting(origin),
      () => !cancelled && setExisting(null),
    );
    return () => {
      cancelled = true;
    };
  }, [db, id]);

  if (existing === 'loading') {
    return (
      <View style={[styles.screen, styles.center]}>
        <Stack.Screen options={{ title: '' }} />
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  const kind = existing?.kind ?? (isKind(kindParam) ? kindParam : null);
  if (!kind || (id > 0 && !existing)) return <Gone />;

  const classParam = stringParam(params.classId);
  const prefill = stringParam(params.name) ?? '';
  const initial: Draft = existing
    ? {
        name: { ...existing.name },
        description: { ...existing.description },
        edition: existing.edition ?? 'both',
        features: existing.features,
        skills: existing.skills,
        spells: existing.spells,
        spellcasting: existing.spellcasting,
        abilityBonuses: existing.abilityBonuses,
      }
    : {
        name: { fr: locale === 'fr' ? prefill : '', en: locale === 'en' ? prefill : '' },
        description: { fr: '', en: '' },
        edition: editionParam(params.edition) ?? 'both',
        features: [],
        skills: [],
        spells: [],
        spellcasting: null,
        abilityBonuses: {},
      };

  return (
    <CustomOriginForm
      kind={kind}
      existing={existing}
      classId={existing?.classId ?? (classParam && isClassId(classParam) ? classParam : null)}
      parentRef={existing?.parentRef ?? stringParam(params.parentRef) ?? null}
      initial={initial}
      requestId={stringParam(params.requestId)}
      depth={intParam(params.depth, 1)}
    />
  );
}

function Gone() {
  const { t } = useT();
  return (
    <View style={[styles.screen, styles.center]}>
      <Stack.Screen options={{ title: '' }} />
      <Text variant="headline">{t('origins.detail.notFoundTitle')}</Text>
      <Text variant="body" color="textMuted">
        {t('origins.detail.notFoundBody')}
      </Text>
    </View>
  );
}

interface FormProps {
  kind: CustomOriginKind;
  existing: CustomOrigin | null;
  classId: ClassId | null;
  parentRef: string | null;
  initial: Draft;
  requestId: string | undefined;
  depth: number;
}

function CustomOriginForm({ kind, existing, classId, parentRef, initial, requestId, depth }: FormProps) {
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const db = useSQLiteContext();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();
  const { lookup } = useOriginLookup();
  const { pickMode, choose } = usePickFlow(requestId, depth);
  const { leave } = useScreenExit();
  const [draft, setDraft] = useState<Draft>(initial);
  const [nameError, setNameError] = useState(false);
  const [featureErrors, setFeatureErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const savingRef = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // The current language first.
  const locales: Locale[] = locale === 'fr' ? ['fr', 'en'] : ['en', 'fr'];
  const parentSrd = parentRef ? findSpecies(lookup.catalog, parentRef) : null;
  const parentCustom = parentRef ? findCustom(lookup, parentRef) : null;
  const parentKind = parentSrd?.options[0]?.kind;
  const parentEdition = parentSrd?.edition ?? parentCustom?.edition ?? null;
  // 2024: the increases come from the background.
  const givesScores = isSpeciesKind({ kind }) && (kind === 'species' ? draft.edition : parentEdition) !== '2024';
  // "Wizard subclass", "Lineage: Elf", or the kind.
  const context =
    kind === 'subclass' && classId
      ? t('origins.customForm.subclassOf', { class: classLabel(classId) })
      : kind === 'species_option'
        ? t('origins.customForm.optionOf', {
            kind: parentKind ? t(`origins.optionKind.${parentKind}`) : t('origins.customForm.kind.species_option'),
            parent: parentSrd ? localized(parentSrd.name, locale) : parentCustom ? customOriginName(parentCustom, locale) : '',
          })
        : t(`origins.customForm.kind.${kind}`);

  const setName = (l: Locale, value: string) => {
    setNameError(false);
    setDraft((d) => ({ ...d, name: { ...d.name, [l]: value } }));
  };
  const setDescription = (l: Locale, value: string) => setDraft((d) => ({ ...d, description: { ...d.description, [l]: value } }));

  const save = async () => {
    // A feature left completely empty is dropped, a started one needs a name.
    const texts = (f: CustomFeature) => [f.name.fr, f.name.en, f.description.fr, f.description.en].map((s) => s.trim());
    const features = draft.features.filter((f) => f.maxUses || f.cost || f.bonus || texts(f).some((s) => s !== ''));
    const nameless = features.some((f) => f.name.fr.trim() === '' && f.name.en.trim() === '');
    const noName = draft.name.fr.trim() === '' && draft.name.en.trim() === '';
    setNameError(noName);
    setFeatureErrors(nameless);
    if (noName || nameless) return;
    // Set synchronously: `busy` only changes on the next render, after a quick second tap.
    if (savingRef.current) return;
    savingRef.current = true;
    setBusy(true);
    setSaveFailed(false);
    const edition = kind === 'species_option' || draft.edition === 'both' ? null : draft.edition;
    const details = {
      name: draft.name,
      description: draft.description,
      edition,
      features,
      skills: draft.skills,
      ...(kind !== 'background' && { spells: draft.spells }),
      ...(kind === 'subclass' && { spellcasting: draft.spellcasting }),
      ...(isSpeciesKind({ kind }) && { abilityBonuses: draft.abilityBonuses }),
    };
    try {
      if (existing) {
        await updateOrigin(db, existing.id, details);
        leave();
        return;
      }
      const created = await createOrigin(db, { kind, classId, parentRef, ...details });
      // If the user went back during the save, nothing moves: the option exists (the lists were told, see
      // `createOrigin`) but is not chosen. If nobody waits for the answer any more, only this screen closes.
      if (!pickMode || !choose(resultFor(created, customOriginName(created, locale)))) leave();
    } catch {
      savingRef.current = false;
      setSaveFailed(true);
      setBusy(false);
    }
  };

  const editions: { value: EditionChoice; label: string }[] = [
    { value: '2024', label: t('edition.2024') },
    { value: '2014', label: t('edition.2014') },
    { value: 'both', label: t('origins.customForm.editionBoth') },
  ];

  return (
    <>
      <Stack.Screen options={{ title: existing ? t('origins.customForm.editTitle') : t('origins.customForm.newTitle') }} />
      {/* Android is edge-to-edge: lift the form above the keyboard (offset: the native header). */}
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <Text variant="bodyStrong" color="accent">
            {context}
          </Text>
          {locales.map((l) => (
            <TextField
              key={`name-${l}`}
              label={l === 'fr' ? t('origins.customForm.nameFr') : t('origins.customForm.nameEn')}
              value={draft.name[l]}
              onChangeText={(value) => setName(l, value)}
              autoCapitalize="words"
              maxLength={80}
              error={nameError && l === locale ? t('origins.customForm.nameRequired') : null}
            />
          ))}
          <Text variant="caption" color="textFaint">
            {t('origins.customForm.namesHint')}
          </Text>
          {locales.map((l) => (
            <TextField
              key={`description-${l}`}
              label={l === 'fr' ? t('origins.customForm.descriptionFr') : t('origins.customForm.descriptionEn')}
              value={draft.description[l]}
              onChangeText={(value) => setDescription(l, value)}
              multiline
            />
          ))}
          <Text variant="caption" color="textFaint">
            {t('origins.customForm.descriptionHint')}
          </Text>
          {kind === 'background' ? (
            <View style={styles.field}>
              <Text variant="label" color="textMuted">
                {t('origins.customForm.skills')}
              </Text>
              <ChipList>
                {sortByLabel(SKILL_IDS, (s) => t(`skill.${s}`), locale).map((skill) => {
                  const selected = draft.skills.includes(skill);
                  return (
                    <Chip
                      key={skill}
                      label={t(`skill.${skill}`)}
                      selected={selected}
                      onPress={() => setDraft((d) => ({ ...d, skills: selected ? d.skills.filter((s) => s !== skill) : [...d.skills, skill] }))}
                    />
                  );
                })}
              </ChipList>
              <Text variant="caption" color="textFaint">
                {t('origins.customForm.skillsHint')}
              </Text>
            </View>
          ) : (
            <CustomFeatureFields
              features={draft.features}
              showErrors={featureErrors}
              classId={classId}
              edition={draft.edition === 'both' ? null : draft.edition}
              onChange={(change) => setDraft((d) => ({ ...d, features: change(d.features) }))}
            />
          )}
          {givesScores ? (
            <View style={styles.field}>
              <Text variant="headline" color="accent" accessibilityRole="header">
                {t('origins.magic.bonuses')}
              </Text>
              <Text variant="caption" color="textFaint">
                {t('origins.magic.bonusesHint')}
              </Text>
              {ABILITIES.map((ability) => {
                const name = t(`ability.${ability}.name`);
                const value = draft.abilityBonuses[ability] ?? 0;
                return (
                  <ScoreStepper
                    key={ability}
                    label={name}
                    value={value}
                    increase={{ label: t('creation.guide.raceBonuses.increase', { name }), enabled: value < MAX_ABILITY_BONUS }}
                    decrease={{ label: t('creation.guide.raceBonuses.decrease', { name }), enabled: value > 0 }}
                    onStep={(delta) =>
                      setDraft((d) => {
                        const { [ability]: now = 0, ...rest } = d.abilityBonuses;
                        return { ...d, abilityBonuses: now + delta > 0 ? { ...rest, [ability]: now + delta } : rest };
                      })
                    }
                  />
                );
              })}
            </View>
          ) : null}
          {(kind === 'subclass' && classId) || isSpeciesKind({ kind }) ? (
            <SubclassMagicFields
              classId={classId}
              edition={kind === 'species_option' ? (parentEdition ?? 'both') : draft.edition}
              spells={draft.spells}
              spellcasting={draft.spellcasting}
              onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
            />
          ) : null}
          {kind !== 'species_option' ? (
            <View style={styles.field}>
              <Text variant="label" color="textMuted">
                {t('origins.customForm.edition')}
              </Text>
              <Segmented<EditionChoice>
                options={editions}
                value={draft.edition}
                onChange={(edition) => setDraft((d) => ({ ...d, edition }))}
                accessibilityLabel={t('origins.customForm.edition')}
              />
              <Text variant="caption" color="textFaint">
                {t('origins.customForm.editionHint')}
              </Text>
            </View>
          ) : null}
          {existing ? (
            <View style={styles.deleteLine}>
              <Button label={t('origins.customForm.delete')} icon="trash" variant="danger" compact onPress={() => setDeleting(true)} />
            </View>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: (keyboardVisible ? 0 : insets.bottom) + spacing.md }]}>
          {saveFailed ? (
            <Text variant="small" color="danger" accessibilityLiveRegion="polite">
              {t('origins.customForm.saveError')}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button label={t('origins.customForm.cancel')} variant="ghost" onPress={() => router.back()} />
            <Button
              label={
                busy
                  ? t('origins.customForm.saving')
                  : pickMode && !existing
                    ? t('origins.customForm.saveAndChoose')
                    : t('origins.customForm.save')
              }
              variant="primary"
              icon="check"
              busy={busy}
              onPress={() => void save()}
              style={styles.flex}
            />
          </View>
        </View>
      </KeyboardAvoidingView>

      {existing ? (
        <DeleteOriginSheet
          visible={deleting}
          origin={existing}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            setDeleting(false);
            // This screen, and the option's detail when it was opened from there.
            leave(depth);
          }}
        />
      ) : null}
    </>
  );
}

function resultFor(origin: CustomOrigin, label: string): PickResult {
  switch (origin.kind) {
    case 'species':
      return { kind: 'species', speciesRef: origin.ref, optionRef: null, label };
    case 'species_option':
      return { kind: 'species_option', ref: origin.ref, label };
    case 'background':
      return { kind: 'background', ref: origin.ref, label };
    case 'subclass':
      return { kind: 'subclass', ref: origin.ref, label };
  }
}

function DeleteOriginSheet({
  visible,
  origin,
  onClose,
  onDeleted,
}: {
  visible: boolean;
  origin: CustomOrigin;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { t } = useT();
  const { locale } = useLocale();
  return (
    <BottomSheet
      visible={visible}
      title={t('origins.customForm.deleteTitle', { name: customOriginName(origin, locale) })}
      closeLabel={t('origins.customForm.cancel')}
      onClose={onClose}
    >
      {visible ? <DeleteBody origin={origin} onClose={onClose} onDeleted={onDeleted} /> : null}
    </BottomSheet>
  );
}

function DeleteBody({ origin, onClose, onDeleted }: { origin: CustomOrigin; onClose: () => void; onDeleted: () => void }) {
  const { t } = useT();
  const { locale } = useLocale();
  const db = useSQLiteContext();
  const [usage, setUsage] = useState<CustomOriginUsage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const deletingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    getCustomOriginUsage(db, origin.id).then(
      (u) => !cancelled && setUsage(u),
      () => !cancelled && setError(true),
    );
    return () => {
      cancelled = true;
    };
  }, [db, origin.id]);

  const confirm = async () => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setBusy(true);
    setError(false);
    try {
      // Characters using it keep its name as plain text (the user sees the count and confirms).
      await deleteOrigin(db, origin.id, locale);
      onDeleted();
    } catch {
      deletingRef.current = false;
      setError(true);
      setBusy(false);
    }
  };

  const message = !usage
    ? null
    : usage.children > 0
      ? usage.children === 1
        ? t('origins.customForm.deleteChildren.one')
        : t('origins.customForm.deleteChildren.many', { count: usage.children })
      : usage.characters === 0
        ? t('origins.customForm.deleteUnused')
        : usage.characters === 1
          ? t('origins.customForm.deleteUsed.one')
          : t('origins.customForm.deleteUsed.many', { count: usage.characters });

  return (
    <View style={styles.sheetBody}>
      {usage ? (
        <Text variant="body" color="textMuted">
          {message}
        </Text>
      ) : error ? null : (
        <ActivityIndicator color={colors.accent} />
      )}
      {error ? (
        <Text variant="small" color="danger" accessibilityLiveRegion="polite">
          {t('origins.customForm.deleteError')}
        </Text>
      ) : null}
      <View style={styles.sheetActions}>
        <Button label={t('origins.customForm.cancel')} variant="ghost" onPress={onClose} />
        {usage && usage.children === 0 ? (
          <Button
            label={usage.characters > 0 ? t('origins.customForm.deleteKeepName') : t('origins.customForm.deleteConfirm')}
            variant="danger"
            icon="trash"
            busy={busy}
            onPress={() => void confirm()}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: screenGutter },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.md },
  flex: { flex: 1 },
  field: { gap: spacing.xs },
  deleteLine: { flexDirection: 'row', marginTop: spacing.lg },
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
