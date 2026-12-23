import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet, Button, PressableScale, Text } from '@/components/ui';
import type { CharacterSpell, SpellSlotState } from '@/db';
import { metamagicCost, type Metamagic, type ResourcePower } from '@/features/characters';
import { castModes, typeDigit, typeXpDigit, type CastMode } from '@/features/play';
import { useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';
import { MetamagicStep } from './MetamagicSheets';

export type AmountKind = 'damage' | 'heal' | 'temp';
/** A pool of points (Lay on Hands): spent or given back. */
export type PoolKind = 'spend' | 'regain';

interface AmountSheetProps {
  kind: AmountKind | PoolKind;
  /** Replaces the title of the kind (the name of the resource). */
  title?: string;
  /** The amount cannot go above it. */
  max?: number;
  /** At 0 Hit Points, a critical hit counts as two failures. */
  canBeCritical: boolean;
  onClose: () => void;
  onConfirm: (amount: number, critical: boolean) => void;
}

/** The amount and the digits to type it. `long`: six digits (XP) instead of three. */
export function Keypad({ amount, onChange, max = Infinity, long = false }: { amount: number; onChange: (change: (amount: number) => number) => void; max?: number; long?: boolean }) {
  const { t } = useT();
  const type = long ? typeXpDigit : typeDigit;
  const key = (label: string, onPress: () => void, a11y = label) => (
    <PressableScale key={label} onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={styles.key}>
      <Text variant="title">{label}</Text>
    </PressableScale>
  );
  const digit = (d: number) => key(String(d), () => onChange((a) => Math.min(type(a, d), max)));
  return (
    <>
      <Text variant="display" style={styles.amount} accessibilityLiveRegion="polite">
        {amount}
      </Text>
      {[
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
      ].map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map(digit)}
        </View>
      ))}
      <View style={styles.row}>
        {key('C', () => onChange(() => 0), t('play.clear'))}
        {digit(0)}
        {key('⌫', () => onChange((a) => Math.floor(a / 10)), t('play.backspace'))}
      </View>
    </>
  );
}

/** Keypad for an exact amount. Mounted only while open, so it starts from zero each time. */
export function AmountSheet({ kind, title, max, canBeCritical, onClose, onConfirm }: AmountSheetProps) {
  const { t } = useT();
  const [amount, setAmount] = useState(0);
  const sent = useRef(false);
  const confirm = (critical: boolean) => {
    if (sent.current || amount === 0) return;
    sent.current = true;
    onConfirm(amount, critical);
  };
  return (
    <BottomSheet visible title={title ?? t(`play.amountTitle.${kind}`)} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet}>
        {kind === 'temp' ? (
          <Text variant="small" color="textMuted" style={styles.centered}>
            {t('play.tempHint')}
          </Text>
        ) : null}
        <Keypad amount={amount} onChange={setAmount} max={max} />
        <Button
          label={t(`play.confirm.${kind}`, { amount })}
          variant={kind === 'damage' ? 'danger' : 'primary'}
          disabled={amount === 0}
          onPress={() => confirm(false)}
          block
        />
        {kind === 'damage' && canBeCritical ? (
          <Button label={t('play.confirmCritical')} variant="danger" disabled={amount === 0} onPress={() => confirm(true)} block />
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

interface CastSheetProps {
  spell: CharacterSpell;
  slots: SpellSlotState;
  onClose: () => void;
  onRead: () => void;
  /** Null when the character has none. */
  metamagic: Metamagic | null;
  sorceryPoints: number;
  /** `cost`: Sorcery Points of the chosen Metamagic options. */
  onCast: (mode: CastMode, powers: ResourcePower[], cost: number) => void;
}

/** How to cast a spell: which slot to spend, as a ritual, or without a slot, then its Metamagic. Mounted only while open. */
export function CastSheet({ spell, slots, metamagic, sorceryPoints, onClose, onRead, onCast }: CastSheetProps) {
  const { t } = useT();
  const sent = useRef(false);
  const modes = castModes(spell.spell, slots);
  const [mode, setMode] = useState<CastMode | null>(null);
  const levelOf = (m: CastMode) => ('level' in m ? m.level : spell.spell.level);
  const cast = (m: CastMode, powers: ResourcePower[] = [], cost = 0) => {
    if (sent.current) return;
    sent.current = true;
    onCast(m, powers, cost);
  };
  if (mode && metamagic) {
    return (
      <BottomSheet visible title={t('play.metamagic.title')} closeLabel={t('grimoire.close')} onClose={onClose}>
        <ScrollView contentContainerStyle={styles.sheet}>
          <MetamagicStep metamagic={metamagic} available={sorceryPoints} spellLevel={levelOf(mode)} onCast={(powers, cost) => cast(mode, powers, cost)} />
        </ScrollView>
      </BottomSheet>
    );
  }
  return (
    <BottomSheet visible title={spell.spell.name} closeLabel={t('grimoire.close')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheet}>
        <Text variant="small" color="textMuted">
          {[spell.spell.castingTime, spell.spell.range, spell.spell.duration].filter(Boolean).join(' · ')}
        </Text>
        {modes.map((way) => {
          const spends = 'level' in way;
          const label = spends
            ? t(way.kind === 'pact' ? 'play.castPact' : 'play.castSlot', { level: way.level, available: way.available, max: way.max })
            : t(`play.cast.${way.kind}`);
          return (
            <Button
              key={spends ? `${way.kind}${way.level}` : way.kind}
              label={label}
              variant={way.kind === 'cantrip' || (spends && way.level === spell.spell.level) ? 'primary' : 'secondary'}
              disabled={spends && way.available === 0}
              onPress={() =>
                // Nothing to choose when no option can be paid for.
                metamagic?.known.some((p) => metamagicCost(p, levelOf(way)) <= sorceryPoints) ? setMode(way) : cast(way)
              }
              block
            />
          );
        })}
        <Button label={t('play.readSpell')} variant="ghost" onPress={onRead} block />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.sm, paddingBottom: spacing.sm },
  amount: { textAlign: 'center' },
  centered: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
  key: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
