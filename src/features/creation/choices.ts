import type { Alignment } from '../../db/characters';
import type { Ability } from '../../rules/abilities';
import { emptyScores, startScores, type AbilityMethod, type Scores } from '../../rules/abilityGeneration';
import type { ClassId } from '../../rules/classes';
import type { SkillId } from '../../rules/skills';
import { newKey } from '../characters/form';
import { emptyEquipmentChoice, type EquipmentChoice, type PackageId } from './startingEquipment';

/**
 * What the user chose, and nothing that follows from it: the character is worked out again from the whole
 * of the choices each time (`derive.ts`), so going back and choosing something else leaves nothing behind.
 */
export interface GuidedChoices {
  /** At least one row; the first one is the starting class. */
  classes: GuidedClass[];
  species: SpeciesChoice | null;
  background: OriginChoice | null;
  alignment: Alignment | null;
  /** 2024: the skill that the species lets pick (Elf: Keen Senses, Human: Skillful), see `speciesSkillChoice`. */
  speciesSkill: SkillId | null;
  /** 2014: the skills the race lets pick (Half-Elf: two of any), see `raceSkillSpec`. Optional in a stored draft (older ones have none). */
  raceSkills: SkillId[];
  /** Skills picked from the list of the class (the first class). */
  classSkills: SkillId[];
  /** Level 1+ class choices by feature id (`divine-order`, `fighting-style`, `eldritch-invocations`): see `classChoiceSpecs`. */
  classOptions: Record<string, string[]>;
  /** The tool of a background that lets pick one (typed: the SRD does not list them). */
  backgroundTool: string;
  /** Ids of `STANDARD_LANGUAGES`: Common is given, two more are picked. */
  languages: string[];
  abilityMethod: AbilityMethod | null;
  /** Scores before the background's boost; null until set (standard array). */
  abilityScores: Scores;
  boost: BoostChoice | null;
  /** 2014: what the player adds to the increases of the race: the abilities picked (Half-Elf), or typed for a race the SRD does not know. Never more than the rules allow: see `validRaceBonus`. */
  raceBonus: Partial<Record<Ability, number>>;
  /** SRD slugs of the cantrips and of the spells of level 1 and up of the first class. */
  cantrips: string[];
  spells: string[];
  /** The starting equipment package of the class and of the background (2024). */
  equipment: EquipmentChoice;
  /** Ids of the weapons picked on top of those of the packages (`rules/weapons.ts`). */
  weapons: string[];
  name: string;
  appearance: string;
  personality: string;
  backstory: string;
}

/** `ref` null: the option was deleted since it was chosen, only its name is left. */
export interface OriginChoice {
  ref: string | null;
  /** Name when it was chosen, the fallback of the ref. */
  label: string;
}

export interface SpeciesChoice extends OriginChoice {
  optionRef: string | null;
}

/** The background's boost: +2 and +1 on two of its abilities, or +1 on each of its three. */
export interface BoostChoice {
  mode: 'twoOne' | 'threeOnes';
  plusTwo: Ability | null;
  plusOne: Ability | null;
}

export interface GuidedClass {
  /** Stable React key. Not stored: a draft read again gets new ones (see `newKey`). */
  key: string;
  classId: ClassId | null;
  level: number;
  subclass: OriginChoice | null;
}

/** The choices that are typed: they are saved after a delay, not at each key. */
export const TEXT_CHOICES = ['name', 'appearance', 'personality', 'backstory'] as const;
export type TextChoice = (typeof TEXT_CHOICES)[number];

export const emptyClass = (): GuidedClass => ({ key: newKey('class'), classId: null, level: 1, subclass: null });

export function emptyChoices(): GuidedChoices {
  return {
    classes: [emptyClass()],
    species: null,
    background: null,
    alignment: null,
    speciesSkill: null,
    raceSkills: [],
    classSkills: [],
    classOptions: {},
    backgroundTool: '',
    languages: [],
    abilityMethod: null,
    abilityScores: emptyScores(),
    boost: null,
    raceBonus: {},
    cantrips: [],
    spells: [],
    equipment: emptyEquipmentChoice(),
    weapons: [],
    name: '',
    appearance: '',
    personality: '',
    backstory: '',
  };
}

/** Nothing chosen yet: there is nothing to resume. */
export function isPristine(c: GuidedChoices): boolean {
  return (
    c.classes.every((row) => row.classId === null) &&
    c.species === null &&
    c.background === null &&
    c.alignment === null &&
    c.languages.length === 0 &&
    c.abilityMethod === null &&
    c.boost === null &&
    c.backgroundTool.trim() === '' &&
    TEXT_CHOICES.every((field) => c[field].trim() === '')
  );
}

/** Another species forgets the option of the previous one, and the increases and skills picked for it. */
export function chooseSpecies(c: GuidedChoices, ref: string, label: string): GuidedChoices {
  return c.species?.ref === ref ? c : { ...c, species: { ref, optionRef: null, label }, raceBonus: {}, speciesSkill: null, raceSkills: [] };
}

export function chooseSpeciesOption(c: GuidedChoices, ref: string, optionRef: string, label: string): GuidedChoices {
  const same = c.species?.ref === ref && c.species.optionRef === optionRef;
  return { ...c, species: { ref, optionRef, label }, raceBonus: same ? c.raceBonus : {}, speciesSkill: c.species?.ref === ref ? c.speciesSkill : null, raceSkills: c.species?.ref === ref ? c.raceSkills : [] };
}

export function chooseBackground(c: GuidedChoices, ref: string, label: string): GuidedChoices {
  return c.background?.ref === ref ? c : { ...c, background: { ref, label }, equipment: { ...c.equipment, background: null } };
}

/**
 * Another class forgets everything that came from the first one (skills, options, subclass, spells, equipment package); the
 * level, the abilities and the origin stay. The same class again changes nothing.
 */
export function chooseClass(c: GuidedChoices, classId: ClassId): GuidedChoices {
  const [first, ...rest] = c.classes;
  if (first.classId === classId) return c;
  return { ...c, classes: [{ ...first, classId, subclass: null }, ...rest], classSkills: [], classOptions: {}, cantrips: [], spells: [], equipment: { ...c.equipment, class: null } };
}

/** A lower level may lose what it no longer has (the subclass, spells of a level): see `reconcileChoices`. */
export function setClassLevel(c: GuidedChoices, level: number): GuidedChoices {
  const [first, ...rest] = c.classes;
  return first.level === level ? c : { ...c, classes: [{ ...first, level }, ...rest] };
}

export function chooseSubclass(c: GuidedChoices, ref: string, label: string): GuidedChoices {
  const [first, ...rest] = c.classes;
  return first.subclass?.ref === ref ? c : { ...c, classes: [{ ...first, subclass: { ref, label } }, ...rest] };
}

/** Another method starts its scores again: those of the previous one mean nothing to it. */
export function chooseAbilityMethod(c: GuidedChoices, method: AbilityMethod): GuidedChoices {
  return c.abilityMethod === method ? c : { ...c, abilityMethod: method, abilityScores: startScores(method) };
}

/** One package of the starting equipment; the same one again is kept. */
export const chooseEquipment = (c: GuidedChoices, slot: keyof EquipmentChoice, id: PackageId): GuidedChoices =>
  c.equipment[slot] === id ? c : { ...c, equipment: { ...c.equipment, [slot]: id } };

/** Adds the value when absent, removes it when present; a full list stays as it is when adding. */
export function toggled<T>(list: readonly T[], value: T, max: number): T[] {
  if (list.includes(value)) return list.filter((v) => v !== value);
  return list.length >= max ? [...list] : [...list, value];
}
