import { ABILITIES, type Ability } from '../rules/abilities';
import type { CustomResource } from '../rules/classResources';
import { customClassId, type CasterProgression, type ClassSpellcasting, type CustomClassId, type SlotTable } from '../rules/classes';
import type { UnarmoredDefense } from '../rules/combat';
import { setCustomClasses } from '../rules/customClasses';
import { HIT_DICE, type HitDie } from '../rules/hitPoints';
import { MAX_CHARACTER_LEVEL } from '../rules/proficiency';
import { SKILL_IDS, type SkillId } from '../rules/skills';
import { featuresJson, parseCustomFeatures, parseList, parseSkills, type CustomFeature, type LocalizedPair } from './customOrigins';
import { DataError, invalid, notFound } from './errors';
import type { Locale } from './spells';
import { transaction, type SqlDatabase, type SqlValue } from './types';

/**
 * The user's own classes, reusable by every character. Schema v10, see migration 010. The rules read them in memory
 * (`src/rules/customClasses.ts`): every write here refreshes that copy.
 */
export const CASTER_PROGRESSIONS = ['none', 'half', 'full', 'pact'] as const satisfies readonly CasterProgression[];

export const MAX_CLASS_SAVES = 2;

export interface CustomClassInput {
  /** At least one of the two is not empty. */
  name: LocalizedPair;
  description: LocalizedPair;
  hitDie: HitDie;
  primaryAbilities: readonly Ability[];
  /** Two at most. */
  savingThrows: readonly Ability[];
  /** `from` empty: any skill. */
  skills: { count: number; from: readonly SkillId[] };
  weapons: string;
  armor: string;
  tools: string;
  spellcasting: ClassSpellcasting;
  subclassLevel: number;
  /** By level once saved. */
  features: readonly CustomFeature[];
  /** Null: the usual Armor Class. Missing: left as it is. */
  unarmoredDefense?: UnarmoredDefense | null;
  /** Null: none. Missing: left as it is. */
  resource?: CustomResource | null;
}

export interface CustomClass extends CustomClassInput {
  id: number;
  /** `custom-<id>`, the value stored wherever a class is named. */
  classId: CustomClassId;
  createdAt: string;
  updatedAt: string;
}

/** Names of what keeps a class from being deleted, in the language asked. */
export interface CustomClassUsage {
  characters: string[];
  spells: string[];
  subclasses: string[];
}

interface CustomClassRow {
  id: number;
  name_fr: string;
  name_en: string;
  description_fr: string;
  description_en: string;
  hit_die: HitDie;
  primary_abilities: string;
  saving_throws: string;
  skill_count: number;
  skills: string;
  weapons: string;
  armor: string;
  tools: string;
  progression: CasterProgression;
  spell_ability: Ability | null;
  subclass_level: number;
  features: string;
  /** Missing before schema 13 (tests of the older migrations). */
  unarmored_defense?: string;
  resource?: string;
  /** Missing before schema 14. */
  spell_slots?: string;
  created_at: string;
  updated_at: string;
}

/** A stored list of abilities, null when the text is not one. */
export const parseAbilities = (json: string): Ability[] | null =>
  parseList(json, (v): v is Ability => (ABILITIES as readonly unknown[]).includes(v), (a) => a);

const isWithin = (value: unknown, min: number, max: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/** The JSON of a value that `isValid` accepts, or of null; undefined when the text is neither. */
function parseNullable<T>(json: string | undefined, isValid: (value: T) => boolean): T | null | undefined {
  try {
    const value = JSON.parse(json ?? 'null') as T | null;
    return value === null || (typeof value === 'object' && isValid(value)) ? value : undefined;
  } catch {
    return undefined;
  }
}

export const MAX_DEFENSE_BASE = 20;

export const parseUnarmoredDefense = (json: string | undefined) =>
  parseNullable<UnarmoredDefense>(json, (d) => isWithin(d.base, 0, MAX_DEFENSE_BASE) && parseAbilities(JSON.stringify(d.abilities ?? null)) !== null);

export const parseResource = (json: string | undefined) =>
  parseNullable<CustomResource>(
    json,
    (r) =>
      typeof r.name?.fr === 'string' &&
      typeof r.name.en === 'string' &&
      (r.name.fr.trim() !== '' || r.name.en.trim() !== '') &&
      isWithin(r.amount, 1, 99) &&
      typeof r.perLevel === 'boolean' &&
      isWithin(r.level, 1, MAX_CHARACTER_LEVEL) &&
      (r.recovery === 'short_rest' || r.recovery === 'long_rest'),
  );

export const parseSlotTable = (json: string | undefined) =>
  parseNullable<SlotTable>(
    json,
    (rows) => Array.isArray(rows) && rows.length === MAX_CHARACTER_LEVEL && rows.every((r) => typeof r === 'string' && /^[0-9]{0,9}$/.test(r)),
  );

function mapRow(row: CustomClassRow): CustomClass {
  return {
    id: row.id,
    classId: customClassId(row.id),
    name: { fr: row.name_fr, en: row.name_en },
    description: { fr: row.description_fr, en: row.description_en },
    hitDie: row.hit_die,
    primaryAbilities: parseAbilities(row.primary_abilities) ?? [],
    savingThrows: parseAbilities(row.saving_throws) ?? [],
    skills: { count: row.skill_count, from: parseSkills(row.skills) ?? [] },
    weapons: row.weapons,
    armor: row.armor,
    tools: row.tools,
    spellcasting: { progression: row.progression, ability: row.spell_ability, slots: parseSlotTable(row.spell_slots) ?? null },
    subclassLevel: row.subclass_level,
    features: parseCustomFeatures(row.features) ?? [],
    unarmoredDefense: parseUnarmoredDefense(row.unarmored_defense) ?? null,
    resource: parseResource(row.resource) ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function abilitiesJson(abilities: readonly Ability[]): string {
  const json = JSON.stringify(abilities);
  if (!parseAbilities(json)) throw invalid('Invalid abilities');
  return json;
}

/** Columns of schemas 13 and 14, each only when given. */
function extras({ unarmoredDefense: d, resource: r, spellcasting: { progression, slots } }: CustomClassInput): Record<string, SqlValue> {
  const values: Record<string, SqlValue> = {};
  if (d !== undefined) {
    values.unarmored_defense = JSON.stringify(d && { base: d.base, abilities: d.abilities });
    if (parseUnarmoredDefense(values.unarmored_defense) === undefined) throw invalid('Invalid unarmored defense');
  }
  if (r !== undefined) {
    const { amount, perLevel, level, recovery } = r ?? {};
    values.resource = JSON.stringify(r && { name: { fr: r.name.fr.trim(), en: r.name.en.trim() }, amount, perLevel, level, recovery });
    if (parseResource(values.resource) === undefined) throw invalid('Invalid resource');
  }
  if (slots !== undefined) {
    values.spell_slots = JSON.stringify(progression === 'half' || progression === 'full' ? slots : null);
    if (parseSlotTable(values.spell_slots) === undefined) throw invalid('Invalid spell slots');
  }
  return values;
}

/** The columns of a class, checked and trimmed. A class that gives more skills than it lists gives them all. */
function columns(input: CustomClassInput): Record<string, SqlValue> {
  const name = { fr: input.name.fr.trim(), en: input.name.en.trim() };
  if (name.fr === '' && name.en === '') throw invalid('A name is required (French or English)');
  if (!HIT_DICE.includes(input.hitDie)) throw invalid(`Invalid Hit Point Die: ${input.hitDie}`);
  if (input.savingThrows.length > MAX_CLASS_SAVES) throw invalid('Too many saving throws');
  const { progression, ability } = input.spellcasting;
  if (!CASTER_PROGRESSIONS.includes(progression) || (progression === 'none') !== (ability === null)) throw invalid('Invalid spellcasting');
  if (ability !== null && !ABILITIES.includes(ability)) throw invalid(`Invalid ability: ${ability}`);
  const { subclassLevel: level, skills } = input;
  if (!Number.isInteger(level) || level < 1 || level > MAX_CHARACTER_LEVEL) throw invalid(`Invalid subclass level: ${level}`);
  if (!Number.isInteger(skills.count) || skills.count < 0) throw invalid(`Invalid number of skills: ${skills.count}`);
  const skillsJson = JSON.stringify(skills.from);
  if (!parseSkills(skillsJson)) throw invalid('Invalid skills');
  return {
    name_fr: name.fr,
    name_en: name.en,
    description_fr: input.description.fr.trim(),
    description_en: input.description.en.trim(),
    hit_die: input.hitDie,
    primary_abilities: abilitiesJson(input.primaryAbilities),
    saving_throws: abilitiesJson(input.savingThrows),
    skill_count: Math.min(skills.count, skills.from.length || SKILL_IDS.length),
    skills: skillsJson,
    weapons: input.weapons.trim(),
    armor: input.armor.trim(),
    tools: input.tools.trim(),
    progression,
    spell_ability: ability,
    subclass_level: level,
    features: featuresJson(input.features),
    ...extras(input),
  };
}

/** Every class of the user, by creation. */
export async function listCustomClasses(db: SqlDatabase): Promise<CustomClass[]> {
  return (await db.getAllAsync<CustomClassRow>('SELECT * FROM custom_classes ORDER BY id', [])).map(mapRow);
}

/** Reads the classes again for the rules and the screens. */
export async function loadCustomClasses(db: SqlDatabase): Promise<void> {
  setCustomClasses(await listCustomClasses(db));
}

export async function getCustomClass(db: SqlDatabase, id: number): Promise<CustomClass | null> {
  const row = await db.getFirstAsync<CustomClassRow>('SELECT * FROM custom_classes WHERE id = ?', [id]);
  return row ? mapRow(row) : null;
}

/** The class just written, once the rules know it. */
async function written(db: SqlDatabase, id: number): Promise<CustomClass> {
  await loadCustomClasses(db);
  const found = await getCustomClass(db, id);
  if (!found) throw notFound('Custom class', id);
  return found;
}

export async function createCustomClass(db: SqlDatabase, input: CustomClassInput): Promise<CustomClass> {
  const values = columns(input);
  const run = await db.runAsync(
    `INSERT INTO custom_classes (${Object.keys(values).join(', ')}) VALUES (${Object.keys(values).map(() => '?').join(', ')})`,
    Object.values(values),
  );
  return written(db, run.lastInsertRowId);
}

/** Replaces the whole content of a class; the characters that have it follow (they hold its id). */
export async function updateCustomClass(db: SqlDatabase, id: number, input: CustomClassInput): Promise<CustomClass> {
  const values = columns(input);
  const run = await db.runAsync(
    `UPDATE custom_classes SET ${Object.keys(values).map((c) => `${c} = ?`).join(', ')},
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
    [...Object.values(values), id],
  );
  if (run.changes === 0) throw notFound('Custom class', id);
  return written(db, id);
}

/** Number of characters of each class, by id of the class; none for a class nobody has. */
export async function countCustomClassCharacters(db: SqlDatabase): Promise<Map<number, number>> {
  const rows = await db.getAllAsync<{ id: number; n: number }>(
    `SELECT k.id AS id, COUNT(*) AS n FROM custom_classes k JOIN character_classes c ON c.class = 'custom-' || k.id GROUP BY k.id`,
    [],
  );
  return new Map(rows.map(({ id, n }) => [id, n]));
}

export async function getCustomClassUsage(db: SqlDatabase, id: number, locale: Locale): Promise<CustomClassUsage> {
  const names = async (sql: string, params: SqlValue[]) => (await db.getAllAsync<{ name: string }>(sql, params)).map((r) => r.name);
  const classId = customClassId(id);
  const [own, other] = locale === 'fr' ? ['name_fr', 'name_en'] : ['name_en', 'name_fr'];
  return {
    characters: await names(
      'SELECT c.name AS name FROM characters c JOIN character_classes k ON k.character_id = c.id WHERE k.class = ? ORDER BY c.id',
      [classId],
    ),
    spells: await names(
      `SELECT (SELECT name FROM spell_translations WHERE spell_id = c.spell_id ORDER BY locale = ? DESC LIMIT 1) AS name
       FROM spell_classes c WHERE c.class = ? ORDER BY c.spell_id`,
      [locale, classId],
    ),
    subclasses: await names(
      `SELECT COALESCE(NULLIF(trim(${own}), ''), ${other}) AS name FROM custom_origins WHERE class_id = ? ORDER BY id`,
      [classId],
    ),
  };
}

/**
 * Deletes a class. Refused (`class_in_use`) while a character has it, or a spell or a subclass belongs to it. A spell
 * that a character learned through it before giving the class up stays on the sheet, with no source class.
 */
export async function deleteCustomClass(db: SqlDatabase, id: number): Promise<void> {
  const classId = customClassId(id);
  await transaction(db, async () => {
    if (!(await getCustomClass(db, id))) throw notFound('Custom class', id);
    const { characters, spells, subclasses } = await getCustomClassUsage(db, id, 'fr');
    if (characters.length + spells.length + subclasses.length > 0) throw new DataError('class_in_use', `Custom class ${id} is used`);
    // Nobody has the class any more. OR IGNORE: the character may already have the spell from no class.
    await db.runAsync('UPDATE OR IGNORE character_spells SET source_class = NULL WHERE source_class = ?', [classId]);
    await db.runAsync('DELETE FROM character_spells WHERE source_class = ?', [classId]);
    await db.runAsync('DELETE FROM custom_classes WHERE id = ?', [id]);
  });
  await loadCustomClasses(db);
}
