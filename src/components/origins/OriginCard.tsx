import { memo, useCallback } from 'react';
import type { SpeciesOptionKind } from '@/data/origins';
import { StyleSheet, View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import type { OriginEdition } from '@/db';
import { formatSpeedValue } from '@/features/characters';
import { speciesWithOption, type OriginEntry, type OriginOption } from '@/features/origins';
import { useLocale, useT } from '@/i18n';
import { colors, hitTarget, radii, spacing } from '@/theme';
import { OriginBadges, useOriginBadges, withBadges } from './parts';

/**
 * One or two summary lines of a picker card: size, speed, key traits; abilities, feat, skills; category and level.
 * An entry of the official index has no structured data: its book and category, then the idea of its digest.
 */
export function useSummaryLines(): (entry: OriginEntry) => string[] {
  const { t } = useT();
  const { locale } = useLocale();
  return useCallback((entry) => {
    const s = entry.summary;
    switch (s.kind) {
      case 'species': {
        const sizes = s.sizes.map((size) => t(`origins.size.${size}`)).join(t('origins.sizeOr'));
        const first = [t('origins.sizeLine', { sizes }), t('sheet.speedValue', { value: formatSpeedValue(s.speedFt, locale) })];
        // The options are listed under the species: no count here.
        return [first.join(' · '), s.traits.join(', ')].filter((line) => line !== '');
      }
      case 'background': {
        const first = [
          s.abilities.map((a) => t(`ability.${a}.abbr`)).join(' · '),
          s.feat ? t('origins.featLine', { feat: s.feat }) : null,
        ].filter((x): x is string => !!x);
        return [first.join(' · '), s.skills.map((skill) => t(`skill.${skill}`)).sort((a, b) => a.localeCompare(b, locale)).join(', ')].filter((line) => line !== '');
      }
      case 'subclass':
        return [t('origins.subclassLine', { category: s.category, level: s.firstLevel })];
      case 'index':
        return [[s.category, s.book].filter((x): x is string => !!x).join(' · '), entry.idea ?? ''].filter((line) => line !== '');
      case 'custom':
        return [s.excerpt || t('origins.detail.custom')];
    }
  }, [t, locale]);
}

interface OriginCardProps {
  entry: OriginEntry;
  characterEdition: OriginEdition;
  current: boolean;
  lines: string[];
  onPress: (entry: OriginEntry) => void;
  /** Free text of the sheet this entry matches (offered at the top of the list). */
  matchesSheet?: boolean;
}

/** A picker entry: name, summary, badges; the current choice is outlined in gold. */
export const OriginCard = memo(function OriginCard({ entry, characterEdition, current, lines, onPress, matchesSheet }: OriginCardProps) {
  const { t } = useT();
  const name = withBadges(entry.name, useOriginBadges()({ tier: entry.tier, edition: entry.edition, characterEdition }));
  return (
    <PressableScale
      onPress={() => onPress(entry)}
      pressedScale={0.985}
      accessibilityRole="button"
      accessibilityLabel={[name, matchesSheet ? t('origins.matchesSheet') : null, current ? t('origins.current') : null, ...lines]
        .filter(Boolean)
        .join(', ')}
      style={[styles.card, current && styles.current]}
    >
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text variant="item" style={styles.name} numberOfLines={2}>
            {entry.name}
          </Text>
          <OriginBadges tier={entry.tier} edition={entry.edition} characterEdition={characterEdition} />
        </View>
        {lines.map((line, i) => (
          <Text key={i} variant="small" color={i === 0 ? 'textMuted' : 'textFaint'} numberOfLines={2}>
            {line}
          </Text>
        ))}
        {current ? <CurrentMark /> : null}
        {matchesSheet ? <MatchMark /> : null}
      </View>
      <Icon name="chevron-right" color={colors.textMuted} size={20} />
    </PressableScale>
  );
});

function CurrentMark() {
  const { t } = useT();
  return (
    <View style={styles.currentLine}>
      <Icon name="check" color={colors.accent} size={14} />
      <Text variant="caption" color="accent">
        {t('origins.current')}
      </Text>
    </View>
  );
}

/** The entry that matches the free text of the sheet: offered, never applied. */
function MatchMark() {
  const { t } = useT();
  return (
    <Text variant="caption" color="accent" style={styles.currentLine}>
      {t('origins.matchesSheet')}
    </Text>
  );
}

/** "3 lineages", the kind of the species' options when it has one. */
export function useOptionCountText(): (kind: SpeciesOptionKind | null, count: number) => string {
  const { t } = useT();
  return useCallback(
    (kind, count) => {
      const scope = kind ? (`origins.optionCount.${kind}` as const) : ('origins.optionCountGeneric' as const);
      return count === 1 ? t(`${scope}.one`) : t(`${scope}.many`, { count });
    },
    [t],
  );
}

interface FamilyToggleProps {
  entry: OriginEntry;
  count: number;
  expanded: boolean;
  onPress: (entry: OriginEntry) => void;
}

/** Fold / unfold of the options of a species, with their count. */
export const FamilyToggle = memo(function FamilyToggle({ entry, count, expanded, onPress }: FamilyToggleProps) {
  const { t } = useT();
  const countText = useOptionCountText();
  const options = countText(entry.summary.kind === 'species' ? entry.summary.optionKind : null, count);
  return (
    <PressableScale
      onPress={() => onPress(entry)}
      pressedScale={0.99}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={t('origins.family.toggleLabel', { name: entry.name, options })}
      accessibilityHint={expanded ? t('origins.family.hintFold') : t('origins.family.hintUnfold')}
      style={styles.toggle}
    >
      <Text variant="label" color="accent">
        {options}
      </Text>
      <View style={expanded ? styles.flipped : undefined}>
        <Icon name="chevron-down" color={colors.accent} size={16} />
      </View>
    </PressableScale>
  );
});

interface OptionRowProps {
  entry: OriginEntry;
  option: OriginOption;
  characterEdition: OriginEdition;
  current: boolean;
  onPress: (entry: OriginEntry, option: OriginOption) => void;
  /** Free text of the sheet this option matches. */
  matchesSheet?: boolean;
  /** Shows the species too ("Elf (Drow)"): at the top of the list, where it has no species above it. */
  withSpecies?: boolean;
}

/** An option listed under its species: opens the species with this option selected. */
export const OptionRow = memo(function OptionRow({ entry, option, characterEdition, current, onPress, matchesSheet, withSpecies }: OptionRowProps) {
  const { t } = useT();
  const badges = useOriginBadges()({ tier: option.tier, edition: option.edition, characterEdition });
  const title = withSpecies ? speciesWithOption(entry.name, option.name) : option.name;
  return (
    <PressableScale
      onPress={() => onPress(entry, option)}
      pressedScale={0.985}
      accessibilityRole="button"
      accessibilityLabel={[
        withBadges(speciesWithOption(entry.name, option.name), badges),
        matchesSheet ? t('origins.matchesSheet') : null,
        current ? t('origins.current') : null,
      ]
        .filter(Boolean)
        .join(', ')}
      style={[styles.option, current && styles.current]}
    >
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text variant="bodyStrong" style={styles.name} numberOfLines={2}>
            {title}
          </Text>
          <OriginBadges tier={option.tier} edition={option.edition} characterEdition={characterEdition} />
        </View>
        {current ? <CurrentMark /> : null}
        {matchesSheet ? <MatchMark /> : null}
      </View>
      <Icon name="chevron-right" color={colors.textMuted} size={18} />
    </PressableScale>
  );
});

/** The "Other: create an option" card, and its "create “X”" variant. */
export function CreateCard({ title, body, onPress }: { title: string; body?: string; onPress: () => void }) {
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={0.985}
      accessibilityRole="button"
      accessibilityLabel={[title, body].filter(Boolean).join(', ')}
      style={[styles.card, styles.create]}
    >
      <View style={styles.plus}>
        <Icon name="plus" color={colors.accent} size={20} />
      </View>
      <View style={styles.body}>
        <Text variant="bodyStrong" color="accent">
          {title}
        </Text>
        {body ? (
          <Text variant="small" color="textMuted">
            {body}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  current: { borderColor: colors.accent },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    minHeight: hitTarget,
    paddingHorizontal: spacing.md,
  },
  flipped: { transform: [{ rotate: '180deg' }] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: hitTarget,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  create: { borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: colors.background },
  body: { flex: 1, gap: spacing.xxs },
  titleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  name: { flexShrink: 1 },
  currentLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  plus: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
