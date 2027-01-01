import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip, ChipList } from '@/components/spells';
import { BottomSheet, Button, Icon, PressableScale, Segmented, Text, TextField } from '@/components/ui';
import { localized } from '@/features/origins';
import { useLocale, useT } from '@/i18n';
import {
  DEFENSE_SPELLS,
  DEFENSE_SPELL_IDS,
  EFFECT_RANGE,
  MAX_EFFECTS,
  MAX_EFFECT_NAME,
  formatModifier,
  type ArmorClassPart,
  type ArmorClassResult,
  type DefenseEffect,
  type Defenses,
  type RulesEdition,
} from '@/rules';
import { colors, hitTarget, spacing } from '@/theme';

interface ArmorClassSheetProps {
  edition: RulesEdition;
  armorClass: ArmorClassResult;
  defenses: Defenses;
  onClose: () => void;
  /** `name`: what changed, for the message and the undo. */
  onChange: (name: string, on: boolean, change: (defenses: Defenses) => Defenses) => void;
}

/** What makes the Armor Class, and what can change it during a fight. Stays open: several often change at once. Mounted only while open. */
export function ArmorClassSheet({ edition, armorClass, defenses, onClose, onChange }: ArmorClassSheetProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const { value, parts, armored } = armorClass;
  const effectText = (kind: DefenseEffect['kind'], amount: number) => (kind === 'bonus' ? formatModifier(amount) : t('play.armor.minimum', { value: amount }));
  const partText = ({ kind, value: amount }: ArmorClassPart) => (kind === 'heldShield' ? formatModifier(amount) : kind === 'bonus' || kind === 'minimum' ? effectText(kind, amount) : String(amount));
  const partName = ({ kind, name }: ArmorClassPart) => (name ? localized(name, locale) : t(`play.armor.part.${kind as 'typed' | 'unarmored' | 'heldShield'}`));
  return (
    <BottomSheet visible title={`${t('sheet.armorClass')} ${value}`} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
        <View>
          {parts.map((part, i) => (
            <View key={i} style={styles.part} accessible>
              <Text variant="body" color="textMuted" style={styles.flex}>
                {partName(part)}
              </Text>
              <Text variant="bodyStrong">{partText(part)}</Text>
            </View>
          ))}
        </View>
        <Text variant="caption" color="textFaint">
          {t('play.armor.where')}
        </Text>

        <ChipList>
          <Chip
            label={`${t('play.armor.part.heldShield')} · +2`}
            selected={defenses.shield}
            onPress={() => onChange(t('play.armor.part.heldShield'), !defenses.shield, (d) => ({ ...d, shield: !d.shield }))}
          />
        </ChipList>

        <Text variant="bodyStrong" color="accent" accessibilityRole="header">
          {t('play.armor.spells')}
        </Text>
        <Text variant="caption" color="textMuted">
          {t('play.armor.spellsHint')}
        </Text>
        <ChipList>
          {DEFENSE_SPELL_IDS.map((id) => {
            const spell = DEFENSE_SPELLS[id];
            const on = defenses.spells.includes(id);
            const name = localized(spell.name, locale);
            // "Shield" alone would be the one held.
            const title = id === 'shield' ? t('play.armor.shieldSpell', { name }) : name;
            return (
              <Chip
                key={id}
                label={`${title} · ${spell.kind === 'base' ? t(armored ? 'play.armor.noEffect' : 'play.armor.mageArmor') : effectText(spell.kind, spell.value[edition])}`}
                selected={on}
                onPress={() => onChange(title, !on, (d) => ({ ...d, spells: on ? d.spells.filter((s) => s !== id) : [...d.spells, id] }))}
              />
            );
          })}
        </ChipList>

        <Text variant="bodyStrong" color="accent" accessibilityRole="header">
          {t('play.armor.custom')}
        </Text>
        {defenses.effects.map((effect, i) => (
          <View key={`${i}-${effect.name}`} style={styles.part}>
            <View style={styles.flex}>
              <ChipList>
                <Chip
                  label={`${effect.name} · ${effectText(effect.kind, effect.value)}`}
                  selected={effect.on}
                  onPress={() => onChange(effect.name, !effect.on, (d) => ({ ...d, effects: d.effects.map((e, j) => (j === i ? { ...e, on: !e.on } : e)) }))}
                />
              </ChipList>
            </View>
            <PressableScale
              onPress={() => onChange(effect.name, false, (d) => ({ ...d, effects: d.effects.filter((_, j) => j !== i) }))}
              accessibilityRole="button"
              accessibilityLabel={t('play.armor.remove', { name: effect.name })}
              style={styles.remove}
            >
              <Icon name="trash" color={colors.danger} size={18} />
            </PressableScale>
          </View>
        ))}
        {defenses.effects.length < MAX_EFFECTS ? (
          <NewEffect onAdd={(effect) => onChange(effect.name, true, (d) => ({ ...d, effects: [...d.effects, effect] }))} />
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

function NewEffect({ onAdd }: { onAdd: (effect: DefenseEffect) => void }) {
  const { t } = useT();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DefenseEffect['kind']>('bonus');
  const [value, setValue] = useState('');
  const [min, max] = EFFECT_RANGE[kind];
  const typed = value.trim().replace(/[−–]/, '-');
  const number = /^[+-]?\d+$/.test(typed) ? Number(typed) : NaN;
  const ok = number >= min && number <= max && number !== 0;
  return (
    <>
      <TextField label={t('play.armor.name')} value={name} onChangeText={setName} maxLength={MAX_EFFECT_NAME} placeholder={t('play.armor.namePlaceholder')} />
      <Segmented<DefenseEffect['kind']>
        options={[
          { value: 'bonus', label: t('play.armor.kindBonus') },
          { value: 'minimum', label: t('play.armor.kindMinimum') },
        ]}
        value={kind}
        onChange={setKind}
        accessibilityLabel={t('play.armor.kind')}
      />
      <TextField
        label={t(kind === 'bonus' ? 'play.armor.kindBonus' : 'play.armor.kindMinimum')}
        value={value}
        onChangeText={setValue}
        keyboardType="numbers-and-punctuation"
        maxLength={3}
        placeholder={kind === 'bonus' ? '+2' : '16'}
        error={value.trim() !== '' && !ok ? t('play.armor.valueError', { min, max }) : null}
      />
      <Button
        label={t('play.armor.add')}
        icon="plus"
        disabled={!ok || name.trim() === ''}
        onPress={() => {
          onAdd({ name: name.trim(), kind, value: number, on: true });
          setName('');
          setValue('');
        }}
        block
      />
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.md, paddingBottom: spacing.lg },
  flex: { flex: 1 },
  part: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  remove: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
});
