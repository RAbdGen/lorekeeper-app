import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { useT } from '@/i18n';
import type { SpellEdition, SpellSource } from '@/db';
import type { EditionBadgeMode } from '@/features/spells';
import { colors, radii, spacing } from '@/theme';

export interface SpellBadge {
  key: string;
  label: string;
  /** `accent` marks the edition badge of a 2014 spell, so the two editions read apart at a glance. */
  tone: 'neutral' | 'accent';
}

/**
 * Badges of a spell: its edition, imported, custom.
 * - `legacy` (default): the 2014 edition only, the 2024 one being the norm;
 * - `always`: the edition of every SRD and imported spell, for lists that mix both (2024 neutral, 2014 in the
 *   accent colour); custom spells show "Custom" only, they belong to no edition;
 * - `never`: no edition badge, for a list of one edition.
 */
export function useSpellBadges(
  source: SpellSource,
  edition: SpellEdition,
  editionBadge: EditionBadgeMode = 'legacy',
): SpellBadge[] {
  const { t } = useT();
  const badges: SpellBadge[] = [];
  const showEdition =
    editionBadge === 'always' ? source !== 'custom' : editionBadge === 'legacy' ? edition === '2014' : false;
  if (showEdition) {
    badges.push({
      key: `edition-${edition}`,
      label: t(edition === '2014' ? 'badge.edition2014' : 'badge.edition2024'),
      tone: edition === '2014' ? 'accent' : 'neutral',
    });
  }
  if (source === 'imported') badges.push({ key: 'imported', label: t('badge.imported'), tone: 'neutral' });
  if (source === 'custom') badges.push({ key: 'custom', label: t('badge.custom'), tone: 'neutral' });
  return badges;
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'accent' }) {
  return (
    <View style={[styles.badge, tone === 'accent' && styles.accentBadge]}>
      <Text variant="caption" color={tone === 'accent' ? 'accent' : 'textMuted'}>
        {label}
      </Text>
    </View>
  );
}

/** Round letter marker: R (ritual), C (concentration). */
export function Mark({ letter, label }: { letter: string; label: string }) {
  return (
    <View style={styles.mark} accessible accessibilityLabel={label}>
      <Text variant="caption" color="textMuted" style={styles.markLetter}>
        {letter}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  accentBadge: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  mark: {
    width: 20,
    height: 20,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markLetter: { fontSize: 11, lineHeight: 14 },
});
