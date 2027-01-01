import { loadSrdClass, loadSrdClassesIndex, loadSrdFeatText, type FeatureOption, type SkillChoice, type SrdClass } from '../../data/classes';
import type { LocalizedText, OriginFeat } from '../../data/origins';
import { loadSrd51Spells } from '../../data/srd51Spells';
import { loadSrdSpells } from '../../data/srdSpells';
import type { CharacterEdition } from '../../db/characters';
import type { Locale, SrdSpellInput } from '../../db/spells';
import { ABILITIES, abilityModifier, type Ability } from '../../rules/abilities';
import { isSrdClassId, type ClassId, type SrdClassId } from '../../rules/classes';
import { getCustomClasses, spellcastingOf } from '../../rules/customClasses';
import { SKILL_IDS, type SkillId } from '../../rules/skills';
import { effectiveSpellSlots } from '../../rules/spellcasting';
import { findBackground, findCustom, findOriginFeat } from '../origins/catalog';
import type { GuidedChoices } from './choices';
import type { StepContext } from './plan';
import { raceBonuses } from './raceBonuses';

/** The guided creation goes to level 3: the subclass is the last choice every class makes by then. */
export const GUIDED_MAX_LEVEL = 3;

/**
 * 2014: level 1 only. The repository has no 2014 class tables or features (only what the SRD 5.1 gives for a
 * first level, see below), so a higher level would be a sheet the guide cannot fill in.
 */
export const maxGuidedLevel = (edition: CharacterEdition): number => (edition === '2014' ? 1 : GUIDED_MAX_LEVEL);

/** The standard languages of the SRD 5.2.1 ("Standard Languages" table). The 2024 rules: Common and two of these. */
export const STANDARD_LANGUAGES = [
  { id: 'common-sign-language', name: { en: 'Common Sign Language', fr: 'Langue des signes commune' } },
  { id: 'draconic', name: { en: 'Draconic', fr: 'Draconique' } },
  { id: 'dwarvish', name: { en: 'Dwarvish', fr: 'Nain' } },
  { id: 'elvish', name: { en: 'Elvish', fr: 'Elfique' } },
  { id: 'giant', name: { en: 'Giant', fr: 'Géant' } },
  { id: 'gnomish', name: { en: 'Gnomish', fr: 'Gnome' } },
  { id: 'goblin', name: { en: 'Goblin', fr: 'Gobelin' } },
  { id: 'halfling', name: { en: 'Halfling', fr: 'Halfelin' } },
  { id: 'orc', name: { en: 'Orc', fr: 'Orc' } },
] as const satisfies readonly { id: string; name: LocalizedText }[];
export const COMMON_LANGUAGE: LocalizedText = { en: 'Common', fr: 'Commun' };
export const LANGUAGE_PICKS = 2;
export const isStandardLanguage = (id: string): boolean => STANDARD_LANGUAGES.some((l) => l.id === id);

const ARMOR_TRAINING: Record<SrdClass['armor']['training'][number], LocalizedText> = {
  light: { en: 'Light armor', fr: 'Armures légères' },
  medium: { en: 'Medium armor', fr: 'Armures intermédiaires' },
  heavy: { en: 'Heavy armor', fr: 'Armures lourdes' },
  shield: { en: 'Shields', fr: 'Boucliers' },
};
const WEAPON_PROPERTY: Record<'finesse' | 'light', LocalizedText> = {
  finesse: { en: 'Finesse', fr: 'Finesse' },
  light: { en: 'Light', fr: 'Légère' },
};

/**
 * The weapons and armor a 2024 class trains, one entry each for the sheet's lists (no comma: the form splits on them).
 * The wording is the SRD 5.2.1 one, as on the class page; one of the user's own classes has its texts.
 */
export function classTraining(classId: ClassId, locale: Locale): { weapon: string[]; armor: string[] } {
  if (!isSrdClassId(classId)) {
    const own = getCustomClasses().get(classId);
    return { weapon: own?.weapons ? [own.weapons] : [], armor: own?.armor ? [own.armor] : [] };
  }
  const { weapons, armor } = srdClass(classId);
  const pick = (text: LocalizedText) => text[locale];
  const props = weapons.martialProperties.map((p) => pick(WEAPON_PROPERTY[p]));
  const martial = {
    none: [],
    all: [locale === 'fr' ? 'Armes de guerre' : 'Martial weapons'],
    limited: [
      locale === 'fr'
        ? `Armes de guerre dotées de la propriété ${props.join(' ou ')}`
        : `Martial weapons that have the ${props.join(' or ')} property`,
    ],
  }[weapons.martial];
  return {
    weapon: [...(weapons.simple ? [locale === 'fr' ? 'Armes courantes' : 'Simple weapons'] : []), ...martial],
    armor: armor.training.map((t) => pick(ARMOR_TRAINING[t])),
  };
}

const classes = new Map<SrdClassId, SrdClass>();
/** The SRD class, read once. */
export function srdClass(id: SrdClassId): SrdClass {
  let found = classes.get(id);
  if (!found) classes.set(id, (found = loadSrdClass(id)));
  return found;
}

/**
 * The skills a 2014 class picks from, where they differ from the 2024 SRD ones. Checked line by line against the
 * "Proficiencies" of each class in the SRD 5.1 (PDF, CC-BY-4.0): hit die, saving throws and the number of skills
 * are the same in both editions for all 12 classes; only these three lists differ (2024 Fighter adds Persuasion,
 * 2024 Rogue drops Performance, 2024 Wizard adds Nature).
 */
const SKILLS_2014: Partial<Record<SrdClassId, SkillId[]>> = {
  fighter: ['acrobatics', 'animal-handling', 'athletics', 'history', 'insight', 'intimidation', 'perception', 'survival'],
  rogue: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleight-of-hand', 'stealth'],
  wizard: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion'],
};

/** The skills a class gives to pick, in the rules of the edition. */
export function classSkillChoice(edition: CharacterEdition, classId: ClassId): SkillChoice {
  if (!isSrdClassId(classId)) {
    // The same in both editions; no list means any skill.
    const own = getCustomClasses().get(classId)?.skills;
    return { count: own?.count ?? 0, from: own?.from.length ? [...own.from] : [...SKILL_IDS] };
  }
  const { skills } = srdClass(classId);
  const from = edition === '2014' ? SKILLS_2014[classId] : undefined;
  return from ? { count: skills.count, from } : skills;
}

/** The class the guided creation walks through: the first row. */
export function primaryClass({ classes: rows }: GuidedChoices): { classId: ClassId; level: number } | null {
  const row = rows[0];
  // One of the user's own deleted since it was chosen is no class: `reconcileChoices` then clears it.
  if (!row?.classId || !(isSrdClassId(row.classId) || getCustomClasses().has(row.classId))) return null;
  return { classId: row.classId, level: row.level };
}

/** The class whose spells are picked: the chosen one, or the one that a subclass of the user names. */
export const spellListClass = ({ classes: [{ subclass }] }: GuidedChoices, classId: ClassId): ClassId =>
  spellcastingOf(classId, subclass?.ref).list ?? classId;

/** A class choice the SRD data structures: one option of a feature, a feat, or some options of a list. */
export interface ClassChoiceSpec {
  /** Key of `GuidedChoices.classOptions`: the feature id (`divine-order`, `fighting-style`, `eldritch-invocations`). */
  id: string;
  kind: 'option' | 'feat' | 'list';
  name: LocalizedText;
  count: number;
  options: { id: string; name: LocalizedText; text: LocalizedText; requires: LocalizedText | null }[];
}

const fromOption = (o: FeatureOption) => ({ id: o.id, name: o.name, text: o.text, requires: null });

/**
 * The choices of the class up to `level` that the data gives in structured form: features that make one pick
 * (Divine Order, Primal Order), the Fighting Style feat, and the lists whose count is a column of the class
 * table (Eldritch Invocations). Metamagic, Weapon Mastery, Expertise and the like are not here.
 */
export function classChoiceSpecs(classId: ClassId, level: number, edition: CharacterEdition = '2024'): ClassChoiceSpec[] {
  // No 2014 class features in the data: they are noted on the sheet. The user's own classes have no options.
  if (edition === '2014' || !isSrdClassId(classId)) return [];
  const cls = srdClass(classId);
  const row = cls.levels.find((l) => l.level === level);
  const specs: ClassChoiceSpec[] = [];
  for (const feature of cls.features) {
    if (feature.level > level) continue;
    if (feature.options?.kind === 'choice') {
      specs.push({ id: feature.id, kind: 'option', name: feature.name, count: 1, options: feature.options.list.map(fromOption) });
    } else if (feature.feat?.category === 'fighting-style') {
      const feats = loadSrdClassesIndex().feats.filter((f) => f.category === 'fighting-style');
      const options = feats.flatMap((f) => {
        const text = loadSrdFeatText(f.id);
        return text ? [{ id: f.id, name: f.name, text, requires: null }] : [];
      });
      specs.push({ id: feature.id, kind: 'feat', name: feature.name, count: 1, options });
    } else if (feature.optionList) {
      const list = cls.optionLists.find((l) => l.id === feature.optionList);
      const count = row?.values[feature.id];
      if (!list || typeof count !== 'number') continue;
      const options = list.options
        .filter((o) => !o.prerequisite || (o.prerequisite.level <= level && o.prerequisite.option === null))
        .map((o) => ({ id: o.id, name: o.name, text: o.text, requires: o.prerequisite?.text ?? null }));
      specs.push({ id: feature.id, kind: 'list', name: feature.name, count, options });
    }
  }
  return specs;
}

/** The option of the divine / primal order that gives one more cantrip. */
const EXTRA_CANTRIP_OPTIONS: Readonly<Record<string, string>> = { 'divine-order': 'thaumaturge', 'primal-order': 'magician' };

export interface SpellCounts {
  cantrips: number;
  /** Spells known or prepared, level 1 and up. */
  spells: number;
  /** Highest spell level of the slots; 0 when there are none. */
  maxLevel: number;
  /** One of the user's own classes, or a subclass that gives spellcasting: the app does not know its numbers, so any pick is right, none included. */
  open?: boolean;
}

/** The most cantrips, or spells, a draft holds: what an `open` count allows. */
export const MAX_SPELL_PICKS = 40;

/** What the class table gives at `level`, and the extra cantrip of the order the character chose. */
export function spellCounts(classId: SrdClassId, level: number, options: Readonly<Record<string, readonly string[]>>): SpellCounts {
  const row = srdClass(classId).levels.find((l) => l.level === level);
  if (!row) return { cantrips: 0, spells: 0, maxLevel: 0 };
  const extra = Object.entries(EXTRA_CANTRIP_OPTIONS).some(([feature, option]) => options[feature]?.includes(option) && srdClass(classId).features.some((f) => f.id === feature));
  const slots = row.slots ?? [];
  const slotLevel = slots.reduce((top, n, i) => (n > 0 ? i + 1 : top), 0);
  const maxLevel = row.pact ? row.pact.slotLevel : slotLevel;
  return { cantrips: (row.cantrips ?? 0) + (extra && (row.cantrips ?? 0) > 0 ? 1 : 0), spells: row.preparedSpells ?? 0, maxLevel };
}

/**
 * What a 2014 class starts with, level 1, SRD 5.1 (the class tables and "Spellcasting"): the cantrips known, then
 * the spells known (`known`), the spellbook of six (`book`, the Wizard), or, for a class that prepares from its
 * whole list, the ability whose modifier + level (at least one) is the number prepared each day. Paladin and
 * Ranger have no spells at level 1.
 */
const SPELLS_2014_LEVEL_1: Partial<Record<ClassId, { cantrips: number } & ({ known: number } | { book: number } | { prepare: Ability })>> = {
  bard: { cantrips: 2, known: 4 },
  cleric: { cantrips: 3, prepare: 'wisdom' },
  druid: { cantrips: 2, prepare: 'wisdom' },
  sorcerer: { cantrips: 4, known: 2 },
  warlock: { cantrips: 2, known: 2 },
  wizard: { cantrips: 3, book: 6 },
};

/**
 * Cantrips and spells to pick, in the rules of the edition. 2024: the class table and the order chosen. 2014
 * (level 1): the SRD 5.1 numbers above; a class that prepares picks as many as it prepares, the Wizard fills its
 * spellbook. `ctx` gives the final ability scores for the 2014 formula.
 */
export function spellCountsFor(ctx: StepContext): SpellCounts {
  const chosen = primaryClass(ctx.choices);
  if (!chosen) return { cantrips: 0, spells: 0, maxLevel: 0 };
  const subclassRef = ctx.choices.classes[0].subclass?.ref;
  if (!isSrdClassId(chosen.classId) || spellcastingOf(chosen.classId, subclassRef).progression === 'third') {
    const { slots, pact } = effectiveSpellSlots([{ ...chosen, subclassRef }], ctx.edition);
    const maxLevel = pact ? pact.slotLevel : slots.reduce((top, n, i) => (n > 0 ? i + 1 : top), 0);
    return maxLevel > 0 ? { cantrips: MAX_SPELL_PICKS, spells: MAX_SPELL_PICKS, maxLevel, open: true } : { cantrips: 0, spells: 0, maxLevel: 0 };
  }
  if (ctx.edition === '2024') return spellCounts(chosen.classId, chosen.level, ctx.choices.classOptions);
  const rule = SPELLS_2014_LEVEL_1[chosen.classId];
  if (!rule || chosen.level !== 1) return { cantrips: 0, spells: 0, maxLevel: 0 };
  const spells =
    'known' in rule ? rule.known : 'book' in rule ? rule.book : Math.max(1, abilityModifier(finalScores(ctx)[rule.prepare] ?? 10) + chosen.level);
  return { cantrips: rule.cantrips, spells, maxLevel: 1 };
}

/** How a 2014 spell is kept on the sheet: prepared by a class that prepares from its list, known otherwise (the spellbook included). */
export const spellStatus2014 = (classId: ClassId): 'known' | 'prepared' => {
  const rule = SPELLS_2014_LEVEL_1[classId];
  return rule && 'prepare' in rule ? 'prepared' : 'known';
};

let spellList: SrdSpellInput[] | null = null;
let spellList2014: SrdSpellInput[] | null = null;
/** The SRD spells of a class in the rules of the edition (`srd51-` slugs for 2014), in no useful order: see `stepSpells` for a list on screen. */
export function classSpells(classId: ClassId, edition: CharacterEdition = '2024'): SrdSpellInput[] {
  const all = edition === '2014' ? (spellList2014 ??= loadSrd51Spells()) : (spellList ??= loadSrdSpells());
  return all.filter((s) => s.classes.includes(classId) && (s.edition ?? '2024') === edition);
}

export const srdSpell = (slug: string): SrdSpellInput | null => {
  spellList ??= loadSrdSpells();
  return spellList.find((s) => s.slug === slug) ?? null;
};

/** Name of an SRD spell in `locale`, English as the fallback. */
export function spellName(spell: SrdSpellInput, locale: Locale): string {
  return (spell.translations?.[locale] ?? spell.translations?.en ?? spell.translations?.fr)?.name ?? spell.slug;
}

// ---------------------------------------------------------------------------
// What the background brings (the SRD ones; for any other, only the user knows)

/** The abilities the boost may go to: the three of the SRD background, any for another one. */
export function boostOptions({ choices, lookup }: StepContext): readonly Ability[] {
  const srd = findBackground(lookup.catalog, choices.background?.ref);
  return srd && srd.abilityOptions.length > 0 ? srd.abilityOptions : ABILITIES;
}

export const backgroundSkills = ({ choices, lookup }: StepContext): SkillId[] =>
  findBackground(lookup.catalog, choices.background?.ref)?.skills ?? findCustom(lookup, choices.background?.ref)?.skills ?? [];

/**
 * The species of the SRD 5.2.1 that let pick a skill, by their ref: Elf (Keen Senses: Insight, Perception or Survival) and
 * Human (Skillful: any one). The data keeps these traits as text only; `classSteps.test.ts` checks that they are still there.
 * 2014 has none: its races give their skills fixed or, for the Half-Elf, two to pick (see `raceSkillSpec`).
 */
const SPECIES_SKILL: Record<string, readonly SkillId[]> = {
  'srd:2024:elf': ['insight', 'perception', 'survival'],
  'srd:2024:human': SKILL_IDS,
};

/** The skills the species lets pick one from; null when it gives no such choice. */
export const speciesSkillChoice = ({ edition, choices }: StepContext): readonly SkillId[] | null =>
  (edition === '2024' && choices.species?.ref && SPECIES_SKILL[choices.species.ref]) || null;

/**
 * The 2014 races of the SRD 5.1 that give skills, by ref: Elf (Keen Senses: Perception), Half-Orc (Menacing:
 * Intimidation) and Half-Elf (Skill Versatility: two of any). `raceSkills.test.ts` checks that the traits are still there.
 * Dwarf Stonecunning is left out: it gives a proficiency in one case only.
 */
const RACE_SKILLS_2014: Record<string, { fixed: readonly SkillId[]; pick: number }> = {
  'srd:2014:elf': { fixed: ['perception'], pick: 0 },
  'srd:2014:half-orc': { fixed: ['intimidation'], pick: 0 },
  'srd:2014:half-elf': { fixed: [], pick: 2 },
};
const NO_RACE_SKILLS = { fixed: [], pick: 0 } as const;

/** 2014: the skills the race gives (`fixed`, no action) and how many of any it lets pick (`pick`). */
export const raceSkillSpec = ({ edition, choices }: StepContext): { fixed: readonly SkillId[]; pick: number } =>
  (edition === '2014' && choices.species?.ref && RACE_SKILLS_2014[choices.species.ref]) || NO_RACE_SKILLS;

/**
 * The skills that the origin already gives, by where they come from: the background's, the one picked for the
 * 2024 species, the race's (2014, fixed and picked). A source that gives none is left out.
 */
export function acquiredSkills(ctx: StepContext): { source: 'background' | 'species' | 'race'; skills: SkillId[] }[] {
  const { speciesSkill, raceSkills } = ctx.choices;
  return [
    { source: 'background' as const, skills: backgroundSkills(ctx) },
    { source: 'species' as const, skills: speciesSkill ? [speciesSkill] : [] },
    { source: 'race' as const, skills: [...raceSkillSpec(ctx).fixed, ...raceSkills] },
  ].filter((from) => from.skills.length > 0);
}

export const originSkills = (ctx: StepContext): SkillId[] => acquiredSkills(ctx).flatMap((from) => from.skills);

/**
 * How many class skills are asked: the number of the class, or less when its list (one of the user's own classes
 * may be short) has not that many left. The skills picked for a race do not count: that pick can be changed.
 */
export function requiredClassSkills(ctx: StepContext): number {
  const chosen = primaryClass(ctx.choices);
  if (!chosen) return 0;
  const { count, from } = classSkillChoice(ctx.edition, chosen.classId);
  const given = originSkills({ ...ctx, choices: { ...ctx.choices, raceSkills: [] } });
  return Math.min(count, from.filter((s) => !given.includes(s)).length);
}

export interface BackgroundTools {
  fixed: LocalizedText[];
  /** The user types a tool: the background lets pick one, or it is not in the SRD. */
  typed: boolean;
  /** False when the background is not in the SRD: the typed tool is optional. */
  required: boolean;
}

export function backgroundTools({ choices, lookup }: StepContext): BackgroundTools {
  const srd = findBackground(lookup.catalog, choices.background?.ref);
  if (!srd) return { fixed: [], typed: true, required: false };
  const chosen = srd.tools.some((t) => t.kind === 'choice');
  return { fixed: srd.tools.filter((t) => t.kind === 'fixed').map((t) => t.name), typed: chosen, required: chosen };
}

/** The Origin feat of an SRD background; `variant` is the spell list of Magic Initiate. */
export function backgroundFeat({ choices, lookup }: StepContext): { feat: OriginFeat; variant: 'cleric' | 'druid' | 'wizard' | null } | null {
  const given = findBackground(lookup.catalog, choices.background?.ref)?.feat;
  const feat = given ? findOriginFeat(lookup.catalog, '2024', given.id) : null;
  return given && feat ? { feat, variant: given.variant } : null;
}

/** What the boost adds to each ability: the +2 and +1 chosen, or +1 on each ability the background names. */
export function boostBonuses(ctx: StepContext): Record<Ability, number> {
  const { boost } = ctx.choices;
  const bonus = Object.fromEntries(ABILITIES.map((a) => [a, 0])) as Record<Ability, number>;
  if (boost?.mode === 'threeOnes') for (const a of boostOptions(ctx)) bonus[a] = 1;
  else if (boost) {
    if (boost.plusTwo) bonus[boost.plusTwo] += 2;
    if (boost.plusOne) bonus[boost.plusOne] += 1;
  }
  return bonus;
}

/** The boost (2024) or the racial increases (2014) on each ability. */
export const abilityBonuses = (ctx: StepContext): Record<Ability, number> => (ctx.edition === '2014' ? raceBonuses(ctx) : boostBonuses(ctx));

/** Scores with the boost (2024) or the racial increases (2014), null where the base score is not set yet. */
export function finalScores(ctx: StepContext): Record<Ability, number | null> {
  const bonus = abilityBonuses(ctx);
  return Object.fromEntries(
    ABILITIES.map((a) => {
      const base = ctx.choices.abilityScores[a];
      return [a, base === null ? null : base + bonus[a]];
    }),
  ) as Record<Ability, number | null>;
}

/** "14 + 2 = 16"; null when there is no bonus (nothing to show) or no base score yet. */
export const bonusEquation = (base: number | null, bonus: number): string | null =>
  base === null || bonus === 0 ? null : `${base} + ${bonus} = ${base + bonus}`;
