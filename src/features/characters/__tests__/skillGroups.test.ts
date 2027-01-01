import { SKILL_IDS } from '../../../rules/skills';
import { skillGroups } from '../skillGroups';

it('puts every skill under its ability, by name', () => {
  const groups = skillGroups((s) => (s === 'stealth' ? 'a' : s), 'en');
  expect(groups.map((g) => g.ability)).toEqual(['strength', 'dexterity', 'intelligence', 'wisdom', 'charisma']);
  expect(groups[1].skills).toEqual(['stealth', 'acrobatics', 'sleight-of-hand']);
  expect(groups.flatMap((g) => g.skills).sort()).toEqual([...SKILL_IDS].sort());
});
