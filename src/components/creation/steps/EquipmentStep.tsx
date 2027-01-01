import { StyleSheet, View } from 'react-native';

import { OptionChoice } from '@/components/origins';
import { Text } from '@/components/ui';
import { backgroundPackages, chooseEquipment, classPackages, itemLine, type EquipmentChoice, type StartingPackage } from '@/features/creation';
import { findBackground } from '@/features/origins';
import { useLocale, useT } from '@/i18n';
import { spacing } from '@/theme';
import { Heading, Intro } from './parts';
import type { StepProps } from './types';

/** The starting equipment: one package for the class and one for the background, each with its items and gold. */
export function EquipmentStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const { background } = ctx.choices;
  const customBackground = background !== null && findBackground(ctx.lookup.catalog, background.ref) === null;
  const sections: { slot: keyof EquipmentChoice; title: string; packages: StartingPackage[] }[] = [
    { slot: 'class', title: t('creation.guide.equipment.classTitle'), packages: classPackages(ctx) },
    { slot: 'background', title: t('creation.guide.equipment.backgroundTitle'), packages: backgroundPackages(ctx) },
  ];
  return (
    <>
      <Intro text={t('creation.guide.equipment.intro')} />
      {sections.map(({ slot, title, packages }) => (
        <View key={slot} style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={title}>
          <Heading>{title}</Heading>
          {slot === 'background' && customBackground ? (
            <Text variant="small" color="textMuted">
              {t('creation.guide.equipment.customBackground')}
            </Text>
          ) : null}
          {slot === 'class' && packages.length === 0 ? (
            <Text variant="small" color="textMuted">
              {t('creation.guide.equipment.customClass')}
            </Text>
          ) : null}
          {packages.map((p) => {
            const id = p.id.toUpperCase();
            return (
              <OptionChoice
                key={p.id}
                title={p.items.length === 0 && p.gold > 0 ? t('creation.guide.equipment.goldOnly', { gold: p.gold }) : t('creation.guide.equipment.package', { id })}
                selected={ctx.choices.equipment[slot] === p.id}
                onPress={() => update((c) => chooseEquipment(c, slot, p.id))}
              >
                {p.items.map((item) => (
                  <Text key={`${item.name.en}-${item.detail?.en ?? ''}`} variant="small">
                    {itemLine(item, locale)}
                  </Text>
                ))}
                {p.items.length === 0 && p.gold === 0 ? (
                  <Text variant="small" color="textMuted">
                    {t('creation.guide.equipment.noItems')}
                  </Text>
                ) : p.items.length > 0 ? (
                  <Text variant="small" color="textMuted">
                    {t('creation.guide.equipment.gold', { gold: p.gold })}
                  </Text>
                ) : null}
              </OptionChoice>
            );
          })}
        </View>
      ))}
      <Text variant="caption" color="textMuted">
        {t('creation.guide.equipment.saved')}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
});
