import { View } from 'react-native';

import { Text, TextField } from '@/components/ui';
import { parseInteger } from '@/features/characters';
import { useClassName } from '@/hooks/useClassName';
import { useT } from '@/i18n';
import {
  MAX_CHARACTER_LEVEL,
  abilityModifier,
  effectiveSpellSlots,
  formatModifier,
  spellAttackBonus,
  spellSaveDc,
  spellcastingOf,
} from '@/rules';

import { Row, Hint } from './parts';
import { styles } from './styles';
import type { SectionProps } from './types';

export function SpellcastingSection({ draft, update, errorText, derived }: SectionProps) {
  const { t } = useT();
  const classLabel = useClassName();
  const validClasses = draft.classes.flatMap((c) => {
    const level = parseInteger(c.level);
    return c.classId && level >= 1 && level <= MAX_CHARACTER_LEVEL ? [{ classId: c.classId, level, subclassRef: c.subclassRef }] : [];
  });
  const unique = new Set(validClasses.map((c) => c.classId)).size === validClasses.length;
  const computedSlots =
    unique && validClasses.reduce((s, c) => s + c.level, 0) <= MAX_CHARACTER_LEVEL ? effectiveSpellSlots(validClasses, draft.edition) : null;
  return (
    <>
      {derived.casters.length === 0 ? <Hint>{t('characterForm.noSpellcasting')}</Hint> : null}
      {draft.classes.map((c, i) => {
        if (!c.classId) return null;
        const ability = spellcastingOf(c.classId, c.subclassRef).ability;
        if (!ability) return null;
        const mod = abilityModifier(derived.scores[ability]);
        const patch = (change: Partial<typeof c>) =>
          update((d) => ({ ...d, classes: d.classes.map((k) => (k.key === c.key ? { ...k, ...change } : k)) }));
        return (
          <View key={c.key} style={styles.itemCard}>
            <Text variant="bodyStrong">
              {`${t('characterForm.spellcastingFor', { class: classLabel(c.classId) })} · ${t(`ability.${ability}.abbr`)}`}
            </Text>
            <Row>
              <TextField
                label={t('characterForm.spellSaveDcOverride')}
                value={c.spellSaveDcOverride}
                onChangeText={(spellSaveDcOverride) => patch({ spellSaveDcOverride })}
                keyboardType="number-pad"
                numeric
                maxLength={2}
                placeholder={t('characterForm.computedPlaceholder', { value: spellSaveDc(mod, derived.pb) })}
                error={errorText(`classes.${i}.spellSaveDcOverride`)}
                style={styles.flex}
              />
              <TextField
                label={t('characterForm.spellAttackOverride')}
                value={c.spellAttackOverride}
                onChangeText={(spellAttackOverride) => patch({ spellAttackOverride })}
                keyboardType="numbers-and-punctuation"
                numeric
                maxLength={3}
                placeholder={t('characterForm.computedPlaceholder', {
                  value: formatModifier(spellAttackBonus(mod, derived.pb)),
                })}
                error={errorText(`classes.${i}.spellAttackOverride`)}
                style={styles.flex}
              />
            </Row>
          </View>
        );
      })}

      <Text variant="bodyStrong">{t('characterForm.slotOverridesTitle')}</Text>
      <Hint>{t('characterForm.slotOverridesHint')}</Hint>
      <View style={styles.grid3}>
        {draft.slotOverrides.map((value, i) => (
          <View key={i} style={styles.gridCell}>
            <TextField
              label={t('sheet.slotLevel', { level: i + 1 })}
              value={value}
              onChangeText={(next) =>
                update((d) => ({ ...d, slotOverrides: d.slotOverrides.map((v, j) => (j === i ? next : v)) }))
              }
              keyboardType="number-pad"
              numeric
              maxLength={1}
              placeholder={computedSlots ? String(computedSlots.slots[i]) : ''}
              error={errorText(`slotOverrides.${i}`)}
            />
          </View>
        ))}
      </View>
      <Row>
        <TextField
          label={t('characterForm.pactSlotsMax')}
          value={draft.pactSlotsMax}
          onChangeText={(pactSlotsMax) => update((d) => ({ ...d, pactSlotsMax }))}
          keyboardType="number-pad"
          numeric
          maxLength={1}
          placeholder={computedSlots?.pact ? String(computedSlots.pact.max) : ''}
          error={errorText('pactSlotsMax')}
          style={styles.flex}
        />
        <TextField
          label={t('characterForm.pactSlotLevel')}
          value={draft.pactSlotLevel}
          onChangeText={(pactSlotLevel) => update((d) => ({ ...d, pactSlotLevel }))}
          keyboardType="number-pad"
          numeric
          maxLength={1}
          placeholder={computedSlots?.pact ? String(computedSlots.pact.slotLevel) : ''}
          error={errorText('pactSlotLevel')}
          style={styles.flex}
        />
      </Row>
    </>
  );
}
