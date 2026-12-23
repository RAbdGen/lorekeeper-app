import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';

import { BottomSheet, Button, Icon, PressableScale, Text, TextField } from '@/components/ui';
import { defaultCopyName, type Character, type Locale } from '@/db';
import { parseInteger } from '@/features/characters';
import { useClassName } from '@/hooks/useClassName';
import { useT } from '@/i18n';
import { MAX_CHARACTER_LEVEL, type ClassId } from '@/rules';
import { colors, radii, spacing } from '@/theme';

interface DuplicateSheetProps {
  visible: boolean;
  character: Character;
  locale: Locale;
  onClose: () => void;
  /** Resolves when the copy exists; rejects to show the error. */
  onConfirm: (options: { name: string; levelChanges?: Partial<Record<ClassId, number>> }) => Promise<void>;
}

/** Name of the copy and, optionally, a new level for each class. */
export function DuplicateSheet(props: DuplicateSheetProps) {
  const { t } = useT();
  return (
    <BottomSheet visible={props.visible} title={t('duplicate.title')} closeLabel={t('duplicate.cancel')} onClose={props.onClose}>
      {/* Mounted only while open, so each opening starts from the character's current values. */}
      {props.visible ? <DuplicateBody {...props} /> : null}
    </BottomSheet>
  );
}

function DuplicateBody({ character, locale, onClose, onConfirm }: DuplicateSheetProps) {
  const { t } = useT();
  const classLabel = useClassName();
  const [name, setName] = useState(() => defaultCopyName(character.name, locale));
  const [changeLevel, setChangeLevel] = useState(false);
  const [levels, setLevels] = useState<Record<string, string>>(() =>
    Object.fromEntries(character.classes.map((c) => [c.classId, String(c.level)])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const parsed = character.classes.map((c) => ({ classId: c.classId, level: parseInteger(levels[c.classId] ?? '') }));
  const total = parsed.reduce((sum, c) => sum + (Number.isNaN(c.level) ? 0 : c.level), 0);
  const levelsValid = parsed.every((c) => c.level >= 1 && c.level <= MAX_CHARACTER_LEVEL) && total <= MAX_CHARACTER_LEVEL;
  const canConfirm = !busy && (!changeLevel || levelsValid);

  const step = (classId: ClassId, delta: number) =>
    setLevels((current) => {
      const value = parseInteger(current[classId] ?? '');
      const next = Math.min(MAX_CHARACTER_LEVEL, Math.max(1, (Number.isNaN(value) ? 1 : value) + delta));
      return { ...current, [classId]: String(next) };
    });

  // Set synchronously: `busy` only changes on the next render, after a quick second tap.
  const inFlight = useRef(false);
  const confirm = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(false);
    try {
      await onConfirm({
        name,
        levelChanges: changeLevel ? Object.fromEntries(parsed.map((c) => [c.classId, c.level])) : undefined,
      });
    } catch {
      setError(true);
      setBusy(false);
      inFlight.current = false;
    }
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} bounces={false}>
      <TextField label={t('duplicate.name')} value={name} onChangeText={setName} autoCapitalize="words" />

      {character.classes.length > 0 ? (
        <View style={styles.switchRow}>
          <Text variant="body" style={styles.flex}>
            {t('duplicate.changeLevel')}
          </Text>
          <Switch
            value={changeLevel}
            onValueChange={setChangeLevel}
            accessibilityLabel={t('duplicate.changeLevel')}
            trackColor={{ true: colors.accent, false: colors.borderStrong }}
            thumbColor={colors.switchThumb}
          />
        </View>
      ) : null}

      {changeLevel
        ? character.classes.map((c) => (
            <View key={c.classId} style={styles.levelRow}>
              <Text variant="body" style={styles.flex}>
                {character.classes.length === 1 ? t('duplicate.newLevel') : classLabel(c.classId)}
              </Text>
              <Stepper
                value={levels[c.classId] ?? ''}
                onChange={(value) => setLevels((current) => ({ ...current, [c.classId]: value }))}
                onStep={(delta) => step(c.classId, delta)}
                label={classLabel(c.classId)}
              />
            </View>
          ))
        : null}
      {changeLevel && !levelsValid ? (
        <Text variant="caption" color="danger">
          {t('characterForm.error.totalLevel', { max: MAX_CHARACTER_LEVEL })}
        </Text>
      ) : null}

      <Text variant="small" color="textMuted">
        {t('duplicate.resetNote')}
      </Text>
      {error ? (
        <Text variant="small" color="danger" accessibilityLiveRegion="polite">
          {t('duplicate.error')}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button label={t('duplicate.cancel')} variant="ghost" onPress={onClose} />
        <Button
          label={t('duplicate.confirm')}
          variant="primary"
          icon="copy"
          busy={busy}
          disabled={!canConfirm}
          onPress={() => void confirm()}
        />
      </View>
    </ScrollView>
  );
}

/** Level stepper: − [value] +, the value is also typeable. */
export function Stepper({
  value,
  onChange,
  onStep,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  onStep: (delta: number) => void;
  label: string;
}) {
  const { t } = useT();
  return (
    <View style={styles.stepper}>
      <PressableScale
        onPress={() => onStep(-1)}
        accessibilityRole="button"
        accessibilityLabel={`${t('characterForm.decreaseLevel')}, ${label}`}
        style={styles.stepButton}
      >
        <Icon name="minus" color={colors.accent} size={18} />
      </PressableScale>
      <TextField
        label={t('characterForm.level')}
        value={value}
        onChangeText={onChange}
        keyboardType="number-pad"
        numeric
        maxLength={2}
        style={styles.stepField}
      />
      <PressableScale
        onPress={() => onStep(1)}
        accessibilityRole="button"
        accessibilityLabel={`${t('characterForm.increaseLevel')}, ${label}`}
        style={styles.stepButton}
      >
        <Icon name="plus" color={colors.accent} size={18} />
      </PressableScale>
    </View>
  );
}

interface DeleteSheetProps {
  visible: boolean;
  name: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

/** In-app confirmation of a deletion. */
export function DeleteSheet({ visible, name, onClose, onConfirm }: DeleteSheetProps) {
  const { t } = useT();
  return (
    <BottomSheet visible={visible} title={t('deleteSheet.title', { name })} closeLabel={t('deleteSheet.cancel')} onClose={onClose}>
      {visible ? (
        <ConfirmBody body={t('deleteSheet.body')} error={t('deleteSheet.error')} cancel={t('deleteSheet.cancel')} confirm={t('deleteSheet.confirm')} danger onClose={onClose} onConfirm={onConfirm} />
      ) : null}
    </BottomSheet>
  );
}

/** In-app confirmation of a new session: everything a rest gives back, and more, comes back at once. */
export function NewSessionSheet({ visible, onClose, onConfirm }: Omit<DeleteSheetProps, 'name'>) {
  const { t } = useT();
  return (
    <BottomSheet visible={visible} title={t('play.newSession.title')} closeLabel={t('origins.customForm.cancel')} onClose={onClose}>
      {visible ? (
        <ConfirmBody body={t('play.newSession.body')} error={t('play.error')} cancel={t('origins.customForm.cancel')} confirm={t('play.newSession.confirm')} onClose={onClose} onConfirm={onConfirm} />
      ) : null}
    </BottomSheet>
  );
}

interface ConfirmBodyProps extends Pick<DeleteSheetProps, 'onClose' | 'onConfirm'> {
  body: string;
  error: string;
  cancel: string;
  confirm: string;
  danger?: boolean;
}

function ConfirmBody({ body, error: errorText, cancel, confirm: confirmLabel, danger = false, onClose, onConfirm }: ConfirmBodyProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const inFlight = useRef(false);
  const confirm = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await onConfirm();
    } catch {
      setError(true);
      setBusy(false);
      inFlight.current = false;
    }
  };

  return (
    <View style={styles.body}>
      <Text variant="body" color="textMuted">
        {body}
      </Text>
      {error ? (
        <Text variant="small" color="danger" accessibilityLiveRegion="polite">
          {errorText}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button label={cancel} variant="ghost" onPress={onClose} />
        <Button label={confirmLabel} variant={danger ? 'danger' : 'primary'} icon={danger ? 'trash' : 'sparkle'} busy={busy} onPress={() => void confirm()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: spacing.md },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, flexWrap: 'wrap' },
  stepper: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  stepButton: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepField: { width: 64 },
});
