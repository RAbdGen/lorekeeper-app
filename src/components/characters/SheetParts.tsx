import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { useT } from '@/i18n';
import type { ComputedValue, ProficiencyRank } from '@/rules';
import { colors, hitTarget, radii, spacing } from '@/theme';

/** Titled card of the sheet. */
export function SheetSection({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="headline" color="accent" accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Text>
        {action}
      </View>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

/** Big number with its label (AC, initiative, speed…). An overridden value gets a gold dot. */
export function StatTile({
  label,
  value,
  sub,
  computed,
  onPress,
  hint,
  selected,
}: {
  label: string;
  value: string;
  sub?: string;
  computed?: ComputedValue;
  /** Makes the tile a button; `hint` says what it does. */
  onPress?: () => void;
  hint?: string;
  /** On or off, for a tile that switches something. */
  selected?: boolean;
}) {
  const { t } = useT();
  const overriddenNote = computed?.overridden ? t('sheet.overridden', { value: computed.computed }) : undefined;
  const spoken = [label, value, sub, overriddenNote].filter(Boolean).join(', ');
  const body = (
    <>
      <Text variant="caption" color="textMuted" numberOfLines={2} style={styles.center}>
        {label}
      </Text>
      <View style={styles.tileValue}>
        <Text variant="title" style={styles.center}>
          {value}
        </Text>
        {computed?.overridden ? <View style={styles.overrideDot} /> : null}
      </View>
      {sub ? (
        <Text variant="caption" color="textFaint" style={styles.center} numberOfLines={2}>
          {sub}
        </Text>
      ) : null}
    </>
  );
  return onPress ? (
    <PressableScale
      onPress={onPress}
      accessibilityRole={selected === undefined ? 'button' : 'switch'}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      accessibilityLabel={spoken}
      accessibilityHint={hint}
      style={[styles.tile, styles.tileButton, selected && styles.tileOn]}
    >
      {body}
    </PressableScale>
  ) : (
    <View style={styles.tile} accessible accessibilityLabel={spoken}>
      {body}
    </View>
  );
}

export function TileRow({ children }: { children: ReactNode }) {
  return <View style={styles.tileRow}>{children}</View>;
}

/** Label / value line inside a section card. */
export function ValueRow({
  label,
  value,
  mark,
  computed,
  last,
}: {
  label: string;
  value: string;
  mark?: ReactNode;
  computed?: ComputedValue;
  last?: boolean;
}) {
  const { t } = useT();
  return (
    <View
      style={[styles.row, last && styles.lastRow]}
      accessible
      accessibilityLabel={[label, value, computed?.overridden ? t('sheet.overridden', { value: computed.computed }) : null]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.markSlot}>{mark}</View>
      <Text variant="body" style={styles.rowLabel} numberOfLines={2}>
        {label}
      </Text>
      {computed?.overridden ? <View style={styles.overrideDot} /> : null}
      <Text variant="bodyStrong" style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

/** Small round marker: proficiency (filled ring) or Expertise (filled). Hidden for no proficiency. */
export function RankMark({ rank }: { rank: ProficiencyRank }) {
  const { t } = useT();
  if (rank === 0) return <View style={styles.markEmpty} />;
  return (
    <View
      style={[styles.mark, rank === 2 && styles.markExpertise]}
      accessibilityLabel={rank === 2 ? t('sheet.expertiseLabel') : t('sheet.proficientLabel')}
    >
      <Text variant="caption" color={rank === 2 ? 'onAccent' : 'accent'} style={styles.markLetter}>
        {rank === 2 ? t('sheet.expertiseMark') : t('sheet.proficientMark')}
      </Text>
    </View>
  );
}

/**
 * Spell slots of one level as pips: filled = available, hollow = used. Drawn
 * from `max` and `used` only, so the session mode can make each pip tappable
 * later without changing the data it reads.
 */
export function SlotTrack({ label, max, used, a11yLabel }: { label: string; max: number; used: number; a11yLabel: string }) {
  const available = Math.max(0, max - used);
  return (
    <View style={styles.slotRow} accessible accessibilityLabel={a11yLabel}>
      <Text variant="label" color="textMuted" style={styles.slotLabel}>
        {label}
      </Text>
      <View style={styles.pips}>
        {Array.from({ length: max }, (_, i) => (
          <View key={i} style={[styles.pip, i < available ? styles.pipOn : styles.pipOff]} />
        ))}
      </View>
      <Text variant="label" color="text">
        {available}/{max}
      </Text>
    </View>
  );
}

/**
 * A class resource (Ki, Rage, Lay on Hands…): pips like the spell slots, or "15 / 25" for a pool of points. With
 * `onSpend` and `onRegain` (play mode) the − and + buttons change it; without them it only reads.
 */
export function ResourceTrack({
  name,
  max,
  used,
  pool,
  headless = false,
  a11yLabel,
  onSpend,
  onRegain,
  spendLabel,
  regainLabel,
}: {
  name: string;
  max: number;
  used: number;
  pool: boolean;
  /** The name and the count are already said just above. */
  headless?: boolean;
  a11yLabel: string;
  onSpend?: () => void;
  onRegain?: () => void;
  spendLabel?: string;
  regainLabel?: string;
}) {
  const available = Math.max(0, max - used);
  const button = (icon: 'minus' | 'plus', label: string | undefined, onPress: (() => void) | undefined, disabled: boolean) =>
    onPress ? (
      <PressableScale
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        style={[styles.resourceButton, disabled && styles.resourceButtonOff]}
      >
        <Icon name={icon} color={colors.accent} size={20} />
      </PressableScale>
    ) : null;
  return (
    <View style={styles.resource}>
      {headless ? null : (
        <View style={styles.resourceHead} accessible accessibilityLabel={a11yLabel}>
          <Text variant="label" color="textMuted" style={styles.resourceName}>
            {name}
          </Text>
          <Text variant={pool ? 'bodyStrong' : 'label'} color={pool ? 'accent' : 'text'}>
            {pool ? `${available} / ${max}` : `${available}/${max}`}
          </Text>
        </View>
      )}
      {pool ? null : (
        <View style={styles.pips} importantForAccessibility="no-hide-descendants">
          {Array.from({ length: max }, (_, i) => (
            <View key={i} style={[styles.pip, i < available ? styles.pipOn : styles.pipOff]} />
          ))}
        </View>
      )}
      {onSpend || onRegain ? (
        <View style={styles.resourceActions}>
          {button('minus', spendLabel, onSpend, available === 0)}
          {button('plus', regainLabel, onRegain, used === 0)}
        </View>
      ) : null}
    </View>
  );
}

/** Paragraph of free text, or a muted placeholder. */
export function Prose({ text }: { text: string }) {
  const { t } = useT();
  return text.trim() === '' ? (
    <Text variant="small" color="textFaint">
      {t('sheet.empty')}
    </Text>
  ) : (
    <Text variant="body" selectable style={styles.prose}>
      {text}
    </Text>
  );
}

const PIP = 14;

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sectionTitle: { flex: 1 },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  tileRow: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xxs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tileButton: { borderColor: colors.borderStrong },
  tileOn: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  tileValue: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xxs },
  center: { textAlign: 'center' },
  overrideDot: { width: 6, height: 6, borderRadius: radii.pill, backgroundColor: colors.accent, marginTop: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  lastRow: { borderBottomWidth: 0 },
  markSlot: { width: 22, alignItems: 'center' },
  rowLabel: { flex: 1 },
  rowValue: { minWidth: 36, textAlign: 'right' },
  mark: {
    width: 20,
    height: 20,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markExpertise: { backgroundColor: colors.accent },
  markEmpty: { width: 8, height: 8, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.borderStrong },
  markLetter: { fontSize: 11, lineHeight: 14 },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 40 },
  slotLabel: { width: 76 },
  pips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pip: { width: PIP, height: PIP, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.accent },
  pipOn: { backgroundColor: colors.accent },
  pipOff: { backgroundColor: 'transparent', borderColor: colors.borderStrong },
  resource: { gap: spacing.sm, paddingVertical: spacing.sm },
  resourceHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  resourceName: { flex: 1 },
  resourceActions: { flexDirection: 'row', gap: spacing.sm },
  resourceButton: {
    flex: 1,
    height: hitTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  resourceButtonOff: { opacity: 0.4 },
  prose: { lineHeight: 25 },
});
