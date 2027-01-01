import { sortByLabel } from '../../i18n/sortByLabel';
import { ABILITIES, type Ability } from '../../rules/abilities';
import { SKILL_IDS, skillAbility, type SkillId } from '../../rules/skills';

/** The skills by ability, as the 2024 sheet prints them, by name within each one. Constitution has none. */
export function skillGroups(labelOf: (skill: SkillId) => string, locale: string): { ability: Ability; skills: SkillId[] }[] {
  return ABILITIES.map((ability) => ({
    ability,
    skills: sortByLabel(SKILL_IDS.filter((s) => skillAbility(s) === ability), labelOf, locale),
  })).filter((group) => group.skills.length > 0);
}
