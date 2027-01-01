import { Stack, useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import { CustomFeatureFields, OriginMissing, intParam } from '@/components/origins';
import { Chip } from '@/components/spells';
import { BottomSheet, Button, Icon, PressableScale, Segmented, Text, TextField } from '@/components/ui';
import {
  CASTER_PROGRESSIONS,
  MAX_CLASS_SAVES,
  MAX_DEFENSE_BASE,
  createCustomClass,
  customOriginName,
  deleteCustomClass,
  getCustomClassUsage,
  updateCustomClass,
  type CustomClass,
  type CustomClassInput,
  type CustomClassUsage,
  type CustomFeature,
  type Locale,
} from '@/db';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomClasses } from '@/hooks/useClassName';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useScreenExit } from '@/hooks/useScreenExit';
import { sortByLabel, useLocale, useT } from '@/i18n';
import { ABILITIES, HIT_DICE, MAX_CHARACTER_LEVEL, MAX_SPELL_LEVEL, SKILL_IDS, customClassId, defaultSlotTable, type CasterProgression, type SlotTable, type UnarmoredDefense } from '@/rules';
import type { CustomResource } from '@/rules/classResources';
import { colors, hitTarget, screenGutter, spacing } from '@/theme';

const EMPTY: CustomClassInput = {
  name: { fr: '', en: '' },
  description: { fr: '', en: '' },
  hitDie: 8,
  primaryAbilities: [],
  savingThrows: [],
  skills: { count: 2, from: [] },
  weapons: '',
  armor: '',
  tools: '',
  spellcasting: { progression: 'none', ability: null },
  subclassLevel: 3,
  features: [],
  unarmoredDefense: null,
  resource: null,
};

const NEW_DEFENSE: UnarmoredDefense = { base: 10, abilities: ['dexterity'] };
const NEW_RESOURCE: CustomResource = { name: { fr: '', en: '' }, amount: 1, perLevel: true, level: 1, recovery: 'long_rest' };

/** Create one of the user's own classes, edit it (`id`) or delete it. */
export default function CustomClassScreen() {
  const params = useLocalSearchParams<{ id?: string; depth?: string }>();
  const id = intParam(params.id, 0);
  const known = useCustomClasses().get(customClassId(id));
  // Kept as it was when the form opened: deleting the class must not close the form under its own sheet.
  const [existing] = useState(known ?? null);
  if (id > 0 && !existing) return <OriginMissing loading={false} />;
  return <ClassForm existing={existing} depth={intParam(params.depth, 1)} />;
}

const toggled = <T,>(list: readonly T[], value: T): T[] => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

/** The table after a change of progression: the usual one of the new progression when it was not edited, none without slots. */
function slotsFor(next: CasterProgression, from: CasterProgression, slots: SlotTable): SlotTable | null {
  if (next !== 'half' && next !== 'full') return null;
  const untouched = (from === 'half' || from === 'full') && slots.join() === defaultSlotTable(from).join();
  return untouched ? defaultSlotTable(next) : slots;
}

type FormErrors = { name: boolean; features: boolean; ability: boolean; resource: boolean };

function ClassForm({ existing, depth }: { existing: CustomClass | null; depth: number }) {
  const { t } = useT();
  const { locale } = useLocale();
  const db = useSQLiteContext();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();
  const footerInset = useBottomInset(spacing.md, keyboardVisible);
  const { leave } = useScreenExit();
  const [initial] = useState<CustomClassInput>(existing ?? EMPTY);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<FormErrors>({ name: false, features: false, ability: false, resource: false });
  const [busy, setBusy] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Set synchronously: `busy` only changes on the next render, after a quick second tap.
  const saving = useRef(false);

  // Leaving with unsaved changes asks first, as the spell form does; saving lifts the guard before it navigates.
  const [discard, setDiscard] = useState<{ repeat: () => void } | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const startJson = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = useMemo(() => JSON.stringify(draft) !== startJson, [draft, startJson]);
  const disablePrevention = usePreventRemove(dirty && !busy && !discarding, ({ repeat }) => setDiscard({ repeat }));

  const locales: Locale[] = locale === 'fr' ? ['fr', 'en'] : ['en', 'fr'];
  const set = (change: Partial<CustomClassInput>) => setDraft((d) => ({ ...d, ...change }));
  const { progression, ability, slots = null } = draft.spellcasting;
  const { unarmoredDefense: defense, resource } = draft;
  const setResource = (change: Partial<CustomResource>) => resource && set({ resource: { ...resource, ...change } });

  const save = async () => {
    // A feature left completely empty is dropped, a started one needs a name.
    const texts = (f: CustomFeature) => [f.name.fr, f.name.en, f.description.fr, f.description.en].map((s) => s.trim());
    const features = draft.features.filter((f) => f.maxUses || f.bonus || texts(f).some((s) => s !== ''));
    const found: FormErrors = {
      name: draft.name.fr.trim() === '' && draft.name.en.trim() === '',
      features: features.some((f) => f.name.fr.trim() === '' && f.name.en.trim() === ''),
      ability: progression !== 'none' && ability === null,
      resource: !!resource && resource.name.fr.trim() === '' && resource.name.en.trim() === '',
    };
    setErrors(found);
    if (Object.values(found).some(Boolean) || saving.current) return;
    saving.current = true;
    setBusy(true);
    setSaveFailed(false);
    // Without a resource, nothing to pay with.
    const input = { ...draft, features: resource ? features : features.map((f) => ({ ...f, cost: undefined })) };
    try {
      if (existing) await updateCustomClass(db, existing.id, input);
      else await createCustomClass(db, input);
      disablePrevention();
      leave();
    } catch (e) {
      console.warn('[classes] not saved', e instanceof Error ? e.message : e);
      saving.current = false;
      setSaveFailed(true);
      setBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: t(existing ? 'customClass.editTitle' : 'customClass.newTitle') }} />
      {/* Android is edge-to-edge: lift the form above the keyboard (offset: the native header). */}
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {locales.map((l) => (
            <TextField
              key={`name-${l}`}
              label={l === 'fr' ? t('origins.customForm.nameFr') : t('origins.customForm.nameEn')}
              value={draft.name[l]}
              onChangeText={(value) => {
                setErrors((e) => ({ ...e, name: false }));
                set({ name: { ...draft.name, [l]: value } });
              }}
              autoCapitalize="words"
              maxLength={80}
              error={errors.name && l === locale ? t('origins.customForm.nameRequired') : null}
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
              onChangeText={(value) => set({ description: { ...draft.description, [l]: value } })}
              multiline
            />
          ))}

          <Field label={t('wiki.class.hitDie')}>
            <Segmented
              options={HIT_DICE.map((die) => ({ value: String(die), label: `d${die}` }))}
              value={String(draft.hitDie)}
              onChange={(value) => set({ hitDie: HIT_DICE.find((die) => String(die) === value)! })}
              accessibilityLabel={t('wiki.class.hitDie')}
            />
          </Field>
          <Field label={t('wiki.class.primaryAbility')}>
            <View style={styles.chips}>
              {ABILITIES.map((a) => (
                <Chip
                  key={a}
                  label={t(`ability.${a}.name`)}
                  selected={draft.primaryAbilities.includes(a)}
                  onPress={() => set({ primaryAbilities: toggled(draft.primaryAbilities, a) })}
                />
              ))}
            </View>
          </Field>
          <Field label={t('wiki.class.savingThrows')} hint={t('customClass.savesHint')}>
            <View style={styles.chips}>
              {ABILITIES.map((a) => (
                <Chip
                  key={a}
                  label={t(`ability.${a}.name`)}
                  selected={draft.savingThrows.includes(a)}
                  // The oldest one gives way to a third.
                  onPress={() => set({ savingThrows: toggled(draft.savingThrows, a).slice(-MAX_CLASS_SAVES) })}
                />
              ))}
            </View>
          </Field>

          <NumberRow
            label={t('customClass.skillCount')}
            value={draft.skills.count}
            min={0}
            max={draft.skills.from.length || SKILL_IDS.length}
            onChange={(count) => set({ skills: { ...draft.skills, count } })}
          />
          <Field label={t('wiki.class.skills')} hint={t('customClass.skillsHint')}>
            <View style={styles.chips}>
              {sortByLabel(SKILL_IDS, (s) => t(`skill.${s}`), locale).map((skill) => (
                <Chip
                  key={skill}
                  label={t(`skill.${skill}`)}
                  selected={draft.skills.from.includes(skill)}
                  onPress={() => set({ skills: { ...draft.skills, from: toggled(draft.skills.from, skill) } })}
                />
              ))}
            </View>
          </Field>
          <TextField label={t('wiki.class.weapons')} value={draft.weapons} onChangeText={(weapons) => set({ weapons })} maxLength={300} />
          <TextField label={t('wiki.class.armor')} value={draft.armor} onChangeText={(armor) => set({ armor })} maxLength={300} />
          <TextField label={t('wiki.class.tools')} value={draft.tools} onChangeText={(tools) => set({ tools })} maxLength={300} />
          <Text variant="caption" color="textFaint">
            {t('customClass.freeTextHint')}
          </Text>

          <Field label={t('customClass.unarmored')} hint={t('customClass.unarmoredHint')}>
            <Segmented
              options={[
                { value: 'usual', label: t('customClass.unarmoredUsual') },
                { value: 'own', label: t('customClass.unarmoredOwn') },
              ]}
              value={defense ? 'own' : 'usual'}
              onChange={(value) => set({ unarmoredDefense: value === 'usual' ? null : (defense ?? NEW_DEFENSE) })}
              accessibilityLabel={t('customClass.unarmored')}
            />
          </Field>
          {defense ? (
            <>
              <NumberRow
                label={t('customClass.unarmoredBase')}
                value={defense.base}
                min={0}
                max={MAX_DEFENSE_BASE}
                onChange={(base) => set({ unarmoredDefense: { ...defense, base } })}
              />
              <Field label={t('customClass.unarmoredAbilities')}>
                <View style={styles.chips}>
                  {ABILITIES.map((a) => (
                    <Chip
                      key={a}
                      label={t(`ability.${a}.name`)}
                      selected={defense.abilities.includes(a)}
                      onPress={() => set({ unarmoredDefense: { ...defense, abilities: toggled(defense.abilities, a) } })}
                    />
                  ))}
                </View>
              </Field>
            </>
          ) : null}

          <Field label={t('customClass.resource')} hint={t('customClass.resourceHint')}>
            <Segmented
              options={[
                { value: 'none', label: t('customClass.resourceNone') },
                { value: 'own', label: t('customClass.resourceOwn') },
              ]}
              value={resource ? 'own' : 'none'}
              onChange={(value) => set({ resource: value === 'none' ? null : (resource ?? NEW_RESOURCE) })}
              accessibilityLabel={t('customClass.resource')}
            />
          </Field>
          {resource ? (
            <>
              {locales.map((l) => (
                <TextField
                  key={`resource-${l}`}
                  label={t(l === 'fr' ? 'customClass.resourceNameFr' : 'customClass.resourceNameEn')}
                  value={resource.name[l]}
                  onChangeText={(value) => {
                    setErrors((e) => ({ ...e, resource: false }));
                    setResource({ name: { ...resource.name, [l]: value } });
                  }}
                  autoCapitalize="sentences"
                  maxLength={40}
                  error={errors.resource && l === locale ? t('origins.customForm.nameRequired') : null}
                />
              ))}
              <Field label={t('customClass.resourceMax')}>
                <Segmented
                  options={[
                    { value: 'level', label: t('customClass.resourcePerLevel') },
                    { value: 'fixed', label: t('customClass.resourceFixed') },
                  ]}
                  value={resource.perLevel ? 'level' : 'fixed'}
                  onChange={(value) => setResource({ perLevel: value === 'level' })}
                  accessibilityLabel={t('customClass.resourceMax')}
                />
              </Field>
              <NumberRow
                label={t(resource.perLevel ? 'customClass.resourceAmountPerLevel' : 'customClass.resourceAmount')}
                value={resource.amount}
                min={1}
                max={99}
                onChange={(amount) => setResource({ amount })}
              />
              <NumberRow
                label={t('customClass.resourceLevel')}
                value={resource.level}
                min={1}
                max={MAX_CHARACTER_LEVEL}
                onChange={(level) => setResource({ level })}
              />
              <Field label={t('characterForm.recovery')}>
                <Segmented<CustomResource['recovery']>
                  options={(['short_rest', 'long_rest'] as const).map((value) => ({ value, label: t(`recovery.${value}`) }))}
                  value={resource.recovery}
                  onChange={(recovery) => setResource({ recovery })}
                  accessibilityLabel={t('characterForm.recovery')}
                />
              </Field>
            </>
          ) : null}

          <Field label={t('wiki.class.spellcasting')} hint={t(`customClass.progressionHint.${progression}`)}>
            <Segmented<CasterProgression>
              options={CASTER_PROGRESSIONS.map((value) => ({ value, label: t(`customClass.progression.${value}`) }))}
              value={progression}
              onChange={(next) => set({ spellcasting: { progression: next, ability: next === 'none' ? null : ability, slots: slots && slotsFor(next, progression, slots) } })}
              accessibilityLabel={t('wiki.class.spellcasting')}
            />
          </Field>
          {progression !== 'none' ? (
            <Field
              label={t('customClass.spellAbility')}
              error={errors.ability && ability === null ? t('customClass.spellAbilityRequired') : null}
            >
              <View style={styles.chips}>
                {ABILITIES.map((a) => (
                  <Chip
                    key={a}
                    label={t(`ability.${a}.name`)}
                    selected={ability === a}
                    onPress={() => set({ spellcasting: { progression, ability: a, slots } })}
                  />
                ))}
              </View>
            </Field>
          ) : null}

          {progression === 'half' || progression === 'full' ? (
            <Field label={t('customClass.slots')} hint={t(slots ? 'customClass.slotsOwnHint' : 'customClass.slotsHint')}>
              <Segmented
                options={[
                  { value: 'usual', label: t('customClass.slotsUsual') },
                  { value: 'own', label: t('customClass.slotsOwn') },
                ]}
                value={slots ? 'own' : 'usual'}
                onChange={(value) => set({ spellcasting: { progression, ability, slots: value === 'usual' ? null : (slots ?? defaultSlotTable(progression)) } })}
                accessibilityLabel={t('customClass.slots')}
              />
            </Field>
          ) : null}
          {slots && (progression === 'half' || progression === 'full') ? (
            <View style={styles.slots}>
              {slots.map((row, i) => (
                <TextField
                  key={i}
                  label={t('origins.detail.levelHeader', { level: i + 1 })}
                  value={row}
                  onChangeText={(text) => {
                    const digits = text.replace(/[^0-9]/g, '').slice(0, MAX_SPELL_LEVEL);
                    set({ spellcasting: { progression, ability, slots: slots.map((r, j) => (j === i ? digits : r)) } });
                  }}
                  keyboardType="number-pad"
                  placeholder="0"
                  numeric
                  maxLength={MAX_SPELL_LEVEL}
                  style={styles.slotRow}
                />
              ))}
            </View>
          ) : null}

          <NumberRow
            label={t('customClass.subclassLevel')}
            value={draft.subclassLevel}
            min={1}
            max={MAX_CHARACTER_LEVEL}
            onChange={(subclassLevel) => set({ subclassLevel })}
          />
          <CustomFeatureFields
            features={[...draft.features]}
            showErrors={errors.features}
            ownResource={resource ? resource.name[locale].trim() || resource.name.fr.trim() || resource.name.en.trim() || t('customClass.resource') : null}
            onChange={(change) => setDraft((d) => ({ ...d, features: change([...d.features]) }))}
          />
          {existing ? (
            <View style={styles.deleteLine}>
              <Button label={t('customClass.delete')} icon="trash" variant="danger" compact onPress={() => setDeleting(true)} />
            </View>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerInset }]}>
          {Object.values(errors).some(Boolean) ? (
            <Text variant="small" color="danger" accessibilityLiveRegion="polite">
              {t('spellForm.errorSummary')}
            </Text>
          ) : null}
          {saveFailed ? (
            <Text variant="small" color="danger" accessibilityLiveRegion="polite">
              {t('customClass.saveError')}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button label={t('origins.customForm.cancel')} variant="ghost" onPress={() => router.back()} />
            <Button
              label={t(busy ? 'origins.customForm.saving' : 'origins.customForm.save')}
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
        <BottomSheet
          visible={deleting}
          title={t('origins.customForm.deleteTitle', { name: customOriginName(existing, locale) })}
          closeLabel={t('origins.customForm.cancel')}
          onClose={() => setDeleting(false)}
        >
          {deleting ? (
            <DeleteBody
              cls={existing}
              onClose={() => setDeleting(false)}
              onDeleted={() => {
                setDeleting(false);
                disablePrevention();
                // This form, and the page of the class when it was opened from there.
                leave(depth);
              }}
            />
          ) : null}
        </BottomSheet>
      ) : null}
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

/** What uses the class, by name, when something does: it cannot be deleted then. */
function DeleteBody({ cls, onClose, onDeleted }: { cls: CustomClass; onClose: () => void; onDeleted: () => void }) {
  const { t } = useT();
  const { locale } = useLocale();
  const db = useSQLiteContext();
  const [usage, setUsage] = useState<CustomClassUsage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const running = useRef(false);

  useEffect(() => {
    let cancelled = false;
    getCustomClassUsage(db, cls.id, locale).then(
      (found) => !cancelled && setUsage(found),
      () => !cancelled && setError(true),
    );
    return () => {
      cancelled = true;
    };
  }, [db, cls.id, locale]);

  const confirm = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(false);
    try {
      await deleteCustomClass(db, cls.id);
      onDeleted();
    } catch {
      running.current = false;
      setError(true);
      setBusy(false);
    }
  };

  const lines = usage
    ? [
        usage.characters.length > 0 ? t('customClass.usedByCharacters', { list: usage.characters.join(', ') }) : null,
        usage.spells.length > 0 ? t('customClass.usedBySpells', { list: usage.spells.join(', ') }) : null,
        usage.subclasses.length > 0 ? t('customClass.usedBySubclasses', { list: usage.subclasses.join(', ') }) : null,
      ].filter((line) => line !== null)
    : [];
  return (
    <View style={styles.sheetBody}>
      {usage ? (
        <Text variant="body" color="textMuted">
          {t(lines.length > 0 ? 'customClass.inUse' : 'customClass.deleteUnused')}
        </Text>
      ) : error ? null : (
        <ActivityIndicator color={colors.accent} />
      )}
      {lines.map((line) => (
        <Text key={line} variant="body">
          {line}
        </Text>
      ))}
      {lines.length > 0 ? (
        <Text variant="small" color="textMuted">
          {t('customClass.inUseHint')}
        </Text>
      ) : null}
      {error ? (
        <Text variant="small" color="danger" accessibilityLiveRegion="polite">
          {t('customClass.deleteError')}
        </Text>
      ) : null}
      <View style={styles.sheetActions}>
        <Button label={t('origins.customForm.cancel')} variant="ghost" onPress={onClose} />
        {usage && lines.length === 0 ? (
          <Button label={t('origins.customForm.deleteConfirm')} variant="danger" icon="trash" busy={busy} onPress={() => void confirm()} />
        ) : null}
      </View>
    </View>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      {children}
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

interface NumberRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

/** A number between two buttons. Above `max` (the list of skills got shorter), it is shown at `max`, as it is saved. */
function NumberRow({ label, value, min, max, onChange }: NumberRowProps) {
  const shown = Math.min(value, max);
  const step = (icon: 'minus' | 'plus', to: number) => {
    const disabled = to < min || to > max;
    return (
      <PressableScale
        onPress={() => onChange(to)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${to}`}
        accessibilityState={{ disabled }}
        style={[styles.step, disabled && styles.off]}
      >
        <Icon name={icon} color={colors.accent} size={20} />
      </PressableScale>
    );
  };
  return (
    <View style={styles.numberRow}>
      <Text variant="label" color="textMuted" style={styles.flex}>
        {label}
      </Text>
      {step('minus', shown - 1)}
      <Text variant="bodyStrong" accessibilityLiveRegion="polite" style={styles.number}>
        {shown}
      </Text>
      {step('plus', shown + 1)}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  flex: { flex: 1 },
  field: { gap: spacing.sm },
  // The row gap leaves room for the hit slop of the chips.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.md },
  slots: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md },
  slotRow: { width: '48%' },
  numberRow: { flexDirection: 'row', alignItems: 'center' },
  number: { minWidth: spacing.xl, textAlign: 'center' },
  step: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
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
