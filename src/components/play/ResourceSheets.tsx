import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Markup, UserText } from '@/components/origins';
import { BottomSheet, Button, Icon, PressableScale, Text } from '@/components/ui';
import { creatableSlotsOf, spentSlots, type Character, type ResourceState, type SpellSlotState } from '@/db';
import type { ResourcePower } from '@/features/characters';
import { canRecover } from '@/features/play';
import { useT } from '@/i18n';
import { MAX_RECOVERED_SLOT_LEVEL } from '@/rules';
import { colors, hitTarget, spacing } from '@/theme';
import { Keypad } from './PlaySheets';

interface RecoverSheetProps {
  title: string;
  slots: SpellSlotState;
  budget: number;
  onClose: () => void;
  /** One entry per slot, its level. */
  onConfirm: (levels: number[]) => void;
}

/** Arcane or Natural Recovery: which spent slots come back. Mounted only while open. */
export function RecoverSheet({ title, slots, budget, onClose, onConfirm }: RecoverSheetProps) {
  const { t } = useT();
  const [chosen, setChosen] = useState<number[]>([]);
  const sent = useRef(false);
  const left = budget - chosen.reduce((sum, level) => sum + level, 0);
  const rows = slots.slots.filter((s) => s.level <= MAX_RECOVERED_SLOT_LEVEL && spentSlots(s) > 0);
  const step = (icon: 'minus' | 'plus', level: number, disabled: boolean, next: (levels: number[]) => number[]) => (
    <PressableScale
      onPress={() => setChosen(next)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t(icon === 'plus' ? 'play.recover.add' : 'play.recover.remove', { level })}
      accessibilityState={{ disabled }}
      style={[styles.step, disabled && styles.off]}
    >
      <Icon name={icon} color={colors.accent} size={20} />
    </PressableScale>
  );
  return (
    <BottomSheet visible title={title} closeLabel={t('play.recover.skip')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet}>
        <Text variant="small" color="textMuted">
          {t(rows.length === 0 ? 'play.recover.none' : 'play.recover.hint', { budget })}
        </Text>
        {rows.map((s) => {
          const count = chosen.filter((l) => l === s.level).length;
          const spent = spentSlots(s);
          return (
            <View key={s.level} style={styles.row}>
              <Text variant="body" style={styles.flex}>
                {t('play.recover.level', { level: s.level, count: spent })}
              </Text>
              {step('minus', s.level, count === 0, (levels) => {
                const at = levels.indexOf(s.level);
                return levels.filter((_, i) => i !== at);
              })}
              <Text variant="title" accessibilityLiveRegion="polite" style={styles.count}>
                {count}
              </Text>
              {step('plus', s.level, !canRecover(chosen, s.level, spent, budget), (levels) =>
                canRecover(levels, s.level, spent, budget) ? [...levels, s.level] : levels,
              )}
            </View>
          );
        })}
        {rows.length > 0 ? (
          <Button
            label={t('play.recover.confirm', { left })}
            variant="primary"
            disabled={chosen.length === 0}
            onPress={() => {
              if (sent.current) return;
              sent.current = true;
              onConfirm(chosen);
            }}
            block
          />
        ) : null}
        <Button label={t('play.recover.skip')} variant="ghost" onPress={onClose} block />
      </ScrollView>
    </BottomSheet>
  );
}

interface ConvertSheetProps {
  character: Character;
  points: ResourceState;
  slots: SpellSlotState;
  onClose: () => void;
  onCreate: (level: number, cost: number) => void;
  onConvert: (level: number) => void;
}

/** Font of Magic: points into a slot, or a slot into points. Mounted only while open. */
export function ConvertSheet({ character, points, slots, onClose, onCreate, onConvert }: ConvertSheetProps) {
  const { t } = useT();
  const sent = useRef(false);
  const once = (action: () => void) => () => {
    if (sent.current) return;
    sent.current = true;
    action();
  };
  const owned = slots.slots.filter((s) => s.max > 0);
  return (
    <BottomSheet visible title={t('play.convert.title')} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet}>
        <Text variant="small" color="textMuted">
          {t('play.convert.points', { available: points.available, max: points.max })}
        </Text>
        <Text variant="bodyStrong" accessibilityRole="header">
          {t('play.convert.createTitle')}
        </Text>
        <Text variant="caption" color="textMuted">
          {t('play.convert.createHint')}
        </Text>
        {creatableSlotsOf(character)
          .filter(({ level }) => owned.some((s) => s.level === level))
          .map(({ level, cost }) => (
            <Button
              key={level}
              label={t('play.convert.create', { level, cost })}
              disabled={points.available < cost || spentSlots(owned.find((s) => s.level === level)!) === 0}
              onPress={once(() => onCreate(level, cost))}
              block
            />
          ))}
        <Text variant="bodyStrong" accessibilityRole="header">
          {t('play.convert.spendTitle')}
        </Text>
        {owned.map(({ level, available }) => (
          <Button
            key={level}
            label={t('play.convert.spend', { level, points: Math.min(level, points.used || level) })}
            disabled={available === 0 || points.used === 0}
            onPress={once(() => onConvert(level))}
            block
          />
        ))}
      </ScrollView>
    </BottomSheet>
  );
}

/** A way to spend points: its text, and the button that spends them (`useLabel` instead of "Spend 1 point"). Mounted only while open. */
export function PowerSheet({ power, available, useLabel, onClose, onUse }: { power: ResourcePower; available: number; useLabel?: string; onClose: () => void; onUse: (cost: number) => void }) {
  const { t } = useT();
  const { cost } = power;
  const sent = useRef(false);
  return (
    <BottomSheet visible title={power.name} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet}>
        {power.text.trim() === '' ? null : power.custom ? <UserText text={power.text} /> : <Markup text={power.text} />}
        {cost === null ? (
          <Text variant="small" color="textMuted">
            {t('play.metamagic.withSpell')}
          </Text>
        ) : (
          <Button
            label={useLabel ?? t(cost > 1 ? 'play.power.useMany' : 'play.power.useOne', { cost })}
            variant="primary"
            disabled={available < cost}
            onPress={() => {
              if (sent.current) return;
              sent.current = true;
              onUse(cost);
            }}
            block
          />
        )}
      </ScrollView>
    </BottomSheet>
  );
}

/** Adds or takes away XP. `total` is the current one, `next` the threshold of the next level. Mounted only while open. */
export function XpSheet({ total, next, onClose, onConfirm }: { total: string; next: string | null; onClose: () => void; onConfirm: (delta: number) => void }) {
  const { t } = useT();
  const [amount, setAmount] = useState(0);
  const sent = useRef(false);
  const confirm = (delta: number) => {
    if (sent.current || delta === 0) return;
    sent.current = true;
    onConfirm(delta);
  };
  return (
    <BottomSheet visible title={t('play.xp.title')} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet}>
        <Text variant="small" color="textMuted">
          {[total, next].filter(Boolean).join(' · ')}
        </Text>
        <Keypad amount={amount} onChange={setAmount} long />
        <Button label={t('play.xp.add', { amount })} variant="primary" disabled={amount === 0} onPress={() => confirm(amount)} block />
        <Button label={t('play.xp.remove', { amount })} disabled={amount === 0} onPress={() => confirm(-amount)} block />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.sm, paddingBottom: spacing.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  step: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
  count: { minWidth: 32, textAlign: 'center' },
});
