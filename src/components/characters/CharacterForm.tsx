import { usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePickRequests } from '@/components/origins';
import { BottomSheet, Button, Text } from '@/components/ui';
import { listCustomOrigins } from '@/db';
import {
  dropMissingCustomRefs,
  validateDraft,
  type CharacterDraft,
  type DraftResult,
  type FormError,
  type FormErrors,
  type SpeedUnit,
} from '@/features/characters';
import { keptLabel, makeLookup, withDeletedOrigins, type OriginLookup } from '@/features/origins';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';
import { spacing } from '@/theme';

import { AbilitiesSection } from './form/AbilitiesSection';
import { AttacksSection } from './form/AttacksSection';
import { ClassesSection } from './form/ClassesSection';
import { CombatSection } from './form/CombatSection';
import { FeaturesSection } from './form/FeaturesSection';
import { IdentitySection } from './form/IdentitySection';
import { InventorySection } from './form/InventorySection';
import { ProficienciesSection } from './form/ProficienciesSection';
import { SavesSection } from './form/SavesSection';
import { SkillsSection } from './form/SkillsSection';
import { SpellcastingSection } from './form/SpellcastingSection';
import { SpellsSection } from './form/SpellsSection';
import { StorySection } from './form/StorySection';
import { FormSection } from './form/parts';
import { styles } from './form/styles';
import { OPEN_BY_DEFAULT, derive, sectionOf, type SectionId, type Update } from './form/types';

interface CharacterFormProps {
  /** Null for a character not saved yet. */
  characterId?: number | null;
  initial: CharacterDraft;
  unit: SpeedUnit;
  submitLabel: string;
  onSubmit: (patch: Extract<DraftResult, { ok: true }>['patch']) => Promise<void>;
  onCancel: () => void;
}

/**
 * Create and edit form, in collapsible sections. Validation runs on save; a
 * failed save opens every section with an error and lists them above the
 * save button.
 */
export function CharacterForm({ characterId = null, initial, unit, submitLabel, onSubmit, onCancel }: CharacterFormProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();
  const db = useSQLiteContext();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [open, setOpen] = useState<Set<SectionId>>(() => new Set(OPEN_BY_DEFAULT));
  const [busy, setBusy] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  // Leaving (Android back, Cancel) with unsaved changes asks first; saving lifts the guard before it navigates.
  const [discard, setDiscard] = useState<{ repeat: () => void } | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const startJson = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = useMemo(() => JSON.stringify(draft) !== startJson, [draft, startJson]);
  const disablePrevention = usePreventRemove(dirty && !busy && !discarding, ({ repeat }) => setDiscard({ repeat }));

  const update = useCallback<Update>((change) => setDraft((d) => change(d)), []);
  const toggle = useCallback(
    (id: SectionId) =>
      setOpen((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    [],
  );

  const errorText = useCallback(
    (path: string): string | null => {
      const error: FormError | undefined = errors[path];
      if (!error) return null;
      return t(`characterForm.error.${error.code}`, { min: error.min, max: error.max });
    },
    [errors, t],
  );

  const derived = useMemo(() => derive(draft), [draft]);

  // Catalog labels of the chosen origins, and the requests that bring a picker's choice back.
  const { lookup, newest, status: lookupStatus } = useOriginLookup();
  const request = usePickRequests();

  // The draft without the options deleted from the pickers since they were chosen, as the deletion left the sheets.
  const forgetDeleted = (current: CharacterDraft, known: OriginLookup, upTo?: number) => {
    const names = withDeletedOrigins(known);
    return dropMissingCustomRefs(current, new Set(known.customs.keys()), {
      newest: upTo,
      label: (use) => keptLabel(names, use, locale),
    });
  };
  // Not only hidden: the draft itself loses the ref (state adjusted during render, converges at once).
  const shown = lookupStatus === 'ready' ? forgetDeleted(draft, lookup, newest) : draft;
  if (shown !== draft) setDraft(shown);

  // Read again before saving: a dangling ref would be refused.
  const freshRefs = async (current: CharacterDraft): Promise<CharacterDraft> => {
    try {
      return forgetDeleted(current, makeLookup(lookup.catalog, await listCustomOrigins(db)));
    } catch {
      return current;
    }
  };

  // Set synchronously: `busy` only changes on the next render, after a quick second tap.
  const submitting = useRef(false);
  const submit = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setSaveFailed(false);
    const result = validateDraft(await freshRefs(draft), unit);
    if (!result.ok) {
      setErrors(result.errors);
      setOpen((current) => new Set([...current, ...Object.keys(result.errors).map(sectionOf)]));
      submitting.current = false;
      return;
    }
    setErrors({});
    setBusy(true);
    disablePrevention();
    try {
      await onSubmit(result.patch);
    } catch {
      submitting.current = false;
      setSaveFailed(true);
      setBusy(false);
    }
  };

  const errorCount = Object.keys(errors).length;
  const sectionProps = { draft: shown, update, errorText, derived, lookup, request };

  // Android is edge-to-edge: the window does not resize for the keyboard, so the form is
  // lifted by a KeyboardAvoidingView (offset: the native header above it).
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <FormSection id="identity" title={t('characterForm.sectionIdentity')} open={open} onToggle={toggle}>
          <IdentitySection {...sectionProps} />
        </FormSection>
        <FormSection id="classes" title={t('characterForm.sectionClasses')} open={open} onToggle={toggle}>
          <ClassesSection {...sectionProps} />
        </FormSection>
        <FormSection id="abilities" title={t('characterForm.sectionAbilities')} open={open} onToggle={toggle}>
          <AbilitiesSection {...sectionProps} />
        </FormSection>
        <FormSection id="combat" title={t('characterForm.sectionCombat')} open={open} onToggle={toggle}>
          <CombatSection {...sectionProps} unit={unit} />
        </FormSection>
        <FormSection id="saves" title={t('characterForm.sectionSaves')} open={open} onToggle={toggle}>
          <SavesSection {...sectionProps} />
        </FormSection>
        <FormSection id="skills" title={t('characterForm.sectionSkills')} open={open} onToggle={toggle}>
          <SkillsSection {...sectionProps} />
        </FormSection>
        <FormSection id="spellcasting" title={t('characterForm.sectionSpellcasting')} open={open} onToggle={toggle}>
          <SpellcastingSection {...sectionProps} />
        </FormSection>
        <FormSection id="spells" title={t('characterForm.sectionSpells')} open={open} onToggle={toggle}>
          <SpellsSection characterId={characterId} />
        </FormSection>
        <FormSection id="features" title={t('characterForm.sectionFeatures')} open={open} onToggle={toggle}>
          <FeaturesSection {...sectionProps} />
        </FormSection>
        <FormSection id="attacks" title={t('characterForm.sectionAttacks')} open={open} onToggle={toggle}>
          <AttacksSection {...sectionProps} />
        </FormSection>
        <FormSection id="proficiencies" title={t('characterForm.sectionProficiencies')} open={open} onToggle={toggle}>
          <ProficienciesSection {...sectionProps} />
        </FormSection>
        <FormSection id="inventory" title={t('characterForm.sectionInventory')} open={open} onToggle={toggle}>
          <InventorySection {...sectionProps} />
        </FormSection>
        <FormSection id="story" title={t('characterForm.sectionStory')} open={open} onToggle={toggle}>
          <StorySection {...sectionProps} />
        </FormSection>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: (keyboardVisible ? 0 : insets.bottom) + spacing.md }]}>
        {errorCount > 0 ? (
          <Text variant="small" color="danger" accessibilityLiveRegion="polite">
            {t('characterForm.errorSummary')}
          </Text>
        ) : null}
        {saveFailed ? (
          <Text variant="small" color="danger" accessibilityLiveRegion="polite">
            {t('characterForm.saveError')}
          </Text>
        ) : null}
        <View style={styles.footerActions}>
          <Button label={t('characterForm.cancel')} variant="ghost" onPress={onCancel} />
          <Button
            label={busy ? t('characterForm.saving') : submitLabel}
            variant="primary"
            icon="check"
            busy={busy}
            onPress={() => void submit()}
            style={styles.flex}
          />
        </View>
      </View>
      <BottomSheet
        visible={discard !== null}
        title={t('characterForm.discard.title')}
        closeLabel={t('characterForm.discard.stay')}
        onClose={() => setDiscard(null)}
      >
        <View style={styles.discardBody}>
          <Text variant="body" color="textMuted">
            {t('characterForm.discard.body')}
          </Text>
          <View style={styles.discardActions}>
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
    </KeyboardAvoidingView>
  );
}
