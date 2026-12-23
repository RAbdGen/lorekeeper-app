import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { OriginField, openPicker } from '@/components/origins';
import { Chip, OptionSheet, type SheetOption } from '@/components/spells';
import { Button, Text } from '@/components/ui';
import {
  clearDraftSubclass,
  emptyClassDraft,
  offeredOriginals,
  originalSubclass,
  parseInteger,
  removeDraftClass,
  restoreDraftSubclass,
  setDraftClass,
  setDraftSubclass,
  totalDraftLevel,
  type CharacterDraft,
} from '@/features/characters';
import { resolveSubclass } from '@/features/origins';
import { useClassIds } from '@/hooks/useClassIds';
import { useClassName } from '@/hooks/useClassName';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useLocale, useT } from '@/i18n';
import { MAX_CHARACTER_LEVEL, type ClassId } from '@/rules';

import { Stepper } from '../ActionSheets';
import { Hint, RemoveButton } from './parts';
import { styles } from './styles';
import type { SectionProps } from './types';

export function ClassesSection({ draft, update, errorText, lookup, request }: SectionProps) {
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const router = useRouter();
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const guard = useNavigationGuard();
  const offered = useMemo(() => offeredOriginals(draft, lookup), [draft, lookup]);
  const openSubclass = (c: CharacterDraft['classes'][number]) => {
    if (!c.classId) return;
    const requestId = request((result) => {
      if (result.kind === 'subclass') update((d) => setDraftSubclass(d, c.key, result.ref, result.label));
    });
    const level = parseInteger(c.level);
    openPicker(router, 'subclass', {
      requestId,
      edition: draft.edition,
      current: c.subclassRef,
      text: originalSubclass(draft, c) ?? (c.subclassRef ? null : c.subclass),
      classId: c.classId,
      level: Number.isNaN(level) ? undefined : level,
    });
  };
  const classIds = useClassIds();
  const classOptions = useMemo<SheetOption<ClassId>[]>(
    () => classIds.map((value) => ({ value, label: classLabel(value) })),
    [classLabel, classIds],
  );
  const patchClass = (key: string, change: Partial<CharacterDraft['classes'][number]>) =>
    update((d) => ({ ...d, classes: d.classes.map((c) => (c.key === key ? { ...c, ...change } : c)) }));
  const step = (key: string, delta: number) =>
    update((d) => ({
      ...d,
      classes: d.classes.map((c) => {
        if (c.key !== key) return c;
        const value = parseInteger(c.level);
        const level = Math.min(MAX_CHARACTER_LEVEL, Math.max(1, (Number.isNaN(value) ? 1 : value) + delta));
        return { ...c, level: String(level) };
      }),
    }));
  const picking = draft.classes.find((c) => c.key === pickerFor);

  return (
    <>
      {draft.classes.map((c, i) => (
        <View key={c.key} style={styles.itemCard}>
          <View style={styles.itemHead}>
            <Chip
              dropdown
              label={c.classId ? classLabel(c.classId) : t('characterForm.chooseClass')}
              selected={c.classId !== null}
              onPress={() => setPickerFor(c.key)}
              accessibilityLabel={`${t('characterForm.classLabel')}: ${c.classId ? classLabel(c.classId) : t('characterForm.chooseClass')}`}
            />
            <View style={styles.flex} />
            {draft.classes.length > 1 ? (
              <RemoveButton
                label={t('characterForm.removeClass')}
                onPress={() => update((d) => removeDraftClass(d, c.key))}
              />
            ) : null}
          </View>
          {errorText(`classes.${i}.classId`) ? (
            <Text variant="caption" color="danger">
              {errorText(`classes.${i}.classId`)}
            </Text>
          ) : null}
          {/* Each on its own line: next to the stepper, the field would have no room for its text. */}
          <OriginField
            label={t('origins.field.subclass')}
            value={resolveSubclass(lookup, c, locale)}
            placeholder={t('origins.field.chooseSubclass')}
            characterEdition={draft.edition}
            disabled={c.classId === null}
            disabledHint={t('origins.field.subclassNeedsClass')}
            onPress={() => guard(() => openSubclass(c))}
            onClear={() => update((d) => clearDraftSubclass(d, c.key))}
            original={offered.subclasses[c.key] ?? null}
            onRestore={() => update((d) => restoreDraftSubclass(d, c.key))}
          />
          <Stepper
            value={c.level}
            onChange={(level) => patchClass(c.key, { level })}
            onStep={(delta) => step(c.key, delta)}
            label={c.classId ? classLabel(c.classId) : t('characterForm.classLabel')}
          />
          {errorText(`classes.${i}.level`) ? (
            <Text variant="caption" color="danger">
              {errorText(`classes.${i}.level`)}
            </Text>
          ) : null}
        </View>
      ))}
      {errorText('classes') ? (
        <Text variant="small" color="danger">
          {errorText('classes')}
        </Text>
      ) : null}
      <View style={styles.inlineEnd}>
        <Text variant="small" color="textMuted" style={styles.flex}>
          {t('characterForm.totalLevel', { level: totalDraftLevel(draft) })}
        </Text>
        <Button
          label={t('characterForm.addClass')}
          icon="plus"
          compact
          onPress={() => update((d) => ({ ...d, classes: [...d.classes, emptyClassDraft()] }))}
        />
      </View>
      {draft.classes.length > 1 ? <Hint>{t('characterForm.startingClassHint')}</Hint> : null}
      <OptionSheet
        visible={picking !== undefined}
        title={t('characterForm.chooseClass')}
        closeLabel={t('grimoire.close')}
        options={classOptions}
        selected={picking?.classId ?? null}
        onSelect={(classId) => {
          if (picking && classId) update((d) => setDraftClass(d, picking.key, classId));
        }}
        onClose={() => setPickerFor(null)}
      />
    </>
  );
}
