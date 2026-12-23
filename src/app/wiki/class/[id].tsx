import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  DetailSection,
  FactCard,
  Markup,
  OriginBadges,
  OriginCard,
  OriginMissing,
  SrdFooter,
  TraitBlock,
  detailStyles,
  openOriginDetail,
  stringParam,
  useSummaryLines,
} from '@/components/origins';
import { Text } from '@/components/ui';
import { FeatureDrawer, useAbilityList } from '@/components/wiki';
import { loadSrdClass, type SrdClass } from '@/data/classes';
import { filterOriginEntries, localized, otherLocale, subclassEntries, type OriginEntry } from '@/features/origins';
import { classFeaturesByLevel } from '@/features/wiki';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useGrimoireEdition } from '@/hooks/useGrimoireEdition';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';
import { isSrdClassId } from '@/rules';
import { colors, radii, spacing } from '@/theme';

/** Wiki: one SRD class (2024): key figures, subclasses, then its features level by level. */
export default function WikiClassScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = stringParam(params.id);
  if (!id || !isSrdClassId(id)) return <OriginMissing loading={false} />;
  return <ClassPage classId={id} />;
}

function ClassPage({ classId }: { classId: SrdClass['id'] }) {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const guard = useNavigationGuard();
  const bottom = useBottomInset(spacing.xxl);
  const abilities = useAbilityList();
  const summaryLines = useSummaryLines();
  const { lookup } = useOriginLookup();
  const [edition] = useGrimoireEdition();
  const cls = useMemo(() => loadSrdClass(classId), [classId]);
  const groups = useMemo(() => classFeaturesByLevel(cls), [cls]);
  const name = localized(cls.name, locale);
  const otherName = localized(cls.name, otherLocale(locale));

  // The subclasses of the chosen edition (both: 2024 first, then 2014), SRD then the index's then the user's own.
  const subclasses = useMemo(
    () => filterOriginEntries(subclassEntries(lookup, classId, locale), { edition: edition === '2014' ? '2014' : '2024', includeOtherEdition: edition === 'both', query: '' }),
    [lookup, classId, locale, edition],
  );
  const openSubclass = (entry: OriginEntry) => guard(() => openOriginDetail(router, 'subclass', { ref: entry.ref }));

  const skills =
    cls.skills.from.length >= 18
      ? t('wiki.class.skillsAny', { count: cls.skills.count })
      : t('wiki.class.skillsFrom', { count: cls.skills.count, list: cls.skills.from.map((s) => t(`skill.${s}`)).join(', ') });
  const facts = [
    { label: t('wiki.class.hitDie'), value: `d${cls.hitDie}` },
    { label: t('wiki.class.primaryAbility'), value: abilities(cls.primaryAbility) },
    { label: t('wiki.class.savingThrows'), value: cls.savingThrows.map((a) => t(`ability.${a}.name`)).join(', ') },
    { label: t('wiki.class.skills'), value: skills },
    { label: t('wiki.class.weapons'), value: localized(cls.weapons.text, locale) },
    { label: t('wiki.class.armor'), value: localized(cls.armor.text, locale) },
    ...(cls.tools ? [{ label: t('wiki.class.tools'), value: localized(cls.tools.text, locale) }] : []),
    {
      label: t('wiki.class.spellcasting'),
      value: cls.spellcasting.ability ? t(`ability.${cls.spellcasting.ability}.name`) : t('wiki.class.noSpellcasting'),
    },
    { label: t('wiki.class.subclass'), value: t('wiki.class.subclassAt', { level: cls.subclassLevel }) },
  ];

  return (
    <ScrollView
      style={detailStyles.screen}
      contentContainerStyle={[detailStyles.content, { paddingBottom: bottom }]}
      showsVerticalScrollIndicator={false}
    >
      <Stack.Screen options={{ title: '' }} />
      <View style={detailStyles.titleBlock}>
        <Text variant="display" accessibilityRole="header" selectable>
          {name}
        </Text>
        {otherName !== name ? (
          <Text variant="subtitle" color="textMuted" selectable>
            {otherName}
          </Text>
        ) : null}
        <OriginBadges tier="srd" edition="2024" mode="always" />
      </View>

      <FactCard rows={facts} />
      <Markup text={localized(cls.intro, locale)} />

      {subclasses.length > 0 ? (
        <DetailSection title={t('wiki.class.subclasses')}>
          <View style={detailStyles.stack}>
            {subclasses.map((entry) => (
              <OriginCard key={entry.ref} entry={entry} characterEdition="2024" current={false} lines={summaryLines(entry)} onPress={openSubclass} />
            ))}
          </View>
        </DetailSection>
      ) : null}

      <DetailSection title={t('wiki.class.features')}>
        {groups.map((group) => (
          <View key={group.level} style={styles.level}>
            <View style={styles.levelHead}>
              <View style={styles.levelSeal}>
                <Text variant="label" color="textMuted">
                  {group.level}
                </Text>
              </View>
              <Text variant="headline" style={styles.flex} accessibilityRole="header">
                {t('origins.detail.levelHeader', { level: group.level })}
              </Text>
              <Text variant="caption" color="textMuted">
                {t('wiki.class.proficiencyBonus', { bonus: group.proficiencyBonus })}
              </Text>
            </View>
            {group.features.map(({ feature, note, repeat }) => {
              const label = note ? `${localized(feature.name, locale)} (${localized(note, locale)})` : localized(feature.name, locale);
              if (repeat) {
                const first = groups.find((g) => g.features.some((f) => f.feature.id === feature.id && !f.repeat));
                return (
                  <View key={feature.id} style={detailStyles.stack}>
                    <Text variant="bodyStrong" selectable>
                      {label}
                    </Text>
                    {first ? (
                      <Text variant="small" color="textMuted">
                        {t('wiki.class.seeLevel', { level: first.level })}
                      </Text>
                    ) : null}
                  </View>
                );
              }
              return (
                <FeatureDrawer key={feature.id} title={label}>
                  <Markup text={localized(feature.text, locale)} />
                  {feature.options?.list.map((option) => (
                    <TraitBlock key={option.id} name={localized(option.name, locale)} text={localized(option.text, locale)} />
                  ))}
                </FeatureDrawer>
              );
            })}
            {group.subclassFeature ? (
              <Text variant="small" color="accent">
                {t('wiki.class.subclassFeature')}
              </Text>
            ) : null}
          </View>
        ))}
      </DetailSection>

      <SrdFooter edition="2024" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  level: { gap: spacing.md, paddingTop: spacing.md },
  levelHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  levelSeal: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
