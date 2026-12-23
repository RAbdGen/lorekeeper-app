import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/components/spells';
import { Icon, PressableScale, Text } from '@/components/ui';
import type { CharacterClass, CharacterSummary } from '@/db';
import { useClassName } from '@/hooks/useClassName';
import { useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';

/** "Wizard 3 · Fighter 1", or the "no class" label. */
export function useClassLine(): (classes: readonly CharacterClass[]) => string {
  const { t } = useT();
  const classLabel = useClassName();
  return (classes) =>
    classes.length === 0 ? t('characters.noClass') : classes.map((c) => `${classLabel(c.classId)} ${c.level}`).join(' · ');
}

interface CharacterCardProps {
  character: CharacterSummary;
  /** Species from the catalog in the current language; default: the stored text. */
  speciesLabel?: string;
  onPress: (character: CharacterSummary) => void;
  onPlay: (character: CharacterSummary) => void;
}

/** One character of the list: name, species, classes and levels, edition badge, Hit Points. */
export const CharacterCard = memo(function CharacterCard({ character, speciesLabel, onPress, onPlay }: CharacterCardProps) {
  const { t } = useT();
  const classLine = useClassLine();
  const hpRatio = character.hpMax > 0 ? Math.min(1, character.hpCurrent / character.hpMax) : 0;
  const subtitle = [speciesLabel ?? character.species, classLine(character.classes)].filter((s) => s !== '').join(' · ');

  return (
    <View style={styles.card}>
      <PressableScale
        onPress={() => onPress(character)}
        pressedScale={0.985}
        accessibilityRole="button"
        accessibilityHint={t('characters.openLabel')}
        style={styles.open}
      >
        <View style={styles.levelSeal}>
          <Text variant="caption" color="textMuted">
            {t('characters.levelShort', { level: character.level })}
          </Text>
        </View>
        <View style={styles.body}>
          <View style={styles.titleLine}>
            <Text variant="item" numberOfLines={1} style={styles.name}>
              {character.name}
            </Text>
            {character.edition === '2014' ? <Badge label={t('edition.badge2014')} /> : null}
          </View>
          <Text variant="small" color="textMuted" numberOfLines={2}>
            {subtitle}
          </Text>
          <View style={styles.hpLine}>
            <View style={styles.hpTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={[styles.hpFill, { width: `${hpRatio * 100}%` }]} />
            </View>
            <Text variant="label" color="text">
              {t('characters.hp', { current: character.hpCurrent, max: character.hpMax })}
            </Text>
          </View>
        </View>
      </PressableScale>
      <PressableScale
        onPress={() => onPlay(character)}
        accessibilityRole="button"
        accessibilityLabel={`${t('play.open')}, ${character.name}`}
        style={styles.play}
      >
        <Icon name="sparkle" color={colors.accent} size={22} />
        <Text variant="caption" color="accent">
          {t('play.open')}
        </Text>
      </PressableScale>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, paddingRight: spacing.sm },
  play: { minWidth: 56, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: spacing.xxs, paddingRight: spacing.sm },
  levelSeal: {
    width: 52,
    height: 52,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: spacing.xs },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flexShrink: 1 },
  hpLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xxs },
  hpTrack: {
    flex: 1,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  hpFill: { height: 4, borderRadius: radii.pill, backgroundColor: colors.accent },
});
