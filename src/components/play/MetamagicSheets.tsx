import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet, Button, Icon, PressableScale, Text } from '@/components/ui';
import { metamagicCost, type Metamagic, type ResourcePower } from '@/features/characters';
import { toggleMetamagic } from '@/features/play';
import { useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

interface OptionRowProps {
  power: ResourcePower;
  /** Points for this spell; without it, the cost as the rules say it. */
  cost?: number;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}

/** An option with its cost and its effect, to tick. */
function OptionRow({ power, cost, selected, disabled = false, onPress }: OptionRowProps) {
  const { t } = useT();
  const points = cost ?? power.cost;
  const costText = t('play.power.cost', { cost: points ?? t('play.metamagic.spellLevel') });
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      pressedScale={0.985}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={`${power.name}, ${costText}`}
      accessibilityHint={power.text}
      style={[styles.option, selected && styles.selected, disabled && styles.off]}
    >
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="bodyStrong" color={selected ? 'accent' : 'text'}>
            {power.name}
          </Text>
          <Text variant="caption" color="textMuted">
            {costText}
          </Text>
        </View>
        {selected ? <Icon name="check" color={colors.accent} size={20} /> : null}
      </View>
      {power.text.trim() === '' ? null : (
        <Text variant="small" color="textMuted">
          {power.text}
        </Text>
      )}
    </PressableScale>
  );
}

interface MetamagicStepProps {
  metamagic: Metamagic;
  available: number;
  /** Level the spell is cast at, 0 for a cantrip. */
  spellLevel: number;
  onCast: (powers: ResourcePower[], cost: number) => void;
}

/** After the slot: which options to add to the spell. */
export function MetamagicStep({ metamagic, available, spellLevel, onCast }: MetamagicStepProps) {
  const { t } = useT();
  const [chosen, setChosen] = useState<ResourcePower[]>([]);
  const costOf = (powers: readonly ResourcePower[]) => powers.reduce((sum, p) => sum + metamagicCost(p, spellLevel), 0);
  const cost = costOf(chosen);
  return (
    <>
      <Text variant="small" color="textMuted">
        {t('play.metamagic.rule', { count: metamagic.perSpell, available })}
      </Text>
      {metamagic.known.map((power) => {
        const next = toggleMetamagic(chosen, power, metamagic.perSpell);
        return (
          <OptionRow
            key={power.key}
            power={power}
            cost={metamagicCost(power, spellLevel)}
            selected={chosen.includes(power)}
            disabled={!chosen.includes(power) && costOf(next) > available}
            onPress={() => setChosen(next)}
          />
        );
      })}
      <Button
        label={chosen.length === 0 ? t('play.metamagic.without') : t('play.metamagic.cast', { cost })}
        variant="primary"
        onPress={() => onCast(chosen, cost)}
        block
      />
    </>
  );
}

/** The options the character knows, among those of its edition. Mounted only while open. */
export function MetamagicPicker({ metamagic, onClose, onSave }: { metamagic: Metamagic; onClose: () => void; onSave: (ids: string[]) => void }) {
  const { t } = useT();
  const [chosen, setChosen] = useState<string[]>(metamagic.chosen);
  const sent = useRef(false);
  return (
    <BottomSheet visible title={t('play.metamagic.title')} closeLabel={t('grimoire.close')} onClose={onClose}>
      <Text variant="small" color="textMuted" style={styles.hint}>
        {t('play.metamagic.count', { chosen: chosen.length, max: metamagic.allowed })}
      </Text>
      <ScrollView contentContainerStyle={styles.sheet}>
        {metamagic.options.map(({ id, power }) => (
          <OptionRow
            key={id}
            power={power}
            selected={chosen.includes(id)}
            onPress={() => setChosen((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))}
          />
        ))}
      </ScrollView>
      <Button
        label={t('play.metamagic.save')}
        variant="primary"
        onPress={() => {
          if (sent.current) return;
          sent.current = true;
          onSave(chosen);
        }}
        block
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.sm, paddingBottom: spacing.md },
  hint: { marginBottom: spacing.sm },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  option: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  off: { opacity: 0.45 },
});
