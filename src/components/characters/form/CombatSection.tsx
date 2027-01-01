import { View } from 'react-native';

import { Button, TextField } from '@/components/ui';
import { parseInteger, suggestedHpMax, type SpeedUnit } from '@/features/characters';
import { useT } from '@/i18n';
import { abilityModifier, armorClass, checkBonus, unarmoredDefenses } from '@/rules';

import { Row, Hint, SwitchRow } from './parts';
import { styles } from './styles';
import type { SectionProps } from './types';

export function CombatSection({ draft, update, errorText, derived, unit }: SectionProps & { unit: SpeedUnit }) {
  const { t } = useT();
  const suggested = suggestedHpMax(draft);
  const perceptionRank = draft.skills.perception.rank;
  const perceptionOverride = parseInteger(draft.skills.perception.override);
  const perception = Number.isNaN(perceptionOverride)
    ? checkBonus(abilityModifier(derived.scores.wisdom), derived.pb, perceptionRank)
    : perceptionOverride;
  const defenses = unarmoredDefenses(
    draft.edition,
    draft.classes.flatMap((c) => (c.classId ? [{ classId: c.classId, level: parseInteger(c.level) || 1, subclassRef: c.subclassRef }] : [])),
  );
  const auto = (value: number | string) => t('characterForm.computedPlaceholder', { value });
  return (
    <>
      <Row>
        <TextField
          label={t('characterForm.hpMax')}
          value={draft.hpMax}
          onChangeText={(hpMax) => update((d) => ({ ...d, hpMax }))}
          keyboardType="number-pad"
          numeric
          maxLength={4}
          error={errorText('hpMax')}
          style={styles.flex}
        />
        <TextField
          label={t('characterForm.armorClass')}
          value={draft.armorClassOverride}
          onChangeText={(armorClassOverride) => update((d) => ({ ...d, armorClassOverride }))}
          keyboardType="number-pad"
          numeric
          maxLength={2}
          placeholder={auto(armorClass(derived.scores, null, defenses).value)}
          error={errorText('armorClassOverride')}
          style={styles.flex}
        />
      </Row>
      {suggested !== null && String(suggested) !== draft.hpMax.trim() ? (
        <View style={styles.inlineStart}>
          <Button
            label={t('characterForm.useSuggestedHp', { value: suggested })}
            compact
            variant="ghost"
            onPress={() => update((d) => ({ ...d, hpMax: String(suggested) }))}
          />
        </View>
      ) : null}
      <Row>
        <TextField
          label={unit === 'm' ? t('characterForm.speedM') : t('characterForm.speedFt')}
          value={draft.speed}
          onChangeText={(speed) => update((d) => ({ ...d, speed }))}
          keyboardType="decimal-pad"
          numeric
          maxLength={5}
          error={errorText('speed')}
          style={styles.flex}
        />
        <TextField
          label={t('characterForm.initiativeBonus')}
          value={draft.initiativeBonus}
          onChangeText={(initiativeBonus) => update((d) => ({ ...d, initiativeBonus }))}
          keyboardType="numbers-and-punctuation"
          numeric
          maxLength={3}
          placeholder="+0"
          error={errorText('initiativeBonus')}
          style={styles.flex}
        />
      </Row>
      <Hint>{t('characterForm.initiativeHint')}</Hint>
      <Row>
        <TextField
          label={t('characterForm.passivePerception')}
          value={draft.passivePerceptionOverride}
          onChangeText={(passivePerceptionOverride) => update((d) => ({ ...d, passivePerceptionOverride }))}
          keyboardType="number-pad"
          numeric
          maxLength={2}
          placeholder={auto(10 + perception)}
          error={errorText('passivePerceptionOverride')}
          style={styles.flex}
        />
        <TextField
          label={t('characterForm.xp')}
          value={draft.xp}
          onChangeText={(xp) => update((d) => ({ ...d, xp }))}
          keyboardType="number-pad"
          numeric
          maxLength={7}
          placeholder="0"
          error={errorText('xp')}
          style={styles.flex}
        />
      </Row>
      <SwitchRow
        label={t('characterForm.inspiration')}
        value={draft.inspiration}
        onChange={(inspiration) => update((d) => ({ ...d, inspiration }))}
      />
      <Hint>{t('characterForm.overrideHint')}</Hint>
    </>
  );
}
