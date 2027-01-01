import { StyleSheet, View } from 'react-native';

import { Markup, OptionChoice } from '@/components/origins';
import { Chip } from '@/components/spells';
import { Text, TextField } from '@/components/ui';
import {
  COMMON_LANGUAGE,
  LANGUAGE_PICKS,
  STANDARD_LANGUAGES,
  backgroundFeat,
  backgroundTools,
  boostOptions,
  MAX_FREE_BONUS,
  finalScores,
  raceBonusSpec,
  toggled,
  type BoostChoice,
} from '@/features/creation';
import { localized } from '@/features/origins';
import { sortByLabel, useLocale, useT } from '@/i18n';
import { ABILITIES, type Ability } from '@/rules';
import { spacing } from '@/theme';
import { Heading, Intro, ScoreStepper } from './parts';
import type { StepProps } from './types';

/** The Origin feat and the tool proficiency of the background: shown, with the tool typed when it is a choice. */
export function FeatAndToolStep({ ctx, update, errors }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const given = backgroundFeat(ctx);
  const tools = backgroundTools(ctx);
  return (
    <>
      <Intro text={t('creation.guide.featAndTool.intro')} />
      <Heading>{t('creation.guide.featAndTool.featTitle')}</Heading>
      {given ? (
        <OptionChoice title={given.variant ? `${localized(given.feat.name, locale)} (${t(`class.${given.variant}`)})` : localized(given.feat.name, locale)} selected>
          <Markup text={localized(given.feat.text, locale)} />
          {given.feat.id === 'magic-initiate' ? (
            <Text variant="small" color="textMuted">
              {t('creation.guide.featAndTool.magicInitiate')}
            </Text>
          ) : null}
        </OptionChoice>
      ) : (
        <Text variant="small" color="textMuted">
          {t('creation.guide.featAndTool.noFeat')}
        </Text>
      )}
      <Heading>{t('creation.guide.featAndTool.toolTitle')}</Heading>
      {tools.fixed.map((tool) => (
        <OptionChoice key={tool.en} title={localized(tool, locale)} selected>
          <Text variant="small" color="textMuted">
            {t('creation.guide.featAndTool.toolFixed')}
          </Text>
        </OptionChoice>
      ))}
      {tools.typed ? (
        <TextField
          label={t('creation.guide.featAndTool.toolChoice')}
          hint={t(tools.required ? 'creation.guide.featAndTool.toolChoiceHelp' : 'creation.guide.featAndTool.toolOptional')}
          value={ctx.choices.backgroundTool}
          onChangeText={(value) => update((c) => ({ ...c, backgroundTool: value }), 'text')}
          error={errors.includes('toolRequired') ? t('creation.error.toolRequired') : null}
        />
      ) : null}
    </>
  );
}

/** Common, and two standard languages. */
export function LanguagesStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const { languages } = ctx.choices;
  return (
    <>
      <Intro text={t('creation.guide.languages.intro')} />
      <OptionChoice title={localized(COMMON_LANGUAGE, locale)} selected>
        <Text variant="small" color="textMuted">
          {t('creation.guide.languages.commonBody')}
        </Text>
      </OptionChoice>
      <Heading>{t('creation.guide.languages.count', { picked: languages.length, count: LANGUAGE_PICKS })}</Heading>
      <View style={styles.chips}>
        {sortByLabel(STANDARD_LANGUAGES, (l) => localized(l.name, locale), locale).map((language) => (
          <Chip
            key={language.id}
            label={localized(language.name, locale)}
            selected={languages.includes(language.id)}
            onPress={() => update((c) => ({ ...c, languages: toggled(c.languages, language.id, LANGUAGE_PICKS) }))}
          />
        ))}
      </View>
    </>
  );
}

const withMode = (boost: BoostChoice | null, mode: BoostChoice['mode']): BoostChoice =>
  boost?.mode === mode ? boost : { mode, plusTwo: null, plusOne: null };

/** +2 and +1 on two of the three abilities of the background, or +1 on each. */
export function BoostsStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { boost } = ctx.choices;
  const options = boostOptions(ctx);
  const scores = finalScores(ctx);
  const name = (a: Ability) => t(`ability.${a}.name`);
  const setMode = (mode: BoostChoice['mode']) => update((c) => (c.boost?.mode === mode ? c : { ...c, boost: withMode(c.boost, mode) }));
  const pick = (slot: 'plusTwo' | 'plusOne', ability: Ability) =>
    update((c) => {
      const current = withMode(c.boost, 'twoOne');
      const other = slot === 'plusTwo' ? 'plusOne' : 'plusTwo';
      // The same ability cannot take both: choosing it here frees the other slot.
      return { ...c, boost: { ...current, [slot]: current[slot] === ability ? null : ability, [other]: current[other] === ability ? null : current[other] } };
    });
  return (
    <>
      <Intro text={t('creation.guide.boosts.intro')} />
      <Text variant="small" color="textMuted">
        {options === ABILITIES ? t('creation.guide.boosts.unknownBackground') : t('creation.guide.boosts.among', { abilities: options.map(name).join(', ') })}
      </Text>
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('creation.step.boosts')}>
        <OptionChoice title={t('creation.guide.boosts.twoOne.title')} selected={boost?.mode === 'twoOne'} onPress={() => setMode('twoOne')}>
          <Text variant="small" color="textMuted">
            {t('creation.guide.boosts.twoOne.body')}
          </Text>
        </OptionChoice>
        {options.length === 3 ? (
          <OptionChoice title={t('creation.guide.boosts.threeOnes.title')} selected={boost?.mode === 'threeOnes'} onPress={() => setMode('threeOnes')}>
            <Text variant="small" color="textMuted">
              {t('creation.guide.boosts.threeOnes.body')}
            </Text>
          </OptionChoice>
        ) : null}
      </View>
      {boost?.mode === 'twoOne' ? (
        <>
          {(['plusTwo', 'plusOne'] as const).map((slot) => (
            <View key={slot} style={styles.list}>
              <Heading>{t(`creation.guide.boosts.${slot}`)}</Heading>
              <View style={styles.chips}>
                {options.map((ability) => (
                  <Chip key={ability} label={name(ability)} selected={boost[slot] === ability} onPress={() => pick(slot, ability)} />
                ))}
              </View>
            </View>
          ))}
        </>
      ) : null}
      {scores[options[0]] !== null ? (
        <View style={styles.list}>
          {options.map((ability) => (
            <Text key={ability} variant="small" color="textMuted">
              {t('creation.guide.abilities.final', { name: name(ability), score: scores[ability] })}
            </Text>
          ))}
        </View>
      ) : null}
    </>
  );
}

/** 2014: the increases of the race: those it fixes, the abilities to pick (Half-Elf), or typed ones for a race the SRD lacks. */
export function RaceBonusesStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { raceBonus } = ctx.choices;
  const { fixed, pick, free } = raceBonusSpec(ctx);
  const name = (a: Ability) => t(`ability.${a}.name`);
  const given = ABILITIES.filter((a) => fixed[a] > 0).map((a) => `${t(`ability.${a}.abbr`)} +${fixed[a]}`);
  const picked = Object.keys(raceBonus).length;
  const setBonus = (ability: Ability, value: number) =>
    update((c) => {
      const { [ability]: _, ...rest } = c.raceBonus;
      return { ...c, raceBonus: value > 0 ? { ...rest, [ability]: value } : rest };
    });
  return (
    <>
      <Intro text={t('creation.guide.raceBonuses.intro')} />
      <Heading>{t('creation.guide.raceBonuses.fixedTitle')}</Heading>
      <Text variant="body">{given.length > 0 ? t('creation.guide.raceBonuses.fixed', { list: given.join(', ') }) : t('creation.guide.raceBonuses.noFixed')}</Text>
      {pick ? (
        <>
          <Heading>{t('creation.guide.raceBonuses.pickTitle', { count: pick.count, amount: pick.amount, picked })}</Heading>
          {pick.except.length > 0 ? (
            <Text variant="small" color="textMuted">
              {t('creation.guide.raceBonuses.pickExcept', { except: pick.except.map(name).join(', ') })}
            </Text>
          ) : null}
          <View style={styles.chips}>
            {ABILITIES.filter((a) => !pick.except.includes(a)).map((ability) => (
              <Chip
                key={ability}
                label={name(ability)}
                selected={raceBonus[ability] !== undefined}
                onPress={() => {
                  if (raceBonus[ability] !== undefined) setBonus(ability, 0);
                  else if (picked < pick.count) setBonus(ability, pick.amount);
                }}
              />
            ))}
          </View>
        </>
      ) : null}
      {free ? (
        <>
          <Heading>{t(free === 'race' ? 'creation.guide.raceBonuses.freeTitle' : 'creation.guide.raceBonuses.subraceTitle')}</Heading>
          <Text variant="small" color="textMuted">
            {t(free === 'race' ? 'creation.guide.raceBonuses.freeHelp' : 'creation.guide.raceBonuses.subraceHelp')}
          </Text>
          {ABILITIES.map((ability) => {
            const value = raceBonus[ability] ?? 0;
            return (
              <ScoreStepper
                key={ability}
                label={name(ability)}
                value={value}
                increase={{ label: t('creation.guide.raceBonuses.increase', { name: name(ability) }), enabled: value < MAX_FREE_BONUS }}
                decrease={{ label: t('creation.guide.raceBonuses.decrease', { name: name(ability) }), enabled: value > 0 }}
                onStep={(delta) => setBonus(ability, value + delta)}
              />
            );
          })}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
