import type { Character } from '../../db/characters';
import { ABILITIES, abilityModifier, type Ability } from '../../rules/abilities';
import type { ClassId } from '../../rules/classes';
import { spellcastingOf } from '../../rules/customClasses';
import { initiativeBonus, unarmoredDefenses } from '../../rules/combat';
import { armorClass, type ArmorClassResult } from '../../rules/defenses';
import { hitDicePools, type HitDicePool } from '../../rules/hitPoints';
import { MIN_CHARACTER_LEVEL, nextLevelXp, proficiencyBonus } from '../../rules/proficiency';
import {
  SKILL_IDS,
  passivePerception,
  savingThrowBonus,
  skillAbility,
  skillBonus,
  withOverride,
  type ComputedValue,
  type ProficiencyRank,
  type SkillId,
} from '../../rules/skills';
import { spellAttackBonus, spellSaveDc } from '../../rules/spellcasting';

export interface AbilityLine {
  ability: Ability;
  score: number;
  modifier: number;
  save: ComputedValue;
  saveProficient: boolean;
}

export interface SkillLine {
  skill: SkillId;
  ability: Ability;
  rank: ProficiencyRank;
  bonus: ComputedValue;
}

export interface SpellcastingLine {
  classId: ClassId;
  ability: Ability;
  saveDc: ComputedValue;
  attack: ComputedValue;
}

/** Everything the sheet shows that the rules compute, overrides applied. */
export interface SheetNumbers {
  /** Total level, at least 1 (a v2 character may have no class yet). */
  level: number;
  proficiencyBonus: number;
  abilities: AbilityLine[];
  skills: SkillLine[];
  passivePerception: ComputedValue;
  initiative: number;
  armorClass: ArmorClassResult;
  hitDice: HitDicePool[];
  spellcasting: SpellcastingLine[];
  nextLevelXp: number | null;
}

export function sheetNumbers(character: Character): SheetNumbers {
  const level = Math.max(MIN_CHARACTER_LEVEL, character.level);
  const pb = proficiencyBonus(level);
  const scores = character.abilities;

  const abilities = ABILITIES.map((ability) => {
    const save = character.savingThrows[ability];
    return {
      ability,
      score: scores[ability],
      modifier: abilityModifier(scores[ability]),
      save: savingThrowBonus(scores, pb, ability, save.proficient, save.override),
      saveProficient: save.proficient,
    };
  });

  const skills = SKILL_IDS.map((skill) => {
    const state = character.skills[skill];
    return {
      skill,
      ability: skillAbility(skill),
      rank: state.rank,
      bonus: skillBonus(scores, pb, skill, state.rank, state.override),
    };
  });
  const perception = skills.find((s) => s.skill === 'perception')!.bonus.value;

  const spellcasting: SpellcastingLine[] = [];
  for (const c of character.classes) {
    const ability = spellcastingOf(c.classId, c.subclassRef).ability;
    if (!ability) continue;
    const mod = abilityModifier(scores[ability]);
    spellcasting.push({
      classId: c.classId,
      ability,
      saveDc: withOverride(spellSaveDc(mod, pb), c.spellSaveDcOverride),
      attack: withOverride(spellAttackBonus(mod, pb), c.spellAttackOverride),
    });
  }

  return {
    level,
    proficiencyBonus: pb,
    abilities,
    skills,
    passivePerception: passivePerception(perception, character.passivePerceptionOverride),
    initiative: initiativeBonus(scores, character.initiativeBonus),
    armorClass: armorClass({
      edition: character.edition,
      scores,
      override: character.armorClassOverride,
      unarmored: unarmoredDefenses(character.edition, character.classes),
      defenses: character.defenses,
    }),
    hitDice: hitDicePools(character.classes),
    spellcasting,
    nextLevelXp: character.level >= MIN_CHARACTER_LEVEL ? nextLevelXp(character.level) : null,
  };
}

/**
 * Character spells grouped by spell level, levels ascending (cantrips first),
 * keeping the repository order inside a level.
 */
export function groupByLevel<T extends { spell: { level: number } }>(spells: readonly T[]): { level: number; spells: T[] }[] {
  const groups = new Map<number, T[]>();
  for (const s of spells) {
    const list = groups.get(s.spell.level) ?? [];
    list.push(s);
    groups.set(s.spell.level, list);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([level, list]) => ({ level, spells: list }));
}
