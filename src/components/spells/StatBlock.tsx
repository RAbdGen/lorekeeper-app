import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import type { DescriptionBlock, StatBlockAbility } from '@/features/spells';
import { useT } from '@/i18n';
import { colors, fontFamilies, radii, spacing } from '@/theme';

type StatBlockData = Extract<DescriptionBlock, { type: 'statblock' }>;

/** Summoned or animated creature of a spell, laid out like a compact stat block. */
export function StatBlock({ block }: { block: StatBlockData }) {
  return (
    <View style={styles.card}>
      <View style={styles.titleBlock}>
        <Text variant="headline" color="accent">
          {block.name}
        </Text>
        {block.subtitle ? (
          <Text variant="small" color="textMuted" style={styles.subtitle}>
            {block.subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.rule} />
      {block.lines.map((line, index) => {
        switch (line.kind) {
          case 'property':
            return (
              <Text key={index} variant="small" selectable>
                <Text variant="small" style={styles.label} color="accent">
                  {line.label}{' '}
                </Text>
                {line.value}
              </Text>
            );
          case 'abilities':
            return <Abilities key={index} abilities={line.abilities} />;
          case 'section':
            return (
              <View key={index} style={styles.section}>
                <Text variant="item" color="accent">
                  {line.title}
                </Text>
                <View style={styles.rule} />
              </View>
            );
          case 'entry':
            return (
              <Text key={index} variant="small" style={styles.entry} selectable>
                {line.name ? (
                  <Text variant="small" style={styles.entryName}>
                    {line.name}.{' '}
                  </Text>
                ) : null}
                {line.text}
              </Text>
            );
        }
      })}
    </View>
  );
}

function Abilities({ abilities }: { abilities: readonly StatBlockAbility[] }) {
  const { t } = useT();
  return (
    <View style={styles.abilities}>
      {abilities.map((ability) => (
        <View key={ability.label} style={styles.ability}>
          <Text variant="caption" color="textMuted" style={styles.abilityLabel}>
            {ability.label}
          </Text>
          <Text variant="bodyStrong">{ability.score}</Text>
          <Text variant="caption" color="textMuted">
            {t('spell.statMod')} {ability.mod}
          </Text>
          <Text variant="caption" color="textMuted">
            {t('spell.statSave')} {ability.save}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    backgroundColor: colors.surface,
  },
  titleBlock: { gap: spacing.xxs },
  subtitle: { fontFamily: fontFamilies.bodyItalic },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
  label: { fontFamily: fontFamilies.bodySemiBold },
  section: { gap: spacing.xs, marginTop: spacing.sm },
  entry: { lineHeight: 21 },
  entryName: { fontFamily: fontFamilies.bodySemiBold },
  abilities: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.xs },
  ability: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
  },
  abilityLabel: { fontFamily: fontFamilies.bodyMedium },
});
