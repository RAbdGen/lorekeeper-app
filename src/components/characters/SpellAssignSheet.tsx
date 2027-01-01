import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/spells';
import { BottomSheet, Button, Text } from '@/components/ui';
import { CHARACTER_SPELL_STATUSES, type CharacterSpell, type CharacterSpellStatus, type Locale } from '@/db';
import { defaultSourceClass, defaultStatus, type SheetClass } from '@/features/characters';
import type { SpellEntry } from '@/features/spells';
import { useClassName } from '@/hooks/useClassName';
import { useT } from '@/i18n';
import type { ClassId } from '@/rules';
import { schoolColors, spacing } from '@/theme';

interface SpellAssignSheetProps {
  entry: SpellEntry | null;
  locale: Locale;
  characterClasses: readonly SheetClass[];
  /** The character's entries for this spell (one per source class). */
  existing: readonly CharacterSpell[];
  onClose: () => void;
  onSave: (choice: { sourceClass: ClassId | null; status: CharacterSpellStatus }) => Promise<void>;
  onRemove: (characterSpellId: number) => Promise<void>;
  onViewSpell: (entry: SpellEntry) => void;
}

/** Adds a spell to the character, changes its status or removes it, for one source class. */
export function SpellAssignSheet(props: SpellAssignSheetProps) {
  const { t } = useT();
  const { entry, locale, onClose } = props;
  // The 2014 and the 2024 version of a spell can both be offered (homebrew mode): the sheet says which one this is.
  const title = entry ? (entry.edition === '2014' ? `${entry.text[locale].name} · ${t('badge.edition2014')}` : entry.text[locale].name) : '';
  return (
    <BottomSheet visible={entry !== null} title={title} closeLabel={t('spellPicker.close')} onClose={onClose}>
      {/* Keyed by spell: each opening starts from that spell's state on the character. */}
      {entry ? <AssignBody key={entry.id} {...props} entry={entry} /> : null}
    </BottomSheet>
  );
}

function AssignBody({
  entry,
  characterClasses,
  existing,
  onSave,
  onRemove,
  onViewSpell,
}: SpellAssignSheetProps & { entry: SpellEntry }) {
  const { t } = useT();
  const classLabel = useClassName();
  const [sourceClass, setSourceClass] = useState<ClassId | null>(() =>
    defaultSourceClass(entry, characterClasses, existing),
  );
  const [status, setStatus] = useState<CharacterSpellStatus>(
    () =>
      existing.find((s) => s.sourceClass === defaultSourceClass(entry, characterClasses, existing))?.status ??
      defaultStatus(entry.level),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const current = existing.find((s) => s.sourceClass === sourceClass) ?? null;
  const pickSource = (next: ClassId | null) => {
    setSourceClass(next);
    const found = existing.find((s) => s.sourceClass === next);
    if (found) setStatus(found.status);
  };

  const inFlight = useRef(false); // set synchronously: `busy` only changes on the next render
  const run = async (action: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  };

  return (
    <ScrollView bounces={false} contentContainerStyle={styles.body}>
      <Text variant="label" style={{ color: schoolColors[entry.school] }}>
        {entry.level === 0 ? t(`spell.cantripOf.${entry.school}`) : t('spell.levelOf', { level: entry.level, school: t(`school.${entry.school}`) })}
      </Text>

      <View style={styles.field}>
        <Text variant="label" color="textMuted">
          {t('spellPicker.sourceClass')}
        </Text>
        <View style={styles.chips}>
          {characterClasses.map(({ classId }) => (
            <Chip
              key={classId}
              label={classLabel(classId)}
              selected={sourceClass === classId}
              onPress={() => pickSource(classId)}
            />
          ))}
          <Chip label={t('spellPicker.otherSource')} selected={sourceClass === null} onPress={() => pickSource(null)} />
        </View>
      </View>

      <View style={styles.field}>
        <Text variant="label" color="textMuted">
          {t('spellPicker.status')}
        </Text>
        <View style={styles.chips}>
          {CHARACTER_SPELL_STATUSES.map((value) => (
            <Chip key={value} label={t(`spellStatus.${value}`)} selected={status === value} onPress={() => setStatus(value)} />
          ))}
        </View>
      </View>

      {error ? (
        <Text variant="small" color="danger" accessibilityLiveRegion="polite">
          {t('spellPicker.error')}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Button label={t('spellPicker.viewSpell')} variant="ghost" compact onPress={() => onViewSpell(entry)} />
        <View style={styles.flex} />
        {current ? (
          <Button
            label={t('spellPicker.remove')}
            variant="danger"
            compact
            disabled={busy}
            onPress={() => void run(() => onRemove(current.id))}
          />
        ) : null}
        <Button
          label={current ? t('spellPicker.update') : t('spellPicker.add')}
          variant="primary"
          compact
          icon={current ? 'check' : 'plus'}
          busy={busy}
          disabled={current?.status === status}
          onPress={() => void run(() => onSave({ sourceClass, status }))}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg, paddingBottom: spacing.sm },
  field: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1 },
});
