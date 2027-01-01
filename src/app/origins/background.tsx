import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';

import {
  ChooseBar,
  CustomOriginDetail,
  DetailSection,
  DigestCard,
  IndexEntryDetail,
  OriginBadges,
  OriginMissing,
  SrdFooter,
  TraitBlock,
  Markup,
  detailStyles,
  intParam,
  stringParam,
  usePickFlow,
} from '@/components/origins';
import { Text } from '@/components/ui';
import type { OfficialIndexEntry } from '@/data/officialIndex';
import type { Background } from '@/data/origins';
import { customOriginName, type CustomOrigin } from '@/db';
import { findBackground, findCustom, findDigest, findIndexBackground, findOriginFeat, localized, otherLocale, type OriginLookup } from '@/features/origins';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { bulletList, useLocale, useT } from '@/i18n';
import { spacing } from '@/theme';

type Params = {
  ref?: string | string[];
  requestId?: string | string[];
  depth?: string | string[];
};

/**
 * Detail of a background. 2024: the three abilities it lets you raise, its Origin feat (full text), skills,
 * tool and equipment. 2014: description, skills, languages, equipment, feature and suggested
 * characteristics. "Choose" when a form waits for the answer.
 */
export default function BackgroundDetailScreen() {
  const params = useLocalSearchParams<Params>();
  const ref = stringParam(params.ref) ?? '';
  const { lookup, status } = useOriginLookup();
  const srd = findBackground(lookup.catalog, ref);
  const index = srd ? null : findIndexBackground(lookup.catalog, ref);
  const custom = srd || index ? null : findCustom(lookup, ref);
  if (srd) return <SrdBackground background={srd} lookup={lookup} params={params} />;
  if (index) return <IndexBackground entry={index} lookup={lookup} params={params} />;
  if (custom?.kind === 'background') return <CustomBackground origin={custom} params={params} />;
  return <OriginMissing loading={status === 'loading'} />;
}

function SrdBackground({ background, lookup, params }: { background: Background; lookup: OriginLookup; params: Params }) {
  const { t } = useT();
  const { locale } = useLocale();
  const bottom = useBottomInset(spacing.xxl);
  const { pickMode, choose } = usePickFlow(stringParam(params.requestId), intParam(params.depth, 1));
  const name = localized(background.name, locale);
  const otherName = localized(background.name, otherLocale(locale));
  const feat = background.feat ? findOriginFeat(lookup.catalog, background.edition, background.feat.id) : null;
  const featName = feat ? localized(feat.name, locale) : null;
  const featTitle =
    featName && background.feat?.variant
      ? t('origins.detail.featVariant', { feat: featName, list: t(`class.${background.feat.variant}`) })
      : featName;
  const ref = `srd:${background.edition}:${background.id}`;
  const digest = findDigest(lookup.catalog, 'background', ref);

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
          <OriginBadges tier="srd" edition={background.edition} mode="always" />
        </View>

        {digest ? <DigestCard digest={digest} locale={locale} /> : null}

        {background.description ? <Markup text={localized(background.description, locale)} /> : null}

        {background.abilityOptions.length > 0 ? (
          <DetailSection title={t('origins.detail.abilityOptions')}>
            <Text variant="bodyStrong">{bulletList(background.abilityOptions.map((a) => t(`ability.${a}.name`))).trim()}</Text>
            <Text variant="small" color="textMuted">
              {t('origins.detail.abilityOptionsHint')}
            </Text>
          </DetailSection>
        ) : null}

        {feat && featTitle ? (
          <DetailSection title={t('origins.detail.originFeat')}>
            <TraitBlock name={featTitle} text={localized(feat.text, locale)} />
          </DetailSection>
        ) : null}

        <DetailSection title={t('origins.detail.skills')}>
          <Text variant="body">{bulletList(background.skills.map((s) => t(`skill.${s}`)).sort((a, b) => a.localeCompare(b, locale))).trim()}</Text>
        </DetailSection>

        {background.tools.length > 0 ? (
          <DetailSection title={t('origins.detail.tools')}>
            {background.tools.map((tool) => (
              <Text key={tool.name.en} variant="body">
                {localized(tool.name, locale)}
              </Text>
            ))}
          </DetailSection>
        ) : null}

        {background.languageChoices > 0 ? (
          <DetailSection title={t('proficiencyKind.language')}>
            <Text variant="body">
              {background.languageChoices === 1
                ? t('origins.detail.languages.one')
                : t('origins.detail.languages.many', { count: background.languageChoices })}
            </Text>
          </DetailSection>
        ) : null}

        <DetailSection title={t('origins.detail.equipment')}>
          <Markup text={localized(background.equipment, locale)} />
        </DetailSection>

        {background.feature ? (
          <DetailSection title={t('origins.detail.feature')}>
            <TraitBlock name={localized(background.feature.name, locale)} text={localized(background.feature.text, locale)} />
          </DetailSection>
        ) : null}

        {background.suggestions ? (
          <DetailSection title={t('origins.detail.suggestions')}>
            <Markup text={localized(background.suggestions, locale)} />
          </DetailSection>
        ) : null}

        <SrdFooter edition={background.edition} />
      </ScrollView>
      {pickMode ? (
        <ChooseBar
          label={t('origins.detail.chooseNamed', { name })}
          onPress={() => choose({ kind: 'background', ref, label: name })}
        />
      ) : null}
    </View>
  );
}

function IndexBackground({ entry, lookup, params }: { entry: OfficialIndexEntry; lookup: OriginLookup; params: Params }) {
  const { t } = useT();
  const { locale } = useLocale();
  const { pickMode, choose } = usePickFlow(stringParam(params.requestId), intParam(params.depth, 1));
  const ref = `srd:${entry.edition}:${entry.id}`;
  const name = localized(entry.name, locale);
  return (
    <IndexEntryDetail
      entry={entry}
      digest={findDigest(lookup.catalog, 'background', ref)}
      subtitle={t('origins.customForm.kind.background')}
      chooseLabel={pickMode ? t('origins.detail.chooseNamed', { name }) : null}
      onChoose={pickMode ? () => choose({ kind: 'background', ref, label: name }) : undefined}
    />
  );
}

function CustomBackground({ origin, params }: { origin: CustomOrigin; params: Params }) {
  const { t } = useT();
  const { locale } = useLocale();
  const { pickMode, choose } = usePickFlow(stringParam(params.requestId), intParam(params.depth, 1));
  const name = customOriginName(origin, locale);
  return (
    <CustomOriginDetail
      origin={origin}
      subtitle={t('origins.customForm.kind.background')}
      chooseLabel={pickMode ? t('origins.detail.chooseNamed', { name }) : null}
      onChoose={pickMode ? () => choose({ kind: 'background', ref: origin.ref, label: name }) : undefined}
    />
  );
}
