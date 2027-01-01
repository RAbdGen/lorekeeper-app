import {
  COINS,
  PROFICIENCY_KINDS,
  type Alignment,
  type Character,
  type CharacterAttackInput,
  type CharacterEdition,
  type CharacterPatch,
  type Coin,
  type FeatureRecovery,
  type FeatureSource,
  type OriginalTexts,
  type ProficiencyKind,
  type SpellRuleset,
} from '../../db/characters';
import type { CustomOriginUse } from '../../db/customOrigins';
import { customRefId } from '../../db/originRefs';
import type { OriginLookup } from '../origins/catalog';
import { backgroundChoiceKeys, speciesChoiceKeys, subclassChoiceKeys, textIsOneOf } from '../origins/match';
import { ABILITIES, MAX_ABILITY_SCORE, MIN_ABILITY_SCORE, abilityModifier, type Ability, type AbilityScores } from '../../rules/abilities';
import { DEFAULT_ATTACK_BUILD, inferAttackBuild, type AttackBuild } from '../../rules/attacks';
import type { ResourceId } from '../../rules/classResources';
import type { ClassId } from '../../rules/classes';
import { feetToMeters, metersToFeet } from '../../rules/combat';
import { NO_DEFENSES, type Defenses } from '../../rules/defenses';
import { fixedHitPointMax } from '../../rules/hitPoints';
import { MAX_CHARACTER_LEVEL } from '../../rules/proficiency';
import type { FeatureBonus } from '../../rules/featureBonus';
import { SKILL_IDS, type ProficiencyRank, type SkillId } from '../../rules/skills';
import { MAX_SPELL_LEVEL } from '../../rules/spellcasting';

/**
 * Form state of the create / edit screen. Number fields are kept as typed
 * text, so that an empty or half-typed value is not coerced while editing;
 * `validateDraft` turns the draft into a repository patch or a list of
 * errors. Empty override fields mean "computed by the rules".
 */
export type SpeedUnit = 'ft' | 'm';

export interface ClassDraft {
  /** Stable React key. */
  key: string;
  classId: ClassId | null;
  /** Free text (imported sheets), or the label snapshot of `subclassRef`. */
  subclass: string;
  /** Catalog or custom subclass (see `src/db/originRefs.ts`); null = only the text. */
  subclassRef: string | null;
  /**
   * Original text that is not stored yet (read from a file, or a free text a choice replaced): it belongs
   * to the row and follows its class until the save. The stored ones are in `originals`, by class.
   */
  original: string | null;
  level: string;
  spellSaveDcOverride: string;
  spellAttackOverride: string;
}

export interface FeatureDraft {
  key: string;
  id?: number;
  name: string;
  description: string;
  source: FeatureSource;
  maxUses: string;
  recovery: FeatureRecovery | null;
  /** Points of a class resource it spends; `amount` as typed. */
  cost: { resource: ResourceId; amount: string } | null;
  /** What it adds to the attacks. */
  bonus: FeatureBonus | null;
}

export interface AttackDraft {
  key: string;
  id?: number;
  name: string;
  attackBonus: string;
  damage: string;
  damageType: string;
  notes: string;
  /** Set: worked out from the sheet, and the three fields above are not used. Its magic bonus is typed apart. */
  build: AttackBuild | null;
  magicBonus: string;
}

export interface CharacterDraft {
  name: string;
  /**
   * Free text of species and background: the value of an imported sheet, or the label snapshot of the
   * chosen ref (kept as the display fallback). The refs are set by the pickers.
   */
  species: string;
  background: string;
  speciesRef: string | null;
  speciesOptionRef: string | null;
  backgroundRef: string | null;
  /** What the sheet said: a choice or a clear never changes one, they only add a missing one (see `OriginalTexts`). */
  originals: OriginalTexts;
  alignment: Alignment | null;
  edition: CharacterEdition;
  spellRuleset: SpellRuleset;
  /** True once the user picked the spell ruleset: the edition then stops driving it. */
  spellRulesetChosen: boolean;
  abilities: Record<Ability, string>;
  classes: ClassDraft[];
  hpMax: string;
  xp: string;
  armorClassOverride: string;
  /** In `SpeedUnit` of the form (meters in French). */
  speed: string;
  initiativeBonus: string;
  passivePerceptionOverride: string;
  inspiration: boolean;
  savingThrows: Record<Ability, { proficient: boolean; override: string }>;
  skills: Record<SkillId, { rank: ProficiencyRank; override: string }>;
  /** One entry per line or comma. */
  proficiencies: Record<ProficiencyKind, string>;
  features: FeatureDraft[];
  attacks: AttackDraft[];
  /** Metamagic options it knows, by SRD id. */
  metamagic: string[];
  /** What it wears; the effects are changed on the play screen. */
  defenses: Defenses;
  coins: Record<Coin, string>;
  /** Index 0 = level 1 slots. */
  slotOverrides: string[];
  pactSlotsMax: string;
  pactSlotLevel: string;
  equipment: string;
  appearance: string;
  personality: string;
  backstory: string;
  notes: string;
}

let keySeed = 0;
export function newKey(prefix: string): string {
  keySeed += 1;
  return `${prefix}-${keySeed}`;
}

const text = (value: number | null | undefined): string => (value == null ? '' : String(value));

export function formatSpeed(feet: number, unit: SpeedUnit): string {
  return unit === 'ft' ? String(feet) : String(feetToMeters(feet));
}

export function emptyClassDraft(classId: ClassId | null = null): ClassDraft {
  return {
    key: newKey('class'),
    classId,
    subclass: '',
    subclassRef: null,
    original: null,
    level: '1',
    spellSaveDcOverride: '',
    spellAttackOverride: '',
  };
}

export function emptyFeatureDraft(): FeatureDraft {
  return { key: newKey('feature'), name: '', description: '', source: 'class', maxUses: '', recovery: null, cost: null, bonus: null };
}

export function emptyAttackDraft(): AttackDraft {
  return { key: newKey('attack'), name: '', attackBonus: '', damage: '', damageType: '', notes: '', build: null, magicBonus: '' };
}

/** An attack typed by hand, now worked out from the sheet with the same numbers where it can. */
export function typedAttackBuild(attack: AttackDraft, scores: AbilityScores, proficiency: number): Partial<AttackDraft> {
  const bonus = parseInteger(attack.attackBonus);
  const build = inferAttackBuild({ ...attack, attackBonus: Number.isNaN(bonus) ? null : bonus }, scores, proficiency);
  return { build, magicBonus: build.attackBonus === 0 ? '' : String(build.attackBonus) };
}

/** The classes chosen so far, as the rules read them. */
export const draftLevels = (draft: Pick<CharacterDraft, 'classes'>): { classId: ClassId; level: number; subclassRef: string | null }[] =>
  draft.classes.flatMap((c) => (c.classId ? [{ classId: c.classId, level: parseInteger(c.level) || 1, subclassRef: c.subclassRef }] : []));

/** An armor chosen replaces the total typed, and the other way round. */
export const setDraftArmor = (draft: CharacterDraft, armor: string | null): CharacterDraft => ({
  ...draft,
  armorClassOverride: armor === null ? draft.armorClassOverride : '',
  defenses: { ...draft.defenses, armor },
});
export const setDraftArmorClass = (draft: CharacterDraft, armorClassOverride: string): CharacterDraft => ({
  ...draft,
  armorClassOverride,
  defenses: armorClassOverride.trim() === '' ? draft.defenses : { ...draft.defenses, armor: null },
});

/** The other way: the current numbers, to type over. */
export function fixAttackDraft(bonus: number | null, damage: string): Partial<AttackDraft> {
  return { build: null, magicBonus: '', attackBonus: bonus === null ? '' : String(bonus), damage, damageType: '' };
}

export function emptyDraft(unit: SpeedUnit): CharacterDraft {
  return {
    name: '',
    species: '',
    background: '',
    speciesRef: null,
    speciesOptionRef: null,
    backgroundRef: null,
    originals: { species: null, background: null, subclasses: {} },
    alignment: null,
    edition: '2024',
    spellRuleset: '2024',
    spellRulesetChosen: false,
    abilities: Object.fromEntries(ABILITIES.map((a) => [a, '10'])) as Record<Ability, string>,
    classes: [emptyClassDraft()],
    hpMax: '',
    xp: '',
    armorClassOverride: '',
    speed: formatSpeed(30, unit),
    initiativeBonus: '',
    passivePerceptionOverride: '',
    inspiration: false,
    savingThrows: Object.fromEntries(ABILITIES.map((a) => [a, { proficient: false, override: '' }])) as CharacterDraft['savingThrows'],
    skills: Object.fromEntries(SKILL_IDS.map((s) => [s, { rank: 0, override: '' }])) as CharacterDraft['skills'],
    proficiencies: { language: '', weapon: '', armor: '', tool: '' },
    features: [],
    attacks: [],
    metamagic: [],
    defenses: NO_DEFENSES,
    coins: { cp: '', sp: '', ep: '', gp: '', pp: '' },
    slotOverrides: Array.from({ length: MAX_SPELL_LEVEL }, () => ''),
    pactSlotsMax: '',
    pactSlotLevel: '',
    equipment: '',
    appearance: '',
    personality: '',
    backstory: '',
    notes: '',
  };
}

/**
 * Changes the rules edition. Until the user picks a spell ruleset themselves,
 * it follows the edition: a 2014 sheet most likely plays with 2014 spells,
 * and a wrong default would hide every spell they need. Once chosen
 * (including 'homebrew'), it is left alone.
 */
export function setDraftEdition(draft: CharacterDraft, edition: CharacterEdition): CharacterDraft {
  return draft.spellRulesetChosen ? { ...draft, edition } : { ...draft, edition, spellRuleset: edition };
}

/**
 * A free text is about to leave the field (choice, clear): it becomes the original text when there is none,
 * so that "Restore" can bring it back. The label of a ref is never one.
 */
const keptOriginal = (original: string | null, ref: string | null, value: string): string | null =>
  original ?? (ref === null ? value.trim() || null : null);

const keepSpecies = (d: CharacterDraft): OriginalTexts => ({
  ...d.originals,
  species: keptOriginal(d.originals.species, d.speciesRef, d.species),
});
const keepBackground = (d: CharacterDraft): OriginalTexts => ({
  ...d.originals,
  background: keptOriginal(d.originals.background, d.backgroundRef, d.background),
});
/** Null when the class already has a stored original. */
const keepSubclass = (d: CharacterDraft, c: ClassDraft): string | null =>
  c.original ?? (originalSubclass(d, c) === null ? keptOriginal(null, c.subclassRef, c.subclass) : null);

const mapClass = (d: CharacterDraft, key: string, change: (c: ClassDraft) => ClassDraft): CharacterDraft => ({
  ...d,
  classes: d.classes.map((c) => (c.key === key ? change(c) : c)),
});

/** A species (and option) chosen in the picker; `label` becomes the text fallback. */
export function setDraftSpecies(
  draft: CharacterDraft,
  speciesRef: string,
  optionRef: string | null,
  label: string,
): CharacterDraft {
  return { ...draft, originals: keepSpecies(draft), speciesRef, speciesOptionRef: optionRef, species: label };
}

export function setDraftBackground(draft: CharacterDraft, backgroundRef: string, label: string): CharacterDraft {
  return { ...draft, originals: keepBackground(draft), backgroundRef, background: label };
}

export function setDraftSubclass(draft: CharacterDraft, classKey: string, subclassRef: string, label: string): CharacterDraft {
  return mapClass(draft, classKey, (c) => ({ ...c, original: keepSubclass(draft, c), subclassRef, subclass: label }));
}

/** Original subclass text of a row: its own, else the stored one of its current class. */
export function originalSubclass(draft: CharacterDraft, row: Pick<ClassDraft, 'classId' | 'original'>): string | null {
  return row.original ?? (row.classId ? (draft.originals.subclasses[row.classId] ?? null) : null);
}

/**
 * The original texts the form offers back ("On the sheet: X, Restore"). Not one that says the same thing as
 * the choice now made: "Évocateur" on a sheet, and the evoker subclass chosen, is one and the same, there is
 * nothing to restore. Display only: the stored original texts never change.
 */
export interface OfferedOriginals {
  species: string | null;
  background: string | null;
  /** By row key. */
  subclasses: Record<string, string | null>;
}

export function offeredOriginals(draft: CharacterDraft, lookup: OriginLookup): OfferedOriginals {
  const offer = (original: string | null, keys: ReadonlySet<string>): string | null =>
    original !== null && textIsOneOf(keys, original) ? null : original;
  const subclasses: Record<string, string | null> = {};
  for (const c of draft.classes) {
    subclasses[c.key] = offer(originalSubclass(draft, c), subclassChoiceKeys(lookup, c.subclassRef, c.classId));
  }
  return {
    species: offer(draft.originals.species, speciesChoiceKeys(lookup, draft.speciesRef, draft.speciesOptionRef)),
    background: offer(draft.originals.background, backgroundChoiceKeys(lookup, draft.backgroundRef)),
    subclasses,
  };
}

/** "Back to the sheet's text": the choice goes, the original text is the value again. */
export function restoreDraftSpecies(draft: CharacterDraft): CharacterDraft {
  return { ...draft, species: draft.originals.species ?? '', speciesRef: null, speciesOptionRef: null };
}

export function restoreDraftBackground(draft: CharacterDraft): CharacterDraft {
  return { ...draft, background: draft.originals.background ?? '', backgroundRef: null };
}

export function restoreDraftSubclass(draft: CharacterDraft, classKey: string): CharacterDraft {
  return mapClass(draft, classKey, (c) => ({ ...c, subclass: originalSubclass(draft, c) ?? '', subclassRef: null }));
}

/** "Clear the choice": the ref and its text both go. The original text of the sheet stays. */
export function clearDraftSpecies(draft: CharacterDraft): CharacterDraft {
  return { ...draft, originals: keepSpecies(draft), species: '', speciesRef: null, speciesOptionRef: null };
}

export function clearDraftBackground(draft: CharacterDraft): CharacterDraft {
  return { ...draft, originals: keepBackground(draft), background: '', backgroundRef: null };
}

export function clearDraftSubclass(draft: CharacterDraft, classKey: string): CharacterDraft {
  return mapClass(draft, classKey, (c) => ({ ...c, original: keepSubclass(draft, c), subclass: '', subclassRef: null }));
}

/**
 * Changes the class of a row. The label of a chosen subclass means nothing for another class, so it goes; a
 * typed or imported text stays, and so does the original text of a row not saved yet (the class read from
 * the file was wrong, not the text).
 */
export function setDraftClass(draft: CharacterDraft, classKey: string, classId: ClassId): CharacterDraft {
  return mapClass(draft, classKey, (c) =>
    c.classId === classId ? c : { ...c, classId, ...(c.subclassRef !== null ? { subclass: '', subclassRef: null } : null) },
  );
}

/** Removes a row. Its text stays an original of its class, offered again if the class comes back. */
export function removeDraftClass(draft: CharacterDraft, classKey: string): CharacterDraft {
  const row = draft.classes.find((c) => c.key === classKey);
  const classes = draft.classes.filter((c) => c.key !== classKey);
  const kept = row ? keepSubclass(draft, row) : null;
  if (!row?.classId || kept === null || draft.originals.subclasses[row.classId] !== undefined) return { ...draft, classes };
  return { ...draft, classes, originals: { ...draft.originals, subclasses: { ...draft.originals.subclasses, [row.classId]: kept } } };
}

export interface MissingRefsOptions {
  /** Highest custom id given when `existing` was read: a higher one is newer than the list, not deleted. */
  newest?: number;
  /** The text to keep instead of the one of the draft, which may be older than the name the deletion kept. */
  label?: (use: CustomOriginUse) => string;
}

/**
 * The draft without the refs to custom options that no longer exist: one can be deleted from the pickers
 * while a draft points to it, and saving a dangling ref is refused. As on the stored sheets (see
 * `deleteCustomOrigin`), the name stays as text and becomes the original text of a field that has none; a
 * missing species option frees the species too, its text names both. The same draft when nothing is missing.
 */
export function dropMissingCustomRefs(
  draft: CharacterDraft,
  existing: ReadonlySet<number>,
  { newest = Infinity, label }: MissingRefsOptions = {},
): CharacterDraft {
  const missing = (ref: string | null): ref is string => {
    const id = customRefId(ref);
    return id !== null && id <= newest && !existing.has(id);
  };
  const named = (use: CustomOriginUse, text: string) => label?.(use).trim() || text;
  let next = draft;
  if (draft.speciesRef !== null && (missing(draft.speciesRef) || missing(draft.speciesOptionRef))) {
    const { speciesRef, speciesOptionRef } = draft;
    const species = named({ field: 'species', species: draft.species, speciesRef, speciesOptionRef }, draft.species);
    next = { ...next, species, speciesRef: null, speciesOptionRef: null };
    next = { ...next, originals: keepSpecies(next) };
  }
  if (missing(draft.backgroundRef)) {
    const { backgroundRef } = draft;
    const background = named({ field: 'background', background: draft.background, backgroundRef }, draft.background);
    next = { ...next, background, backgroundRef: null };
    next = { ...next, originals: keepBackground(next) };
  }
  for (const c of draft.classes) {
    const { classId, subclassRef } = c;
    if (!missing(subclassRef)) continue;
    const subclass = classId ? named({ field: 'subclass', subclass: c.subclass, subclassRef, classId }, c.subclass) : c.subclass;
    const freed = { ...c, subclass, subclassRef: null };
    next = mapClass(next, c.key, () => ({ ...freed, original: keepSubclass(draft, freed) }));
  }
  return next;
}

/** The originals to store: the known ones, and those of the rows not saved yet under the class they have now. */
function draftOriginals(draft: CharacterDraft): OriginalTexts {
  const subclasses = { ...draft.originals.subclasses };
  for (const c of draft.classes) if (c.classId && c.original !== null) subclasses[c.classId] = c.original;
  return { ...draft.originals, subclasses };
}

/** The user picks the spell ruleset: the edition no longer drives it. */
export function setDraftSpellRuleset(draft: CharacterDraft, spellRuleset: SpellRuleset): CharacterDraft {
  return { ...draft, spellRuleset, spellRulesetChosen: true };
}

export function draftFromCharacter(c: Character, unit: SpeedUnit): CharacterDraft {
  return {
    name: c.name,
    species: c.species,
    background: c.background,
    speciesRef: c.speciesRef,
    speciesOptionRef: c.speciesOptionRef,
    backgroundRef: c.backgroundRef,
    originals: c.originals,
    alignment: c.alignment,
    edition: c.edition,
    spellRuleset: c.spellRuleset,
    // Heuristic: only the stored value is known, not whether it was picked. A value that differs from the
    // edition was certainly deliberate, so it is kept when the edition changes. A choice equal to the edition
    // is indistinguishable from "still following the edition", so it is forgotten on reload (accepted).
    spellRulesetChosen: c.spellRuleset !== c.edition,
    abilities: Object.fromEntries(ABILITIES.map((a) => [a, String(c.abilities[a])])) as Record<Ability, string>,
    classes:
      c.classes.length > 0
        ? c.classes.map((k) => ({
            key: newKey('class'),
            classId: k.classId,
            subclass: k.subclass ?? '',
            subclassRef: k.subclassRef,
            original: null,
            level: String(k.level),
            spellSaveDcOverride: text(k.spellSaveDcOverride),
            spellAttackOverride: text(k.spellAttackOverride),
          }))
        : [emptyClassDraft()],
    hpMax: String(c.hpMax),
    xp: c.xp === 0 ? '' : String(c.xp),
    armorClassOverride: text(c.armorClassOverride),
    speed: formatSpeed(c.speedFt, unit),
    initiativeBonus: c.initiativeBonus === 0 ? '' : String(c.initiativeBonus),
    passivePerceptionOverride: text(c.passivePerceptionOverride),
    inspiration: c.inspiration,
    savingThrows: Object.fromEntries(
      ABILITIES.map((a) => [a, { proficient: c.savingThrows[a].proficient, override: text(c.savingThrows[a].override) }]),
    ) as CharacterDraft['savingThrows'],
    skills: Object.fromEntries(
      SKILL_IDS.map((s) => [s, { rank: c.skills[s].rank, override: text(c.skills[s].override) }]),
    ) as CharacterDraft['skills'],
    proficiencies: Object.fromEntries(
      PROFICIENCY_KINDS.map((k) => [k, c.proficiencies[k].join(', ')]),
    ) as CharacterDraft['proficiencies'],
    features: c.features.map((f) => ({
      key: newKey('feature'),
      id: f.id,
      name: f.name,
      description: f.description,
      source: f.source,
      maxUses: text(f.maxUses),
      recovery: f.recovery,
      cost: f.cost && { resource: f.cost.resource, amount: String(f.cost.amount) },
      bonus: f.bonus,
    })),
    attacks: c.attacks.map((a) => ({
      key: newKey('attack'),
      id: a.id,
      name: a.name,
      attackBonus: text(a.attackBonus),
      damage: a.damage,
      damageType: a.damageType,
      notes: a.notes,
      build: a.build,
      magicBonus: a.build && a.build.attackBonus !== 0 ? String(a.build.attackBonus) : '',
    })),
    metamagic: c.metamagic,
    defenses: c.defenses,
    coins: Object.fromEntries(COINS.map((coin) => [coin, c.coins[coin] === 0 ? '' : String(c.coins[coin])])) as Record<
      Coin,
      string
    >,
    slotOverrides: c.slotOverrides.slots.map(text),
    pactSlotsMax: text(c.slotOverrides.pact?.max),
    pactSlotLevel: text(c.slotOverrides.pact?.slotLevel),
    equipment: c.equipment,
    appearance: c.appearance,
    personality: c.personality,
    backstory: c.backstory,
    notes: c.notes,
  };
}

// ---------------------------------------------------------------------------
// Parsing

/** Integer from typed text: accepts "+3", "-3" and the true minus sign. NaN when not an integer. */
export function parseInteger(raw: string): number {
  const cleaned = raw.trim().replace(/−/g, '-').replace(/^\+/, '').replace(/[\s  ]/g, '');
  return /^-?\d+$/.test(cleaned) ? Number(cleaned) : NaN;
}

/** Decimal number with a dot or a comma. NaN when invalid. */
export function parseDecimal(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
}

/** Splits a free-text list on commas, semicolons and new lines. */
export function splitList(raw: string): string[] {
  return raw
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

export type FormErrorCode =
  | 'required'
  | 'integer'
  | 'range'
  | 'number'
  | 'noClass'
  | 'classRequired'
  | 'duplicateClass'
  | 'totalLevel'
  | 'pactIncomplete';

export interface FormError {
  code: FormErrorCode;
  min?: number;
  max?: number;
}

/** Keyed by field path: `name`, `abilities.strength`, `classes.0.level`, `features.2.name`… */
export type FormErrors = Record<string, FormError>;

export type DraftResult =
  | { ok: true; patch: CharacterPatch & { name: string; hpMax: number; originals: OriginalTexts } }
  | { ok: false; errors: FormErrors };

class Collector {
  readonly errors: FormErrors = {};

  int(path: string, raw: string, min: number, max: number, required: true): number;
  int(path: string, raw: string, min: number, max: number, required?: false): number | null;
  int(path: string, raw: string, min: number, max: number, required = false): number | null {
    if (raw.trim() === '') {
      if (required) this.errors[path] = { code: 'required' };
      return null;
    }
    const value = parseInteger(raw);
    if (Number.isNaN(value)) {
      this.errors[path] = { code: 'integer' };
      return null;
    }
    if (value < min || value > max) {
      this.errors[path] = { code: 'range', min, max };
      return null;
    }
    return value;
  }
}

/** Fixed-value Hit Point maximum for the classes of the draft, or null if they are not valid yet. */
export function suggestedHpMax(draft: CharacterDraft): number | null {
  const con = parseInteger(draft.abilities.constitution);
  if (Number.isNaN(con) || con < MIN_ABILITY_SCORE || con > MAX_ABILITY_SCORE) return null;
  const classes = [];
  for (const c of draft.classes) {
    const level = parseInteger(c.level);
    if (!c.classId || Number.isNaN(level) || level < 1 || level > MAX_CHARACTER_LEVEL) return null;
    classes.push({ classId: c.classId, level });
  }
  if (classes.length === 0) return null;
  return fixedHitPointMax(classes, abilityModifier(con));
}

export function totalDraftLevel(draft: CharacterDraft): number {
  return draft.classes.reduce((sum, c) => {
    const level = parseInteger(c.level);
    return sum + (Number.isNaN(level) ? 0 : level);
  }, 0);
}

/**
 * Checks the draft as the user sees it (abilities 1–30, levels 1–20 and at
 * most 20 in total, at least one class…) and builds the full patch: every
 * collection is given, so that saving replaces the stored sheet.
 */
export function validateDraft(draft: CharacterDraft, unit: SpeedUnit): DraftResult {
  const v = new Collector();
  const name = draft.name.trim();
  if (name === '') v.errors.name = { code: 'required' };

  const abilities = {} as Record<Ability, number>;
  for (const ability of ABILITIES) {
    abilities[ability] = v.int(`abilities.${ability}`, draft.abilities[ability], MIN_ABILITY_SCORE, MAX_ABILITY_SCORE, true);
  }

  // Classes
  if (draft.classes.length === 0) v.errors.classes = { code: 'noClass' };
  const seen = new Set<ClassId>();
  let total = 0;
  const classes = draft.classes.map((c, i) => {
    if (!c.classId) v.errors[`classes.${i}.classId`] = { code: 'classRequired' };
    else if (seen.has(c.classId)) v.errors[`classes.${i}.classId`] = { code: 'duplicateClass' };
    else seen.add(c.classId);
    const level = v.int(`classes.${i}.level`, c.level, 1, MAX_CHARACTER_LEVEL, true);
    total += level ?? 0;
    return {
      classId: c.classId as ClassId,
      subclass: c.subclass.trim() || null,
      subclassRef: c.subclassRef,
      level: level ?? 1,
      spellSaveDcOverride: v.int(`classes.${i}.spellSaveDcOverride`, c.spellSaveDcOverride, 0, 99),
      spellAttackOverride: v.int(`classes.${i}.spellAttackOverride`, c.spellAttackOverride, -99, 99),
    };
  });
  if (total > MAX_CHARACTER_LEVEL) v.errors.classes = { code: 'totalLevel', max: MAX_CHARACTER_LEVEL };

  // Combat
  const hpMax = v.int('hpMax', draft.hpMax, 1, 9_999, true);
  const xp = v.int('xp', draft.xp, 0, 1_000_000_000) ?? 0;
  const armorClassOverride = v.int('armorClassOverride', draft.armorClassOverride, 0, 99);
  let speedFt = 0;
  if (draft.speed.trim() === '') v.errors.speed = { code: 'required' };
  else if (unit === 'ft') speedFt = v.int('speed', draft.speed, 0, 999, true);
  else {
    const meters = parseDecimal(draft.speed);
    if (Number.isNaN(meters)) v.errors.speed = { code: 'number' };
    else if (metersToFeet(meters) > 999) v.errors.speed = { code: 'range', min: 0, max: Math.floor(feetToMeters(999)) };
    else speedFt = metersToFeet(meters);
  }
  const initiativeBonus = v.int('initiativeBonus', draft.initiativeBonus, -99, 99) ?? 0;
  const passivePerceptionOverride = v.int('passivePerceptionOverride', draft.passivePerceptionOverride, 0, 99);

  const savingThrows: NonNullable<CharacterPatch['savingThrows']> = {};
  for (const ability of ABILITIES) {
    const s = draft.savingThrows[ability];
    savingThrows[ability] = { proficient: s.proficient, override: v.int(`savingThrows.${ability}`, s.override, -99, 99) };
  }
  const skills: NonNullable<CharacterPatch['skills']> = {};
  for (const skill of SKILL_IDS) {
    const s = draft.skills[skill];
    skills[skill] = { rank: s.rank, override: v.int(`skills.${skill}`, s.override, -99, 99) };
  }

  const proficiencies = Object.fromEntries(
    PROFICIENCY_KINDS.map((kind) => [kind, splitList(draft.proficiencies[kind])]),
  ) as Record<ProficiencyKind, string[]>;

  // Lists: a row left completely empty is dropped, a started one needs a name.
  const features = draft.features.flatMap((f, i) => {
    const blank = f.name.trim() === '' && f.description.trim() === '' && f.maxUses.trim() === '' && !f.bonus;
    if (blank) return [];
    if (f.name.trim() === '') v.errors[`features.${i}.name`] = { code: 'required' };
    const maxUses = v.int(`features.${i}.maxUses`, f.maxUses, 1, 99);
    return [
      {
        id: f.id,
        name: f.name.trim(),
        description: f.description.trim(),
        source: f.source,
        maxUses,
        recovery: maxUses === null ? null : f.recovery,
        cost: f.cost && { resource: f.cost.resource, amount: v.int(`features.${i}.cost`, f.cost.amount, 1, 99, true) },
        bonus: f.bonus,
      },
    ];
  });
  const attacks = draft.attacks.flatMap((a, i): CharacterAttackInput[] => {
    // A computed attack left as it was added counts as empty too.
    const typed = a.build ? [a.magicBonus] : [a.attackBonus, a.damage, a.damageType];
    const blank =
      [a.name, a.notes, ...typed].every((s) => s.trim() === '') && (!a.build || JSON.stringify(a.build) === JSON.stringify(DEFAULT_ATTACK_BUILD));
    if (blank) return [];
    if (a.name.trim() === '') v.errors[`attacks.${i}.name`] = { code: 'required' };
    if (a.build) {
      const attackBonus = v.int(`attacks.${i}.magicBonus`, a.magicBonus, -99, 99) ?? 0;
      return [{ id: a.id, name: a.name.trim(), notes: a.notes.trim(), build: { ...a.build, attackBonus } }];
    }
    return [
      {
        id: a.id,
        name: a.name.trim(),
        attackBonus: v.int(`attacks.${i}.attackBonus`, a.attackBonus, -99, 99),
        damage: a.damage.trim(),
        damageType: a.damageType.trim(),
        notes: a.notes.trim(),
      },
    ];
  });

  const coins = {} as Record<Coin, number>;
  for (const coin of COINS) coins[coin] = v.int(`coins.${coin}`, draft.coins[coin], 0, 1_000_000_000) ?? 0;

  const slots = draft.slotOverrides.map((raw, i) => v.int(`slotOverrides.${i}`, raw, 0, 9));
  const pactMax = v.int('pactSlotsMax', draft.pactSlotsMax, 0, 9);
  const pactLevel = v.int('pactSlotLevel', draft.pactSlotLevel, 1, 5);
  if ((draft.pactSlotsMax.trim() === '') !== (draft.pactSlotLevel.trim() === '')) {
    v.errors.pactSlotsMax = { code: 'pactIncomplete' };
  }

  if (Object.keys(v.errors).length > 0) return { ok: false, errors: v.errors };
  return {
    ok: true,
    patch: {
      name,
      species: draft.species.trim(),
      background: draft.background.trim(),
      speciesRef: draft.speciesRef,
      speciesOptionRef: draft.speciesRef === null ? null : draft.speciesOptionRef,
      backgroundRef: draft.backgroundRef,
      originals: draftOriginals(draft),
      alignment: draft.alignment,
      edition: draft.edition,
      spellRuleset: draft.spellRuleset,
      abilities,
      classes,
      hpMax: hpMax as number,
      xp,
      armorClassOverride,
      speedFt,
      initiativeBonus,
      passivePerceptionOverride,
      inspiration: draft.inspiration,
      savingThrows,
      skills,
      proficiencies,
      features,
      attacks,
      metamagic: draft.metamagic,
      defenses: draft.defenses,
      coins,
      slotOverrides: {
        slots,
        pact: pactMax !== null && pactLevel !== null ? { max: pactMax, slotLevel: pactLevel as 1 | 2 | 3 | 4 | 5 } : null,
      },
      equipment: draft.equipment.trim(),
      appearance: draft.appearance.trim(),
      personality: draft.personality.trim(),
      backstory: draft.backstory.trim(),
      notes: draft.notes.trim(),
    },
  };
}

/**
 * Current Hit Points after an edit of the maximum: a character at full HP
 * stays at full HP, otherwise the current value is kept, capped at the new
 * maximum.
 */
export function hpCurrentAfterEdit(oldMax: number, oldCurrent: number, newMax: number): number {
  if (oldCurrent >= oldMax) return newMax;
  return Math.min(oldCurrent, newMax);
}

/** Next rank when the skill toggle is tapped: none → proficiency → Expertise → none. */
export function nextRank(rank: ProficiencyRank): ProficiencyRank {
  return rank === 0 ? 1 : rank === 1 ? 2 : 0;
}
