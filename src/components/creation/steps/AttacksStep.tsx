import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/spells';
import { Text } from '@/components/ui';
import { packageWeapons, toggled } from '@/features/creation';
import { localized } from '@/features/origins';
import { sortByLabel, useLocale, useT } from '@/i18n';
import { weaponsOf } from '@/rules';
import { spacing } from '@/theme';
import { Heading, Intro } from './parts';
import type { StepProps } from './types';

const CATEGORIES = ['simple', 'martial'] as const;

/** The weapons of the character: each becomes an attack of the sheet. Those of the packages are there already. */
export function AttacksStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const weapons = weaponsOf(ctx.edition);
  const given = packageWeapons(ctx);
  const nameOf = (id: string) => localized(weapons.find((w) => w.id === id)?.name, locale);
  return (
    <>
      <Intro text={t('creation.guide.attacks.intro')} />
      {given.length > 0 ? (
        <Text variant="small" color="accent">
          {t('creation.guide.attacks.given', { list: given.map(nameOf).join(', ') })}
        </Text>
      ) : null}
      {CATEGORIES.map((category) => (
        <View key={category} style={styles.list}>
          <Heading>{t(`creation.guide.attacks.${category}`)}</Heading>
          <View style={styles.chips}>
            {sortByLabel(weapons.filter((w) => w.category === category && !given.includes(w.id)), (w) => localized(w.name, locale), locale).map((w) => (
              <Chip
                key={w.id}
                label={`${localized(w.name, locale)} · ${w.damage.dice}`}
                selected={ctx.choices.weapons.includes(w.id)}
                onPress={() => update((c) => ({ ...c, weapons: toggled(c.weapons, w.id, MAX_WEAPONS) }))}
              />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

const MAX_WEAPONS = 12;

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
