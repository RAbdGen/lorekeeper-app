import { useMemo } from 'react';
import { View } from 'react-native';

import { PressableScale, Text } from '@/components/ui';
import { nextRank } from '@/features/characters';
import { normalizeText } from '@/features/spells';
import { useT } from '@/i18n';
import { SKILL_IDS, abilityModifier, checkBonus, skillAbility, type ProficiencyRank } from '@/rules';

import { RankMark } from '../SheetParts';
import { Hint, OverrideField } from './parts';
import { styles } from './styles';
import type { SectionProps } from './types';

export function SkillsSection({ draft, update, errorText, derived }: SectionProps) {
  const { t } = useT();
  const skills = useMemo(
    () =>
      [...SKILL_IDS].sort((a, b) => {
        const x = normalizeText(t(`skill.${a}`));
        const y = normalizeText(t(`skill.${b}`));
        return x < y ? -1 : x > y ? 1 : 0;
      }),
    [t],
  );
  const rankLabel = (rank: ProficiencyRank) =>
    rank === 0 ? t('characterForm.rankNone') : rank === 1 ? t('sheet.proficientLabel') : t('sheet.expertiseLabel');
  return (
    <>
      {skills.map((skill) => {
        const s = draft.skills[skill];
        const ability = skillAbility(skill);
        const computed = checkBonus(abilityModifier(derived.scores[ability]), derived.pb, s.rank);
        return (
          <View key={skill} style={styles.checkRow}>
            <PressableScale
              onPress={() =>
                update((d) => ({ ...d, skills: { ...d.skills, [skill]: { ...s, rank: nextRank(s.rank) } } }))
              }
              accessibilityRole="button"
              accessibilityLabel={t('characterForm.rankToggleLabel', { skill: t(`skill.${skill}`), rank: rankLabel(s.rank) })}
              style={styles.rankButton}
            >
              <RankMark rank={s.rank} />
              <View style={styles.flex}>
                <Text variant="body">{t(`skill.${skill}`)}</Text>
                <Text variant="caption" color="textMuted">
                  {`${t(`ability.${ability}.abbr`)} · ${rankLabel(s.rank)}`}
                </Text>
              </View>
            </PressableScale>
            <OverrideField
              label={t(`skill.${skill}`)}
              value={s.override}
              onChange={(override) => update((d) => ({ ...d, skills: { ...d.skills, [skill]: { ...s, override } } }))}
              computed={computed}
              error={errorText(`skills.${skill}`)}
            />
          </View>
        );
      })}
      <Hint>{t('characterForm.overrideHint')}</Hint>
    </>
  );
}
