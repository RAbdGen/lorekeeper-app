import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  ChooseBar,
  CustomOriginDetail,
  DigestCard,
  FactCard,
  IndexEntryDetail,
  Markup,
  OriginBadges,
  OriginMissing,
  SrdFooter,
  detailStyles,
  intParam,
  stringParam,
  usePickFlow,
} from '@/components/origins';
import { Badge } from '@/components/spells';
import { Text } from '@/components/ui';
import { FeatureDrawer } from '@/components/wiki';
import type { OfficialIndexEntry } from '@/data/officialIndex';
import type { Subclass } from '@/data/origins';
import { customOriginName, type CustomOrigin } from '@/db';
import {
  findCustom,
  findDigest,
  findIndexSubclass,
  findSubclass,
  localized,
  otherLocale,
  subclassCategory,
  subclassFeaturesAt,
  subclassFeaturesByLevel,
  type OriginLookup,
} from '@/features/origins';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useClassName } from '@/hooks/useClassName';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';
import { isClassId } from '@/rules';
import { colors, radii, spacing } from '@/theme';

type Params = {
  ref?: string | string[];
  requestId?: string | string[];
  depth?: string | string[];
  /** Class level of the character, when known: features gained so far are marked. */
  level?: string | string[];
};

/**
 * Detail of a subclass: category, description, then its features grouped by class level, those already
 * gained at the character's class level marked. "Choose" when a form waits for the answer.
 */
export default function SubclassDetailScreen() {
  const params = useLocalSearchParams<Params>();
  const ref = stringParam(params.ref) ?? '';
  const { lookup, status } = useOriginLookup();
  const srd = findSubclass(lookup.catalog, ref);
  const index = srd ? null : findIndexSubclass(lookup.catalog, ref);
  const custom = srd || index ? null : findCustom(lookup, ref);
  if (srd) return <SrdSubclass subclass={srd} lookup={lookup} params={params} />;
  if (index) return <IndexSubclass entry={index} lookup={lookup} params={params} />;
  if (custom?.kind === 'subclass') return <CustomSubclass origin={custom} params={params} />;
  return <OriginMissing loading={status === 'loading'} />;
}

function SrdSubclass({ subclass, lookup, params }: { subclass: Subclass; lookup: OriginLookup; params: Params }) {
  const { t } = useT();
  const { locale } = useLocale();
  const bottom = useBottomInset(spacing.xxl);
  const { pickMode, choose } = usePickFlow(stringParam(params.requestId), intParam(params.depth, 1));
  const level = intParam(params.level, 0);
  const name = localized(subclass.name, locale);
  const otherName = localized(subclass.name, otherLocale(locale));
  const groups = useMemo(() => subclassFeaturesByLevel(subclass), [subclass]);
  const gained = level > 0 ? subclassFeaturesAt(subclass, level).gained.length : 0;
  const ref = `srd:${subclass.edition}:${subclass.id}`;
  const className = t(`class.${subclass.classId}`);
  const digest = findDigest(lookup.catalog, 'subclass', ref);

  const facts = [{ label: t('origins.detail.levelFact'), value: t('origins.detail.gainedAt', { level: subclass.firstLevel }) }];
  if (level > 0) {
    facts.push({
      label: t('origins.detail.classLevel', { class: className, level }),
      value:
        level < subclass.firstLevel
          ? t('origins.detail.notYet', { level: subclass.firstLevel })
          : gained === 1
            ? t('origins.detail.gainedCount.one')
            : t('origins.detail.gainedCount.many', { count: gained }),
    });
  }

  return (
    <View style={detailStyles.screen}>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView
        style={detailStyles.screen}
        contentContainerStyle={[detailStyles.content, { paddingBottom: pickMode ? spacing.xl : bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={detailStyles.titleBlock}>
          <Text variant="display" accessibilityRole="header" selectable>
            {name}
          </Text>
          {otherName !== name ? (
            <Text variant="subtitle" color="textMuted" selectable>
              {otherName}
            </Text>
          ) : null}
          <Text variant="bodyStrong" color="accent">
            {localized(subclass.category, locale)}
          </Text>
          {subclass.tagline ? (
            <Text variant="body" color="textMuted" style={detailStyles.note}>
              {localized(subclass.tagline, locale)}
            </Text>
          ) : null}
          <OriginBadges tier="srd" edition={subclass.edition} mode="always" />
        </View>

        {digest ? <DigestCard digest={digest} locale={locale} /> : null}

        <FactCard rows={facts} />

        <Markup text={localized(subclass.description, locale)} />

        {groups.map((group) => {
          const isGained = level > 0 && group.level <= level;
          return (
            <View key={group.level} style={styles.level}>
              <View style={styles.levelHead}>
                <View style={[styles.levelSeal, isGained && styles.levelSealOn]}>
                  <Text variant="label" color={isGained ? 'onAccent' : 'textMuted'}>
                    {group.level}
                  </Text>
                </View>
                <Text variant="headline" color={isGained ? 'accent' : 'text'} style={styles.flex} accessibilityRole="header">
                  {t('origins.detail.levelHeader', { level: group.level })}
                </Text>
                {level > 0 ? (
                  <Badge
                    label={isGained ? t('origins.detail.gained') : t('origins.detail.upcoming')}
                    tone={isGained ? 'accent' : 'neutral'}
                  />
                ) : null}
              </View>
              {group.features.map((feature) => (
                <FeatureDrawer key={feature.id} title={localized(feature.name, locale)}>
                  <Markup text={localized(feature.text, locale)} />
                </FeatureDrawer>
              ))}
            </View>
          );
        })}

        <SrdFooter edition={subclass.edition} />
      </ScrollView>
      {pickMode ? (
        <ChooseBar label={t('origins.detail.chooseNamed', { name })} onPress={() => choose({ kind: 'subclass', ref, label: name })} />
      ) : null}
    </View>
  );
}

function IndexSubclass({ entry, lookup, params }: { entry: OfficialIndexEntry; lookup: OriginLookup; params: Params }) {
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const { pickMode, choose } = usePickFlow(stringParam(params.requestId), intParam(params.depth, 1));
  const ref = `srd:${entry.edition}:${entry.id}`;
  const name = localized(entry.name, locale);
  // The category as the SRD titles it for that class and edition ("Primal Path"), else the class.
  const category = entry.classId ? subclassCategory(lookup.catalog, entry.classId, entry.edition, locale) : null;
  return (
    <IndexEntryDetail
      entry={entry}
      digest={findDigest(lookup.catalog, 'subclass', ref)}
      subtitle={category ?? (entry.classId && isClassId(entry.classId) ? classLabel(entry.classId) : null)}
      chooseLabel={pickMode ? t('origins.detail.chooseNamed', { name }) : null}
      onChoose={pickMode ? () => choose({ kind: 'subclass', ref, label: name }) : undefined}
    />
  );
}

function CustomSubclass({ origin, params }: { origin: CustomOrigin; params: Params }) {
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const { pickMode, choose } = usePickFlow(stringParam(params.requestId), intParam(params.depth, 1));
  const name = customOriginName(origin, locale);
  return (
    <CustomOriginDetail
      origin={origin}
      subtitle={origin.classId ? t('origins.customForm.subclassOf', { class: classLabel(origin.classId) }) : null}
      chooseLabel={pickMode ? t('origins.detail.chooseNamed', { name }) : null}
      onChoose={pickMode ? () => choose({ kind: 'subclass', ref: origin.ref, label: name }) : undefined}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  level: {
    gap: spacing.md,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
  },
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
  levelSealOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
