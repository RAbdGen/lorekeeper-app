import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  DetailSection,
  EditLink,
  FactCard,
  Markup,
  OriginBadges,
  OriginCard,
  OriginMissing,
  SrdFooter,
  TraitBlock,
  UserText,
  detailStyles,
  openClassForm,
  openCustomForm,
  openOriginDetail,
  stringParam,
  useSummaryLines,
} from '@/components/origins';
import { Button, Text } from '@/components/ui';
import { FeatureDrawer, useAbilityList } from '@/components/wiki';
import { loadSrdClass, type SrdClass } from '@/data/classes';
import { loadSrd51Class } from '@/data/classes51';
import type { OriginEdition } from '@/data/origins';
import { customOriginName, type CustomClass } from '@/db';
import { filterOriginEntries, localized, otherLocale, subclassEntries, withoutNonSrd, type OriginEntry } from '@/features/origins';
import { classFeaturesByLevel } from '@/features/wiki';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomClasses } from '@/hooks/useClassName';
import { useGrimoireEdition } from '@/hooks/useGrimoireEdition';
import { useHideNonSrd } from '@/hooks/useHideNonSrd';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { bulletList, useLocale, useT } from '@/i18n';
import { SKILL_IDS, isCustomClassId, isSrdClassId, proficiencyBonus, type Ability, type ClassId, type SkillId } from '@/rules';
import { colors, radii, spacing } from '@/theme';

/** Wiki: one class, of the SRD (`edition`, by default the one of the grimoire) or of the user: key figures, subclasses, then its features level by level. */
export default function WikiClassScreen() {
  const params = useLocalSearchParams<{ id?: string | string[]; edition?: string | string[] }>();
  const id = stringParam(params.id);
  const [chosen] = useGrimoireEdition();
  const classes = useCustomClasses();
  if (id && isSrdClassId(id)) return <ClassPage classId={id} edition={(stringParam(params.edition) ?? chosen) === '2014' ? '2014' : '2024'} />;
  const custom = id && isCustomClassId(id) ? classes.get(id) : undefined;
  return custom ? <CustomClassPage cls={custom} /> : <OriginMissing loading={false} />;
}

/** "Choose 2 from: Arcana, History", or any skill. */
function useSkillsText(): (count: number, from: readonly SkillId[]) => string {
  const { t } = useT();
  const { locale } = useLocale();
  return (count, from) =>
    from.length === 0 || from.length >= SKILL_IDS.length
      ? t('wiki.class.skillsAny', { count })
      : t('wiki.class.skillsFrom', { count, list: bulletList(from.map((s) => t(`skill.${s}`)).sort((a, b) => a.localeCompare(b, locale))) });
}

/** The subclasses of `only`, or of the chosen edition (both: 2024 first, then 2014), SRD then the index's then the user's own. */
function useSubclasses(classId: ClassId, only?: OriginEdition): OriginEntry[] {
  const { locale } = useLocale();
  const { lookup } = useOriginLookup();
  const [chosen] = useGrimoireEdition();
  const edition = only ?? chosen;
  const [hideNonSrd] = useHideNonSrd();
  return useMemo(
    () => filterOriginEntries(hideNonSrd ? withoutNonSrd(subclassEntries(lookup, classId, locale), []) : subclassEntries(lookup, classId, locale), { edition: edition === '2014' ? '2014' : '2024', includeOtherEdition: edition === 'both', query: '' }),
    [lookup, classId, locale, edition, hideNonSrd],
  );
}

function SubclassCards({ entries, edition = '2024' }: { entries: readonly OriginEntry[]; edition?: OriginEdition }) {
  const router = useRouter();
  const guard = useNavigationGuard();
  const summaryLines = useSummaryLines();
  return (
    <View style={detailStyles.stack}>
      {entries.map((entry) => (
        <OriginCard
          key={entry.ref}
          entry={entry}
          characterEdition={edition}
          current={false}
          lines={summaryLines(entry)}
          onPress={() => guard(() => openOriginDetail(router, 'subclass', { ref: entry.ref }))}
        />
      ))}
    </View>
  );
}

function LevelHead({ level }: { level: number }) {
  const { t } = useT();
  return (
    <View style={styles.levelHead}>
      <View style={styles.levelSeal}>
        <Text variant="label" color="textMuted">
          {level}
        </Text>
      </View>
      <Text variant="headline" style={styles.flex} accessibilityRole="header">
        {t('origins.detail.levelHeader', { level })}
      </Text>
      <Text variant="caption" color="textMuted">
        {t('wiki.class.proficiencyBonus', { bonus: proficiencyBonus(level) })}
      </Text>
    </View>
  );
}

/** A class of the user, in the format of the SRD ones, with its edit form and a way to give it subclasses. */
function CustomClassPage({ cls }: { cls: CustomClass }) {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const guard = useNavigationGuard();
  const bottom = useBottomInset(spacing.xxl);
  const skillsText = useSkillsText();
  const subclasses = useSubclasses(cls.classId);
  const name = customOriginName(cls, locale);
  const otherName = customOriginName(cls, otherLocale(locale));
  const description = localized(cls.description, locale);
  const levels = [...new Set(cls.features.map((f) => f.level))];
  const { ability, progression, slots } = cls.spellcasting;
  const { unarmoredDefense: defense, resource } = cls;
  const abilityNames = (list: readonly Ability[]) => bulletList(list.map((a) => t(`ability.${a}.name`))).trim();
  const facts = [
    { label: t('wiki.class.hitDie'), value: `d${cls.hitDie}` },
    { label: t('wiki.class.primaryAbility'), value: abilityNames(cls.primaryAbilities) },
    { label: t('wiki.class.savingThrows'), value: abilityNames(cls.savingThrows) },
    { label: t('wiki.class.skills'), value: cls.skills.count > 0 ? skillsText(cls.skills.count, cls.skills.from) : '' },
    { label: t('wiki.class.weapons'), value: cls.weapons },
    { label: t('wiki.class.armor'), value: cls.armor },
    { label: t('wiki.class.tools'), value: cls.tools },
    { label: t('customClass.unarmored'), value: defense ? [defense.base, ...defense.abilities.map((a) => t(`ability.${a}.name`))].join(' + ') : '' },
    {
      label: t('customClass.resource'),
      value: resource
        ? [
            localized(resource.name, locale) || localized(resource.name, otherLocale(locale)),
            t(resource.perLevel ? 'customClass.resourcePerLevelOf' : 'customClass.resourceFixedOf', { amount: resource.amount }),
            t('origins.detail.levelHeader', { level: resource.level }),
          ].join(' · ')
        : '',
    },
    {
      label: t('wiki.class.spellcasting'),
      value: ability ? `${t(`ability.${ability}.name`)} · ${t(slots ? 'customClass.slotsOwnOf' : `customClass.progression.${progression}`)}` : t('wiki.class.noSpellcasting'),
    },
    { label: t('wiki.class.subclass'), value: t('wiki.class.subclassAt', { level: cls.subclassLevel }) },
  ].filter((fact) => fact.value !== '');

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
        <OriginBadges tier="custom" edition={null} />
        {/* Depth 2: deleting the class closes this page as well. */}
        <EditLink onPress={() => guard(() => openClassForm(router, { id: cls.id, depth: 2 }))} />
      </View>

      <FactCard rows={facts} />
      {description !== '' ? <UserText text={description} /> : null}

      <DetailSection title={t('wiki.class.subclasses')}>
        {subclasses.length > 0 ? (
          <SubclassCards entries={subclasses} />
        ) : (
          <Text variant="body" color="textMuted">
            {t('customClass.noSubclass')}
          </Text>
        )}
        <View style={styles.start}>
          <Button
            label={t('customClass.createSubclass')}
            icon="plus"
            compact
            onPress={() => guard(() => openCustomForm(router, { kind: 'subclass', classId: cls.classId }))}
          />
        </View>
      </DetailSection>

      {levels.length > 0 ? (
        <DetailSection title={t('wiki.class.features')}>
          {levels.map((level) => (
            <View key={level} style={styles.level}>
              <LevelHead level={level} />
              {cls.features
                .filter((f) => f.level === level)
                .map((f) => (
                  <FeatureDrawer key={f.id} title={localized(f.name, locale)}>
                    <UserText text={localized(f.description, locale)} />
                  </FeatureDrawer>
                ))}
            </View>
          ))}
        </DetailSection>
      ) : null}
    </ScrollView>
  );
}

function ClassPage({ classId, edition }: { classId: SrdClass['id']; edition: OriginEdition }) {
  const { t } = useT();
  const { locale } = useLocale();
  const bottom = useBottomInset(spacing.xxl);
  const abilities = useAbilityList();
  const skillsText = useSkillsText();
  const subclasses = useSubclasses(classId, edition);
  // The SRD 5.1 has neither a primary ability nor an introduction.
  const srd2024 = edition === '2024' ? loadSrdClass(classId) : null;
  const cls = srd2024 ?? loadSrd51Class(classId);
  const groups = useMemo(() => classFeaturesByLevel(cls), [cls]);
  const name = localized(cls.name, locale);
  const otherName = localized(cls.name, otherLocale(locale));

  const facts = [
    { label: t('wiki.class.hitDie'), value: `d${cls.hitDie}` },
    ...(srd2024 ? [{ label: t('wiki.class.primaryAbility'), value: abilities(srd2024.primaryAbility) }] : []),
    { label: t('wiki.class.savingThrows'), value: bulletList(cls.savingThrows.map((a) => t(`ability.${a}.name`))).trim() },
    { label: t('wiki.class.skills'), value: skillsText(cls.skills.count, cls.skills.from) },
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
        <OriginBadges tier="srd" edition={edition} mode="always" />
      </View>

      <FactCard rows={facts} />
      {srd2024 ? <Markup text={localized(srd2024.intro, locale)} /> : null}

      {subclasses.length > 0 ? (
        <DetailSection title={t('wiki.class.subclasses')}>
          <SubclassCards entries={subclasses} edition={edition} />
        </DetailSection>
      ) : null}

      <DetailSection title={t('wiki.class.features')}>
        {groups.map((group) => (
          <View key={group.level} style={styles.level}>
            <LevelHead level={group.level} />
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

      <SrdFooter edition={edition} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  start: { flexDirection: 'row' },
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
