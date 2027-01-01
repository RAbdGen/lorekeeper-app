import { ALIGNMENTS } from '../../db/characters';
import { isValidOriginRef, srdOptionParent } from '../../db/originRefs';
import { ABILITIES, MAX_ABILITY_SCORE, MIN_ABILITY_SCORE } from '../../rules/abilities';
import { ABILITY_METHODS, emptyScores } from '../../rules/abilityGeneration';
import { isClassId } from '../../rules/classes';
import { MAX_CHARACTER_LEVEL } from '../../rules/proficiency';
import { isSkillId, type SkillId } from '../../rules/skills';
import { newKey } from '../characters/form';
import { TEXT_CHOICES, emptyChoices, type BoostChoice, type GuidedChoices, type GuidedClass, type OriginChoice, type SpeciesChoice } from './choices';
import { MAX_SPELL_PICKS, isStandardLanguage } from './classData';
import { findWeapon } from '../../rules/weapons';
import { MAX_FREE_BONUS } from './raceBonuses';
import { emptyEquipmentChoice, isPackageId, type EquipmentChoice } from './startingEquipment';

/**
 * Shape of the stored choices. A version with other keys or other rules takes the next number and turns the
 * older ones into its own before the checks below; without that, the older drafts become unreadable.
 */
export const DRAFT_VERSION = 1;

/** `version`: written by another version of the app. `damaged`: not what the app writes. */
export type UnreadableReason = 'version' | 'damaged';

/** The message is for the console, never for the screen. */
export class DraftReadError extends Error {
  readonly reason: UnreadableReason;

  constructor(reason: UnreadableReason, message: string) {
    super(message);
    this.name = 'DraftReadError';
    this.reason = reason;
  }
}

export function serializeChoices(choices: GuidedChoices): string {
  return JSON.stringify({
    ...choices,
    classes: choices.classes.map(({ classId, level, subclass }) => ({ classId, level, subclass })),
  });
}

const bad = (path: string, why: string) => new DraftReadError('damaged', `${path}: ${why}`);

/**
 * An object with exactly these keys: one more would be lost at the next save, one less is not a draft of ours.
 * `optional` keys may be missing: the drafts written before them (the same version) do not have them.
 */
function object<K extends string, O extends string = never>(
  value: unknown,
  path: string,
  keys: readonly K[],
  optional: readonly O[] = [],
): Record<K, unknown> & Partial<Record<O, unknown>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw bad(path, 'not an object');
  const found = Object.keys(value);
  for (const key of keys) if (!Object.hasOwn(value, key)) throw bad(path, `no ${key}`);
  for (const key of found) if (!(keys as readonly string[]).includes(key) && !(optional as readonly string[]).includes(key)) throw bad(path, `unknown ${key}`);
  return value as Record<K, unknown> & Partial<Record<O, unknown>>;
}

/** A list of at most `max` distinct texts that pass `test`. */
function list(value: unknown, path: string, max: number, test: (item: string) => boolean = () => true): string[] {
  if (!Array.isArray(value) || value.length > max) throw bad(path, 'not a list');
  const items = value.map((item, i) => {
    if (typeof item !== 'string' || item === '' || item.length > 100 || !test(item)) throw bad(`${path}[${i}]`, 'not a valid item');
    return item;
  });
  if (new Set(items).size !== items.length) throw bad(path, 'listed twice');
  return items;
}

const MAX_PICKS = 40;

function classOptions(value: unknown): Record<string, string[]> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw bad('classOptions', 'not an object');
  const entries = Object.entries(value);
  if (entries.length > MAX_PICKS) throw bad('classOptions', 'too many');
  return Object.fromEntries(entries.map(([key, ids]) => [key, list(ids, `classOptions.${key}`, MAX_PICKS)]));
}

function scores(value: unknown): GuidedChoices['abilityScores'] {
  const o = object(value, 'abilityScores', ABILITIES);
  const result = emptyScores();
  for (const ability of ABILITIES) {
    const score = o[ability];
    if (score !== null && (typeof score !== 'number' || !Number.isInteger(score) || score < MIN_ABILITY_SCORE || score > MAX_ABILITY_SCORE)) {
      throw bad(`abilityScores.${ability}`, 'not a score');
    }
    result[ability] = score;
  }
  return result;
}

function boost(value: unknown): BoostChoice | null {
  if (value === null) return null;
  const o = object(value, 'boost', ['mode', 'plusTwo', 'plusOne']);
  if (o.mode !== 'twoOne' && o.mode !== 'threeOnes') throw bad('boost.mode', 'unknown value');
  const ability = (v: unknown, path: string) => {
    if (v === null) return null;
    const found = ABILITIES.find((a) => a === v);
    if (!found) throw bad(path, 'unknown ability');
    return found;
  };
  return { mode: o.mode, plusTwo: ability(o.plusTwo, 'boost.plusTwo'), plusOne: ability(o.plusOne, 'boost.plusOne') };
}

function raceBonus(value: unknown): GuidedChoices['raceBonus'] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw bad('raceBonus', 'not an object');
  const result: GuidedChoices['raceBonus'] = {};
  for (const [key, n] of Object.entries(value)) {
    const ability = ABILITIES.find((a) => a === key);
    if (!ability) throw bad(`raceBonus.${key}`, 'unknown ability');
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_FREE_BONUS) throw bad(`raceBonus.${key}`, 'not an increase');
    result[ability] = n;
  }
  return result;
}

function skill(value: unknown, path: string): SkillId {
  if (typeof value !== 'string' || !isSkillId(value)) throw bad(path, 'unknown skill');
  return value;
}

function equipment(value: unknown): EquipmentChoice {
  const o = object(value, 'equipment', ['class', 'background']);
  const pick = (v: unknown, path: string) => {
    if (v === null) return null;
    if (!isPackageId(v)) throw bad(path, 'unknown package');
    return v;
  };
  return { class: pick(o.class, 'equipment.class'), background: pick(o.background, 'equipment.background') };
}

function string(value: unknown, path: string): string {
  if (typeof value !== 'string') throw bad(path, 'not a text');
  return value;
}

function ref(value: unknown, path: string, slot: 'plain' | 'option'): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || !isValidOriginRef(value, slot)) throw bad(path, 'not a reference');
  return value;
}

/** A choice without a ref is its name: an empty one would be no choice at all. */
function label(value: unknown, path: string, choiceRef: string | null): string {
  const text = string(value, path);
  if (choiceRef === null && text.trim() === '') throw bad(path, 'empty');
  return text;
}

function origin(value: unknown, path: string): OriginChoice | null {
  if (value === null) return null;
  const o = object(value, path, ['ref', 'label']);
  const choiceRef = ref(o.ref, `${path}.ref`, 'plain');
  return { ref: choiceRef, label: label(o.label, `${path}.label`, choiceRef) };
}

function species(value: unknown): SpeciesChoice | null {
  if (value === null) return null;
  const o = object(value, 'species', ['ref', 'optionRef', 'label']);
  const choiceRef = ref(o.ref, 'species.ref', 'plain');
  const optionRef = ref(o.optionRef, 'species.optionRef', 'option');
  if (optionRef !== null && choiceRef === null) throw bad('species.optionRef', 'an option without a species');
  const parent = srdOptionParent(optionRef);
  if (parent !== null && parent !== choiceRef) throw bad('species.optionRef', 'option of another species');
  return { ref: choiceRef, optionRef, label: label(o.label, 'species.label', choiceRef) };
}

function classRow(value: unknown, path: string): GuidedClass {
  const o = object(value, path, ['classId', 'level', 'subclass']);
  const { classId, level } = o;
  if (classId !== null && (typeof classId !== 'string' || !isClassId(classId))) throw bad(`${path}.classId`, 'unknown class');
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > MAX_CHARACTER_LEVEL) {
    throw bad(`${path}.level`, 'not a level');
  }
  const subclass = origin(o.subclass, `${path}.subclass`);
  if (subclass !== null && classId === null) throw bad(`${path}.subclass`, 'a subclass without a class');
  return { key: newKey('class'), classId, level, subclass };
}

function classes(value: unknown): GuidedClass[] {
  if (!Array.isArray(value) || value.length === 0) throw bad('classes', 'not a list of classes');
  const rows = value.map((row, i) => classRow(row, `classes[${i}]`));
  const chosen = rows.flatMap((row) => row.classId ?? []);
  if (new Set(chosen).size !== chosen.length) throw bad('classes', 'listed twice');
  if (rows.reduce((sum, row) => sum + row.level, 0) > MAX_CHARACTER_LEVEL) throw bad('classes', 'too many levels');
  return rows;
}

function alignment(value: unknown): GuidedChoices['alignment'] {
  if (value === null) return null;
  const found = ALIGNMENTS.find((a) => a === value);
  if (!found) throw bad('alignment', 'unknown value');
  return found;
}

/** Written by the steps after the first ones: a draft from before them has none, and gets the empty value. */
const OPTIONAL_CHOICES = ['speciesSkill', 'raceSkills', 'classSkills', 'classOptions', 'backgroundTool', 'languages', 'abilityMethod', 'abilityScores', 'boost', 'raceBonus', 'cantrips', 'spells', 'equipment', 'weapons'] as const;

/** Reads the stored choices, everything checked; throws a `DraftReadError`. The rows get new keys. */
export function parseChoices(version: number, json: string): GuidedChoices {
  if (version !== DRAFT_VERSION) throw new DraftReadError('version', `Draft version ${version}`);
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    throw bad('json', e instanceof Error ? e.message : String(e));
  }
  const o = object(raw, 'draft', ['classes', 'species', 'background', 'alignment', ...TEXT_CHOICES], OPTIONAL_CHOICES);
  const defaults = emptyChoices();
  const method = o.abilityMethod ?? null;
  if (method !== null && !ABILITY_METHODS.some((m) => m === method)) throw bad('abilityMethod', 'unknown value');
  return {
    classes: classes(o.classes),
    species: species(o.species),
    background: origin(o.background, 'background'),
    alignment: alignment(o.alignment),
    speciesSkill: o.speciesSkill === undefined || o.speciesSkill === null ? null : skill(o.speciesSkill, 'speciesSkill'),
    raceSkills: o.raceSkills === undefined ? [] : (list(o.raceSkills, 'raceSkills', MAX_PICKS, isSkillId) as SkillId[]),
    classSkills: o.classSkills === undefined ? defaults.classSkills : (list(o.classSkills, 'classSkills', MAX_PICKS, isSkillId) as GuidedChoices['classSkills']),
    classOptions: o.classOptions === undefined ? defaults.classOptions : classOptions(o.classOptions),
    backgroundTool: o.backgroundTool === undefined ? '' : string(o.backgroundTool, 'backgroundTool'),
    languages: o.languages === undefined ? [] : list(o.languages, 'languages', MAX_PICKS, isStandardLanguage),
    abilityMethod: method as GuidedChoices['abilityMethod'],
    abilityScores: o.abilityScores === undefined ? defaults.abilityScores : scores(o.abilityScores),
    boost: o.boost === undefined ? null : boost(o.boost),
    raceBonus: o.raceBonus === undefined ? {} : raceBonus(o.raceBonus),
    cantrips: o.cantrips === undefined ? [] : list(o.cantrips, 'cantrips', MAX_SPELL_PICKS),
    spells: o.spells === undefined ? [] : list(o.spells, 'spells', MAX_SPELL_PICKS),
    equipment: o.equipment === undefined ? emptyEquipmentChoice() : equipment(o.equipment),
    weapons: o.weapons === undefined ? [] : list(o.weapons, 'weapons', MAX_PICKS, (id) => findWeapon(id) !== null),
    name: string(o.name, 'name'),
    appearance: string(o.appearance, 'appearance'),
    personality: string(o.personality, 'personality'),
    backstory: string(o.backstory, 'backstory'),
  };
}
