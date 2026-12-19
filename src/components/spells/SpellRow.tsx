import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { PressableScale, Text } from '@/components/ui';
import type { Locale } from '@/db';
import { shortCastingTime, type EditionBadgeMode, type SpellEntry } from '@/features/spells';
import { useT } from '@/i18n';
import { colors, radii, schoolColors, screenGutter, spacing } from '@/theme';
import { Badge, Mark, useSpellBadges } from './Badge';

interface SpellRowProps {
  entry: SpellEntry;
  locale: Locale;
  onPress: (entry: SpellEntry) => void;
  /** Extra labels before the markers (the spell's status on a character). */
  extraBadges?: readonly string[];
  /** Whether the row names its edition: see `useSpellBadges`. Default: only for 2014 spells. */
  editionBadge?: EditionBadgeMode;
}

/** One spell of the grimoire list: name, school, casting time, range, markers. */
export const SpellRow = memo(function SpellRow({ entry, locale, onPress, extraBadges, editionBadge }: SpellRowProps) {
  const { t } = useT();
  const text = entry.text[locale];
  const badges = useSpellBadges(entry.source, entry.edition, editionBadge);
  const schoolColor = schoolColors[entry.school];
  const hasStatus = badges.length > 0 || (extraBadges?.length ?? 0) > 0;

  return (
    <PressableScale
      onPress={() => onPress(entry)}
      pressedScale={0.985}
      accessibilityRole="button"
      style={styles.row}
    >
      <View style={styles.titleLine}>
        <Text variant="item" numberOfLines={1} style={styles.name}>
          {text.name}
        </Text>
        <View style={styles.marks}>
          {entry.ritual ? <Mark letter={t('grimoire.ritualMark')} label={t('grimoire.ritual')} /> : null}
          {entry.concentration ? (
            <Mark letter={t('grimoire.concentrationMark')} label={t('grimoire.concentration')} />
          ) : null}
        </View>
      </View>
      <View style={styles.metaLine}>
        <View style={styles.school}>
          <View style={[styles.dot, { backgroundColor: schoolColor }]} />
          <Text variant="label" style={{ color: schoolColor }} numberOfLines={1}>
            {t(`school.${entry.school}`)}
          </Text>
        </View>
        <Text variant="small" color="textMuted" numberOfLines={1} style={styles.metaText}>
          {shortCastingTime(text.castingTime)}
        </Text>
        <Text variant="small" color="textMuted" numberOfLines={1} style={styles.metaText}>
          {text.range}
        </Text>
      </View>
      {hasStatus ? (
        <View style={styles.statusLine}>
          {extraBadges?.map((badge) => (
            <View key={`extra-${badge}`} style={styles.extra}>
              <Text variant="caption" color="accent">
                {badge}
              </Text>
            </View>
          ))}
          {badges.map((badge) => (
            <Badge key={badge.key} label={badge.label} tone={badge.tone} />
          ))}
        </View>
      ) : null}
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: screenGutter,
    paddingVertical: spacing.md,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flexShrink: 1 },
  // The name shrinks first: the R / C marks never do. Status badges get their own wrapping line.
  marks: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginLeft: 'auto', flexShrink: 0 },
  statusLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  school: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2, flexShrink: 0 },
  dot: { width: 7, height: 7, borderRadius: radii.pill },
  extra: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.accentSubtle,
  },
  metaText: { flexShrink: 1 },
});
