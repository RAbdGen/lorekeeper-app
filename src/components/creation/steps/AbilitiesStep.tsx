import { StyleSheet, View } from 'react-native';

import { OptionChoice } from '@/components/origins';
import { Chip } from '@/components/spells';
import { Text } from '@/components/ui';
import { abilityBonuses, bonusEquation, chooseAbilityMethod } from '@/features/creation';
import { useT } from '@/i18n';
import {
  ABILITIES,
  ABILITY_METHODS,
  MANUAL_MAX,
  MANUAL_MIN,
  POINT_BUY_BUDGET,
  STANDARD_ARRAY,
  abilityModifier,
  assignStandard,
  pointBuyMove,
  pointBuySpent,
  pointCost,
  type Ability,
  type AbilityMethod,
  type Scores,
} from '@/rules';
import { spacing } from '@/theme';
import { Heading, Intro, ScoreStepper } from './parts';
import type { StepProps } from './types';

const modifier = (score: number | null) => (score === null ? null : `${abilityModifier(score) >= 0 ? '+' : '−'}${Math.abs(abilityModifier(score))}`);

/** The method, then the scores. Each method starts its scores again (see `chooseAbilityMethod`). */
export function AbilitiesStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { abilityMethod: method, abilityScores: scores } = ctx.choices;
  const setScores = (next: Scores) => update((c) => ({ ...c, abilityScores: next }));
  const name = (a: Ability) => t(`ability.${a}.name`);
  const spent = pointBuySpent(scores);
  const bonus = abilityBonuses(ctx);
  /** The modifier of the total, bonus included: the one the sheet will have. */
  const totalModifier = (a: Ability, base: number | null) => modifier(base === null ? null : base + bonus[a]);
  /** The equation and its spoken form, for an ability with a bonus. */
  const withBonus = (a: Ability, base: number | null) => {
    const text = bonusEquation(base, bonus[a]);
    return text === null ? null : { text, spoken: t('creation.guide.abilities.withBonus', { name: name(a), base: base!, bonus: bonus[a], total: base! + bonus[a] }) };
  };
  return (
    <>
      <Intro text={t(ctx.edition === '2014' ? 'creation.guide.abilities.intro2014' : 'creation.guide.abilities.intro')} />
      <Heading>{t('creation.guide.abilities.methodTitle')}</Heading>
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('creation.guide.abilities.methodTitle')}>
        {ABILITY_METHODS.map((value: AbilityMethod) => (
          <OptionChoice
            key={value}
            title={t(`creation.guide.abilities.${value}.title`)}
            selected={method === value}
            onPress={() => update((c) => chooseAbilityMethod(c, value))}
          >
            <Text variant="small" color="textMuted">
              {t(`creation.guide.abilities.${value}.body`)}
            </Text>
          </OptionChoice>
        ))}
      </View>

      {method === 'standard'
        ? ABILITIES.map((ability) => (
            <View key={ability} style={styles.list}>
              <Text variant="bodyStrong" accessibilityLabel={withBonus(ability, scores[ability])?.spoken}>
                {name(ability)}
                {scores[ability] !== null ? `  ${totalModifier(ability, scores[ability])}` : ''}
                {withBonus(ability, scores[ability]) ? `  ·  ${withBonus(ability, scores[ability])!.text}` : ''}
              </Text>
              <View style={styles.chips}>
                {STANDARD_ARRAY.map((value) => (
                  <Chip
                    key={value}
                    label={String(value)}
                    selected={scores[ability] === value}
                    accessibilityLabel={t('creation.guide.abilities.valueOf', { name: name(ability), value })}
                    onPress={() => setScores(assignStandard(scores, ability, value))}
                  />
                ))}
              </View>
            </View>
          ))
        : null}

      {method === 'pointBuy' ? (
        <>
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">
            {t('creation.guide.abilities.pointsLeft', { left: POINT_BUY_BUDGET - (spent ?? 0), budget: POINT_BUY_BUDGET })}
          </Text>
          {ABILITIES.map((ability) => {
            const score = scores[ability] ?? 8;
            return (
              <ScoreStepper
                key={ability}
                label={name(ability)}
                value={score}
                note={`${totalModifier(ability, score)} · ${t('creation.guide.abilities.cost', { cost: pointCost(score) ?? 0 })}${withBonus(ability, score) ? ` · ${withBonus(ability, score)!.text}` : ''}`}
                valueLabel={withBonus(ability, score)?.spoken}
                increase={{ label: t('creation.guide.abilities.increase', { name: name(ability) }), enabled: pointBuyMove(scores, ability, 1) !== null }}
                decrease={{ label: t('creation.guide.abilities.decrease', { name: name(ability) }), enabled: pointBuyMove(scores, ability, -1) !== null }}
                onStep={(delta) => {
                  const next = pointBuyMove(scores, ability, delta);
                  if (next) setScores(next);
                }}
              />
            );
          })}
        </>
      ) : null}

      {method === 'manual'
        ? ABILITIES.map((ability) => {
            const score = scores[ability] ?? 10;
            const move = (delta: 1 | -1) => score + delta >= MANUAL_MIN && score + delta <= MANUAL_MAX;
            return (
              <ScoreStepper
                key={ability}
                label={name(ability)}
                value={score}
                note={`${totalModifier(ability, score)}${withBonus(ability, score) ? ` · ${withBonus(ability, score)!.text}` : ''}`}
                valueLabel={withBonus(ability, score)?.spoken}
                increase={{ label: t('creation.guide.abilities.increase', { name: name(ability) }), enabled: move(1) }}
                decrease={{ label: t('creation.guide.abilities.decrease', { name: name(ability) }), enabled: move(-1) }}
                onStep={(delta) => move(delta) && setScores({ ...scores, [ability]: score + delta })}
              />
            );
          })
        : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
