import { StyleSheet, Switch, View } from 'react-native';

import { SelectField } from '@/components/characters/form/SelectField';
import { ScoreStepper } from '@/components/creation/steps/parts';
import { Segmented, Text } from '@/components/ui';
import { useT } from '@/i18n';
import {
  ABILITIES,
  BONUS_WEAPONS,
  DAMAGE_DICE,
  DAMAGE_TYPES,
  DEFAULT_BONUS,
  MAX_BONUS_DICE,
  MAX_BONUS_FLAT,
  type BonusWeapons,
  type FeatureBonus,
} from '@/rules';
import { colors, spacing } from '@/theme';

interface BonusFieldsProps {
  bonus: FeatureBonus | null;
  onChange: (bonus: FeatureBonus | null) => void;
}

/** What a feature of the user adds to the attacks, and how it grows. Play mode offers it as the attack is rolled. */
export function BonusFields({ bonus, onChange }: BonusFieldsProps) {
  const { t } = useT();
  const set = (change: Partial<FeatureBonus>) => onChange({ ...(bonus ?? DEFAULT_BONUS), ...change });
  const stepper = (label: string, value: number, min: number, max: number, change: (value: number) => void, note?: string) => (
    <ScoreStepper
      label={label}
      value={value}
      note={note}
      increase={{ label: `${label}, ${value + 1}`, enabled: value < max }}
      decrease={{ label: `${label}, ${value - 1}`, enabled: value > min }}
      onStep={(delta) => change(value + delta)}
    />
  );
  return (
    <View style={styles.list}>
      <Text variant="label" color="textMuted">
        {t('featureBonus.title')}
      </Text>
      <Segmented<'none' | FeatureBonus['target']>
        options={[
          { value: 'none', label: t('featureBonus.none') },
          { value: 'damage', label: t('featureBonus.damage') },
          { value: 'attack', label: t('featureBonus.attack') },
        ]}
        value={bonus?.target ?? 'none'}
        onChange={(target) => (target === 'none' ? onChange(null) : set({ target }))}
        accessibilityLabel={t('featureBonus.title')}
      />
      {bonus ? (
        <>
          {stepper(t('featureBonus.count'), bonus.count, 0, MAX_BONUS_DICE, (count) => set({ count }))}
          {bonus.count > 0 ? (
            <Segmented
              options={DAMAGE_DICE.map((sides) => ({ value: String(sides), label: `d${sides}` }))}
              value={String(bonus.sides)}
              onChange={(value) => set({ sides: DAMAGE_DICE.find((d) => String(d) === value)! })}
              accessibilityLabel={t('characterForm.diceSides')}
            />
          ) : null}
          {stepper(t('featureBonus.flat'), bonus.flat, -MAX_BONUS_FLAT, MAX_BONUS_FLAT, (flat) => set({ flat }))}
          {stepper(
            t('featureBonus.every'),
            bonus.every,
            0,
            20,
            (every) => set({ every }),
            bonus.every === 0 ? t('featureBonus.everyNever') : t(bonus.count > 0 ? 'featureBonus.everyDie' : 'featureBonus.everyPoint', { every: bonus.every }),
          )}
          <SelectField
            label={t('featureBonus.ability')}
            options={ABILITIES.map((value) => ({ value, label: t(`ability.${value}.name`) }))}
            value={bonus.ability}
            noneLabel={t('characterForm.attackAbilityNone')}
            onChange={(ability) => set({ ability })}
          />
          {bonus.target === 'damage' ? (
            <SelectField
              label={t('characterForm.attackDamageType')}
              options={DAMAGE_TYPES.map((value) => ({ value, label: t(`damageType.${value}`) }))}
              value={bonus.type}
              noneLabel={t('featureBonus.typeOfWeapon')}
              onChange={(type) => set({ type })}
            />
          ) : null}
          <SelectField<BonusWeapons>
            label={t('featureBonus.weapons')}
            options={BONUS_WEAPONS.map((value) => ({ value, label: t(`featureBonus.weaponsOf.${value}`) }))}
            value={bonus.weapons}
            onChange={(weapons) => set({ weapons: weapons ?? 'any' })}
          />
          <View style={styles.row}>
            <Text variant="small" style={styles.flex}>
              {t('featureBonus.always')}
            </Text>
            <Switch
              value={bonus.always}
              onValueChange={(always) => set({ always })}
              accessibilityLabel={t('featureBonus.always')}
              trackColor={{ true: colors.accent, false: colors.borderStrong }}
              thumbColor={colors.switchThumb}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  flex: { flex: 1 },
});
