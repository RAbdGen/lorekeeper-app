import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import {
  ChooseBar,
  CreateCard,
  CustomOriginDetail,
  CustomText,
  DetailSection,
  DigestCard,
  FactCard,
  FullTextSlot,
  GrantedSpells,
  Markup,
  EditLink,
  OfficialLine,
  OptionChoice,
  OriginBadges,
  OriginMissing,
  SrdFooter,
  detailStyles,
  intParam,
  openCustomForm,
  stringParam,
  useAbilityBonusText,
  usePickFlow,
  usePickRequests,
} from '@/components/origins';
import { Text } from '@/components/ui';
import { FeatureDrawer } from '@/components/wiki';
import type { OfficialIndexEntry } from '@/data/officialIndex';
import { bookName } from '@/data/officialBooks';
import type { Species, SpeciesOption } from '@/data/origins';
import { customOriginName, type CustomOrigin } from '@/db';
import { formatSpeedValue } from '@/features/characters';
import {
  findCustom,
  findDigest,
  findIndexSpecies,
  findSpecies,
  grantedSpells,
  indexOptionsOf,
  localized,
  otherLocale,
  speciesGrants,
  speciesWithOption,
  type OriginLookup,
} from '@/features/origins';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useHideNonSrd } from '@/hooks/useHideNonSrd';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';
import type { OriginDamageType } from '@/i18n/originCatalogs';
import { spacing } from '@/theme';

/**
 * Detail of a species (2024) or race (2014): facts, traits, options to choose (lineage, legacy, ancestry,
 * subrace, and the user's own ones), granted spells. With a waiting request (`requestId`), a "Choose"
 * bar hands the species and option back to the form; without, read-only (opened from a sheet).
 */
export default function SpeciesDetailScreen() {
  const params = useLocalSearchParams<{ ref?: string } & Params>();
  const ref = stringParam(params.ref) ?? '';
  const { lookup, status } = useOriginLookup();
  const srd = findSpecies(lookup.catalog, ref);
  const index = srd ? null : findIndexSpecies(lookup.catalog, ref);
  const custom = srd || index ? null : findCustom(lookup, ref);

  if (srd) return <SrdSpecies species={srd} lookup={lookup} params={params} />;
  if (index) return <IndexSpecies entry={index} lookup={lookup} params={params} />;
  if (custom?.kind === 'species') return <CustomSpecies origin={custom} lookup={lookup} params={params} />;
  return <OriginMissing loading={status === 'loading'} />;
}

type Params = {
  option?: string | string[];
  requestId?: string | string[];
  depth?: string | string[];
};

/** Option chosen on this screen; starts from the form's current one. A custom option created here becomes it. */
function useOptionChoice(params: Params, speciesRef: string) {
  const router = useRouter();
  const [option, setOption] = useState<string | null>(stringParam(params.option) ?? null);
  const request = usePickRequests();
  const guard = useNavigationGuard();
  const createOption = () =>
    guard(() => {
      const requestId = request((result) => {
        if (result.kind === 'species_option') setOption(result.ref);
      });
      openCustomForm(router, { kind: 'species_option', parentRef: speciesRef, requestId, depth: 1 });
    });
  const editOption = (origin: CustomOrigin) => guard(() => openCustomForm(router, { kind: origin.kind, id: origin.id, depth: 1 }));
  return { option, setOption, createOption, editOption };
}

/** The index options of a species, by name in `locale`. */
function sortedIndexOptions(lookup: OriginLookup, speciesRef: string, locale: 'en' | 'fr') {
  return indexOptionsOf(lookup.catalog, speciesRef).sort((a, b) =>
    localized(a.entry.name, locale).localeCompare(localized(b.entry.name, locale), locale),
  );
}

/** The same, without those the user hides, except the one chosen; all of them when the species has no other. */
function useIndexOptions(lookup: OriginLookup, speciesRef: string, chosen: string | null) {
  const { locale } = useLocale();
  const [hide] = useHideNonSrd();
  const all = sortedIndexOptions(lookup, speciesRef, locale);
  const others = (findSpecies(lookup.catalog, speciesRef)?.options.length ?? 0) + customOptionsOf(lookup, speciesRef).length;
  return hide && others > 0 ? all.filter((o) => o.ref === chosen) : all;
}

function customOptionsOf(lookup: OriginLookup, speciesRef: string): CustomOrigin[] {
  return [...lookup.customs.values()].filter((c) => c.kind === 'species_option' && c.parentRef === speciesRef);
}

function SrdSpecies({ species, lookup, params }: { species: Species; lookup: OriginLookup; params: Params }) {
  const { t } = useT();
  const { locale } = useLocale();
  const bonusText = useAbilityBonusText();
  const bottom = useBottomInset(spacing.xxl);
  const ref = `srd:${species.edition}:${species.id}`;
  const digest = findDigest(lookup.catalog, 'species', ref);
  const { pickMode, choose } = usePickFlow(stringParam(params.requestId), intParam(params.depth, 1));
  const { option, setOption, createOption, editOption } = useOptionChoice(params, ref);

  const customOptions = customOptionsOf(lookup, ref);
  const indexOptions = useIndexOptions(lookup, ref, option);
  const srdOption = species.options.find((o) => `${ref}/${o.id}` === option) ?? null;
  const indexOption = indexOptions.find((o) => o.ref === option) ?? null;
  const customOption = customOptions.find((c) => c.ref === option) ?? null;
  // The option may have been deleted since: only one that exists is handed back.
  const chosenRef = srdOption || indexOption ? option : (customOption?.ref ?? null);
  const optionName = srdOption
    ? localized(srdOption.name, locale)
    : indexOption
      ? localized(indexOption.entry.name, locale)
      : customOption
        ? customOriginName(customOption, locale)
        : null;
  const name = localized(species.name, locale);
  const otherName = localized(species.name, otherLocale(locale));
  const grants = speciesGrants(species, srdOption);
  const optionKind = species.options[0]?.kind ?? null;
  // A species without SRD options (Human) can still get one of the user's own.
  const optionsTitle = optionKind
    ? pickMode
      ? t(`origins.chooseOption.${optionKind}`)
      : t(`origins.optionKind.${optionKind}`)
    : t('origins.customForm.kind.species_option');
  const hasOptions = species.options.length > 0 || indexOptions.length > 0 || customOptions.length > 0 || pickMode;
  const toggle = (value: string) => setOption((current) => (current === value ? null : value));

  // 2014: the size text is the Size trait, shown with the others.
  const size =
    species.edition === '2014'
      ? species.sizes.map((value) => t(`origins.size.${value}`)).join(t('origins.sizeOr'))
      : localized(species.sizeText, locale);
  const facts = [
    { label: t('origins.detail.sizeFact'), value: size },
    { label: t('origins.detail.speedFact'), value: t('sheet.speedValue', { value: formatSpeedValue(grants.speedFt, locale) }) },
  ];
  const bonuses = bonusText(grants.abilityBonuses);
  if (bonuses) facts.push({ label: t('origins.detail.abilityFact'), value: bonuses });

  const optionsSection = hasOptions ? (
    <View style={detailStyles.stack}>
      <Text variant="bodyStrong" color="accent">
        {optionsTitle}
      </Text>
      {species.options.map((o) => (
        <SrdOptionCard
          key={o.id}
          species={species}
          lookup={lookup}
          option={o}
          selected={option === `${ref}/${o.id}`}
          onPress={pickMode ? () => toggle(`${ref}/${o.id}`) : undefined}
        />
      ))}
      {indexOptions.map((o) => (
        <IndexOptionCard key={o.ref} lookup={lookup} option={o} selected={option === o.ref} onPress={pickMode ? () => toggle(o.ref) : undefined} />
      ))}
      {customOptions.map((c) => (
        <OptionChoice
          key={c.ref}
          title={customOriginName(c, locale)}
          selected={option === c.ref}
          onPress={pickMode ? () => toggle(c.ref) : undefined}
          badges={{ tier: 'custom', edition: c.edition, mode: 'always' }}
          footer={pickMode ? <EditLink onPress={() => editOption(c)} accessibilityLabel={`${t('origins.detail.edit')} ${customOriginName(c, locale)}`} /> : null}
        >
          <CustomText origin={c} />
        </OptionChoice>
      ))}
      {pickMode ? <CreateCard title={t('origins.createOption')} onPress={createOption} /> : null}
    </View>
  ) : null;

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
          <OriginBadges tier="srd" edition={species.edition} mode="always" />
        </View>

        {digest ? <DigestCard digest={digest} locale={locale} /> : null}

        <FactCard rows={facts} />

        {species.description ? <Markup text={localized(species.description, locale)} /> : null}

        <DetailSection title={t('origins.detail.traits')}>
          {species.traits.map((trait) => (
            <View key={trait.id} style={detailStyles.stack}>
              <FeatureDrawer title={localized(trait.name, locale)}>
                <Markup text={localized(trait.text, locale)} />
              </FeatureDrawer>
              {trait.id === species.optionsTraitId ? optionsSection : null}
            </View>
          ))}
          {species.optionsTraitId === null ? optionsSection : null}
        </DetailSection>

        {/* The spells of an option are in its card. */}
        {species.spells.length > 0 ? (
          <DetailSection title={t('origins.detail.spells')}>
            <GrantedSpells spells={grantedSpells(species.edition, species.spells)} locale={locale} />
          </DetailSection>
        ) : null}

        <SrdFooter edition={species.edition} />
      </ScrollView>
      {pickMode ? (
        <ChooseBar
          label={t('origins.detail.chooseNamed', { name: speciesWithOption(name, optionName) })}
          hint={species.options.length > 0 && !chosenRef ? t('origins.noOptionYet') : null}
          onPress={() =>
            choose({ kind: 'species', speciesRef: ref, optionRef: chosenRef, label: speciesWithOption(name, optionName) })
          }
        />
      ) : null}
    </View>
  );
}

interface SrdOptionCardProps {
  species: Species;
  option: SpeciesOption;
  selected: boolean;
  onPress?: () => void;
  lookup: OriginLookup;
}

/** An SRD option with everything needed to compare it to the others, its own spells included. */
function SrdOptionCard({ species, option, selected, onPress, lookup }: SrdOptionCardProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const bonusText = useAbilityBonusText();
  const bonuses = bonusText(option.abilityBonuses);
  const facts = [
    option.damageType ? t('origins.damageLine', { type: t(`origins.damageType.${option.damageType as OriginDamageType}`) }) : null,
    option.speedFt ? t('origins.speedLine', { speed: t('sheet.speedValue', { value: formatSpeedValue(option.speedFt, locale) }) }) : null,
    bonuses,
  ].filter((x): x is string => !!x);
  const digest = findDigest(lookup.catalog, 'species_option', `srd:${species.edition}:${species.id}/${option.id}`);
  return (
    <OptionChoice
      title={localized(option.name, locale)}
      selected={selected}
      onPress={onPress}
      footer={option.spells.length > 0 ? <GrantedSpells spells={grantedSpells(species.edition, option.spells)} locale={locale} /> : null}
    >
      {digest ? <DigestCard digest={digest} locale={locale} compact /> : null}
      {facts.map((fact) => (
        <Text key={fact} variant="small" color="textMuted">
          {fact}
        </Text>
      ))}
      {option.text ? <Markup text={localized(option.text, locale)} selectable={!onPress} /> : null}
      {option.traits
        .filter((trait) => trait.id !== 'ability-score-increase' || !bonuses)
        .map((trait) => (
          <FeatureDrawer key={trait.id} title={localized(trait.name, locale)}>
            <Markup text={localized(trait.text, locale)} selectable={!onPress} />
          </FeatureDrawer>
        ))}
    </OptionChoice>
  );
}

/** An option of the official index under a species: its book and its short summary, nothing of the rules text. */
function IndexOptionCard({
  lookup,
  option,
  selected,
  onPress,
}: {
  lookup: OriginLookup;
  option: { ref: string; entry: OfficialIndexEntry };
  selected: boolean;
  onPress?: () => void;
}) {
  const { t } = useT();
  const { locale } = useLocale();
  const digest = findDigest(lookup.catalog, 'species_option', option.ref);
  return (
    <OptionChoice
      title={localized(option.entry.name, locale)}
      selected={selected}
      onPress={onPress}
      badges={{ tier: 'index', edition: option.entry.edition, mode: 'always' }}
    >
      <Text variant="small" color="textMuted">
        {t('origins.official.book', { book: bookName(option.entry.book, locale) })}
      </Text>
      {digest ? <DigestCard digest={digest} locale={locale} compact /> : null}
    </OptionChoice>
  );
}

/**
 * Detail of a species of the official index: what the index knows (name, book, short summary), its options,
 * and the place of the full text. Nothing of the SRD, so no licence footer.
 */
function IndexSpecies({ entry, lookup, params }: { entry: OfficialIndexEntry; lookup: OriginLookup; params: Params }) {
  const { t } = useT();
  const { locale } = useLocale();
  const bottom = useBottomInset(spacing.xxl);
  const ref = `srd:${entry.edition}:${entry.id}`;
  const { pickMode, choose } = usePickFlow(stringParam(params.requestId), intParam(params.depth, 1));
  const { option, setOption, createOption, editOption } = useOptionChoice(params, ref);
  const indexOptions = useIndexOptions(lookup, ref, option);
  const customOptions = customOptionsOf(lookup, ref);
  const indexOption = indexOptions.find((o) => o.ref === option) ?? null;
  const customOption = customOptions.find((c) => c.ref === option) ?? null;
  const chosenRef = indexOption?.ref ?? customOption?.ref ?? null;
  const optionName = indexOption ? localized(indexOption.entry.name, locale) : customOption ? customOriginName(customOption, locale) : null;
  const name = localized(entry.name, locale);
  const otherName = localized(entry.name, otherLocale(locale));
  const digest = findDigest(lookup.catalog, 'species', ref);
  const toggle = (value: string) => setOption((current) => (current === value ? null : value));
  const label = speciesWithOption(name, optionName);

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
          <OriginBadges tier="index" edition={entry.edition} mode="always" />
          <OfficialLine book={bookName(entry.book, locale)} />
        </View>

        {digest ? <DigestCard digest={digest} locale={locale} /> : null}

        {indexOptions.length > 0 || customOptions.length > 0 || pickMode ? (
          <DetailSection title={t('origins.customForm.kind.species_option')}>
            {indexOptions.map((o) => (
              <IndexOptionCard key={o.ref} lookup={lookup} option={o} selected={option === o.ref} onPress={pickMode ? () => toggle(o.ref) : undefined} />
            ))}
            {customOptions.map((c) => (
              <OptionChoice
                key={c.ref}
                title={customOriginName(c, locale)}
                selected={option === c.ref}
                onPress={pickMode ? () => toggle(c.ref) : undefined}
                badges={{ tier: 'custom', edition: c.edition, mode: 'always' }}
                footer={pickMode ? <EditLink onPress={() => editOption(c)} accessibilityLabel={`${t('origins.detail.edit')} ${customOriginName(c, locale)}`} /> : null}
              >
                <CustomText origin={c} />
              </OptionChoice>
            ))}
            {pickMode ? <CreateCard title={t('origins.createOption')} onPress={createOption} /> : null}
          </DetailSection>
        ) : null}

        <FullTextSlot />
      </ScrollView>
      {pickMode ? (
        <ChooseBar
          label={t('origins.detail.chooseNamed', { name: label })}
          onPress={() => choose({ kind: 'species', speciesRef: ref, optionRef: chosenRef, label })}
        />
      ) : null}
    </View>
  );
}

function CustomSpecies({ origin, lookup, params }: { origin: CustomOrigin; lookup: OriginLookup; params: Params }) {
  const { t } = useT();
  const { locale } = useLocale();
  const { pickMode, choose } = usePickFlow(stringParam(params.requestId), intParam(params.depth, 1));
  const { option, setOption, createOption, editOption } = useOptionChoice(params, origin.ref);
  const options = customOptionsOf(lookup, origin.ref);
  const name = customOriginName(origin, locale);
  const chosen = options.find((o) => o.ref === option) ?? null;
  const label = speciesWithOption(name, chosen ? customOriginName(chosen, locale) : null);
  return (
    <CustomOriginDetail
      origin={origin}
      subtitle={t('origins.customForm.kind.species')}
      chooseLabel={pickMode ? t('origins.detail.chooseNamed', { name: label }) : null}
      onChoose={pickMode ? () => choose({ kind: 'species', speciesRef: origin.ref, optionRef: chosen?.ref ?? null, label }) : undefined}
    >
      {options.length > 0 || pickMode ? (
        <DetailSection title={t('origins.customForm.kind.species_option')}>
          {options.map((c) => (
            <OptionChoice
              key={c.ref}
              title={customOriginName(c, locale)}
              selected={option === c.ref}
              onPress={pickMode ? () => setOption((current) => (current === c.ref ? null : c.ref)) : undefined}
              footer={pickMode ? <EditLink onPress={() => editOption(c)} accessibilityLabel={`${t('origins.detail.edit')} ${customOriginName(c, locale)}`} /> : null}
            >
              <CustomText origin={c} />
            </OptionChoice>
          ))}
          {pickMode ? <CreateCard title={t('origins.createOption')} onPress={createOption} /> : null}
        </DetailSection>
      ) : null}
    </CustomOriginDetail>
  );
}
