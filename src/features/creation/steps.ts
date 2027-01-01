import type { TFunction } from 'i18next';

import type { Locale } from '../../db/spells';
import type { CharacterEdition } from '../../db/characters';
import { isCustomClassId } from '../../rules/classes';
import { getCustomClasses } from '../../rules/customClasses';
import { ABILITIES } from '../../rules/abilities';
import { weaponsOf } from '../../rules/weapons';
import { scoresProblem } from '../../rules/abilityGeneration';
import { className } from '../characters/className';
import { findSpecies, localized } from '../origins/catalog';
import { filterOriginEntries, subclassEntries } from '../origins/entries';
import { resolveBackground, resolveSpecies, resolveSubclass } from '../origins/resolve';
import {
  COMMON_LANGUAGE,
  LANGUAGE_PICKS,
  STANDARD_LANGUAGES,
  backgroundFeat,
  backgroundTools,
  boostOptions,
  classChoiceSpecs,
  finalScores,
  originSkills,
  primaryClass,
  requiredClassSkills,
  spellCountsFor,
  speciesSkillChoice,
  raceSkillSpec,
} from './classData';
import type { GuidedChoices } from './choices';
import type { StepContext, StepId } from './plan';
import { raceBonusSpec, raceBonuses, validRaceBonus } from './raceBonuses';
import { backgroundPackages, classPackages, pickedPackage, startingWeapons } from './startingEquipment';

/** Why a step is not done; the text is `creation.error.<code>`. */
export const STEP_ERRORS = [
  'speciesRequired',
  'raceRequired',
  'optionRequired',
  'speciesSkillRequired',
  'raceSkillsIncomplete',
  'backgroundRequired',
  'nameRequired',
  'classRequired',
  'skillsIncomplete',
  'skillOverlap',
  'classOptionRequired',
  'subclassRequired',
  'toolRequired',
  'languagesIncomplete',
  'abilityMethodRequired',
  'scoresIncomplete',
  'scoresInvalid',
  'pointBuyOver',
  'boostIncomplete',
  'cantripsIncomplete',
  'spellsIncomplete',
  'classEquipmentRequired',
  'backgroundEquipmentRequired',
  'raceBonusIncomplete',
] as const;
export type StepError = (typeof STEP_ERRORS)[number];

/**
 * The contract of a step, apart from its screen (`GuidedStep` in `components/creation`, which adds the
 * component). Pure: everything comes from the choices, so a step can be checked and summed up without being
 * on screen, and checked again when an earlier step changes.
 */
export interface StepLogic {
  /** What keeps the user from going on; none = the step is valid. */
  errors: (ctx: StepContext) => StepError[];
  /** One line for the recap; null when nothing is chosen. */
  summary: (ctx: StepContext, text: { t: TFunction; locale: Locale }) => string | null;
}

const filled = (text: string): string | null => text.trim() || null;

/** The species as the form and the sheet hold it. */
export const speciesFields = ({ choices: { species } }: StepContext) => ({
  species: species?.label ?? '',
  speciesRef: species?.ref ?? null,
  speciesOptionRef: species?.optionRef ?? null,
});

export const backgroundFields = ({ choices: { background } }: StepContext) => ({
  background: background?.label ?? '',
  backgroundRef: background?.ref ?? null,
});

const nameErrors = ({ choices }: StepContext): StepError[] => (filled(choices.name) ? [] : ['nameRequired']);
const alignmentText = ({ choices }: StepContext, t: TFunction) => (choices.alignment ? t(`alignment.${choices.alignment}`) : null);
const line = (...parts: (string | null)[]): string | null => parts.filter(Boolean).join(' · ') || null;

const names = <T extends string>(ids: readonly T[], text: (id: T) => string) => (ids.length > 0 ? ids.map(text).join('\n') : null);

/**
 * Steps of the 2024 plan whose rules are the 2024 ones: they have no 2014 counterpart yet (no 2014 equipment or
 * language data; the 2014 class, subclass, abilities and spells steps reuse the 2024 ones, see `classSkillChoice`).
 */
const ONLY_2024: readonly StepId[] = ['featAndTool', 'languages', 'equipment', 'boosts'];

/** The steps that have logic for an edition (and a screen: see `GUIDED_STEPS`): the 2014 plan never gets a 2024 step. */
export const stepsWritten = (edition: CharacterEdition): ReadonlySet<StepId> =>
  new Set((Object.keys(STEP_LOGIC) as StepId[]).filter((id) => edition === '2024' || !ONLY_2024.includes(id)));

/** The class, the origin and the abilities: the steps that use the rules of the classes. */
const CLASS_STEPS = {
  class: {
    errors: ({ choices }) => (primaryClass(choices) ? [] : ['classRequired']),
    summary: ({ choices }, { t, locale }) => {
      const chosen = primaryClass(choices);
      return chosen && `${className(chosen.classId, getCustomClasses(), t, locale)} ${chosen.level}`;
    },
  },
  classChoices: {
    errors: (ctx) => {
      const chosen = primaryClass(ctx.choices);
      if (!chosen) return [];
      const errors: StepError[] = [];
      const { classSkills, classOptions } = ctx.choices;
      if (classSkills.length !== requiredClassSkills(ctx)) errors.push('skillsIncomplete');
      else if (classSkills.some((s) => originSkills(ctx).includes(s))) errors.push('skillOverlap');
      // 2014: the skills the race lets pick (Half-Elf) are asked on this step, once the race and the background are known.
      if (ctx.choices.raceSkills.length !== raceSkillSpec(ctx).pick) errors.push('raceSkillsIncomplete');
      const specs = classChoiceSpecs(chosen.classId, chosen.level, ctx.edition);
      if (specs.some((s) => (classOptions[s.id]?.length ?? 0) !== Math.min(s.count, s.options.length))) errors.push('classOptionRequired');
      return errors;
    },
    summary: (ctx, { t, locale }) => {
      const chosen = primaryClass(ctx.choices);
      if (!chosen) return null;
      const picked = classChoiceSpecs(chosen.classId, chosen.level, ctx.edition).flatMap((spec) =>
        (ctx.choices.classOptions[spec.id] ?? []).flatMap((id) => {
          const option = spec.options.find((o) => o.id === id);
          return option ? [localized(option.name, locale)] : [];
        }),
      );
      const skill = (s: GuidedChoices['classSkills'][number]) => t(`skill.${s}`);
      return names([...ctx.choices.raceSkills.map(skill), ...ctx.choices.classSkills.map(skill), ...picked], (name) => name);
    },
  },
  subclass: {
    errors: ({ choices, lookup, edition }) => {
      const { classId, subclass } = choices.classes[0];
      if (subclass !== null) return [];
      // One of the user's own classes may have no subclass at all: nothing to require then.
      const none =
        classId !== null &&
        isCustomClassId(classId) &&
        filterOriginEntries(subclassEntries(lookup, classId, 'en'), { edition, includeOtherEdition: false, query: '' }).length === 0;
      return none ? [] : ['subclassRequired'];
    },
    summary: ({ choices, lookup }, { locale }) => {
      const row = choices.classes[0];
      return row.subclass && filled(resolveSubclass(lookup, { subclass: row.subclass.label, subclassRef: row.subclass.ref, classId: row.classId }, locale).label);
    },
  },
  featAndTool: {
    errors: (ctx) => (backgroundTools(ctx).required && ctx.choices.backgroundTool.trim() === '' ? ['toolRequired'] : []),
    summary: (ctx, { locale }) => {
      const given = backgroundFeat(ctx);
      const tools = backgroundTools(ctx);
      const typed = tools.typed ? filled(ctx.choices.backgroundTool) : null;
      return line(given && localized(given.feat.name, locale), ...tools.fixed.map((tool) => localized(tool, locale)), typed);
    },
  },
  languages: {
    errors: ({ choices }) => (choices.languages.length === LANGUAGE_PICKS ? [] : ['languagesIncomplete']),
    summary: ({ choices }, { locale }) =>
      line(
        localized(COMMON_LANGUAGE, locale),
        ...choices.languages.map((id) => localized(STANDARD_LANGUAGES.find((l) => l.id === id)?.name, locale) || null),
      ),
  },
  // A package of the class and one of the background; a missing class or background is told by its own step.
  equipment: {
    errors: (ctx) => {
      const errors: StepError[] = [];
      if (classPackages(ctx).length > 0 && pickedPackage(ctx, 'class') === null) errors.push('classEquipmentRequired');
      if (backgroundPackages(ctx).length > 0 && pickedPackage(ctx, 'background') === null) errors.push('backgroundEquipmentRequired');
      return errors;
    },
    summary: (ctx, { t }) => {
      const [cls, background] = [pickedPackage(ctx, 'class'), pickedPackage(ctx, 'background')];
      if (!cls && !background) return null;
      const id = (p: typeof cls) => p?.id.toUpperCase() ?? '–';
      return t('creation.guide.equipment.summary', { class: id(cls), background: id(background), gold: (cls?.gold ?? 0) + (background?.gold ?? 0) });
    },
  },
  // Never required: an attack can be added on the sheet.
  attacks: {
    errors: () => [],
    summary: (ctx, { locale }) => {
      const weapons = weaponsOf(ctx.edition);
      return names(startingWeapons(ctx), (id) => localized(weapons.find((w) => w.id === id)?.name, locale));
    },
  },
  abilities: {
    errors: ({ choices }) => {
      if (choices.abilityMethod === null) return ['abilityMethodRequired'];
      const problem = scoresProblem(choices.abilityMethod, choices.abilityScores);
      return problem === null ? [] : [problem === 'incomplete' ? 'scoresIncomplete' : problem === 'overBudget' ? 'pointBuyOver' : 'scoresInvalid'];
    },
    summary: (ctx, { t }) => {
      if (ctx.choices.abilityMethod === null) return null;
      const scores = finalScores(ctx);
      return ABILITIES.map((a) => `${t(`ability.${a}.abbr`)} ${scores[a] ?? '–'}`).join(' · ');
    },
  },
  boosts: {
    errors: (ctx) => {
      const { boost } = ctx.choices;
      if (boost === null) return ['boostIncomplete'];
      if (boost.mode === 'threeOnes') return boostOptions(ctx).length === 3 ? [] : ['boostIncomplete'];
      const options = boostOptions(ctx);
      const ok = boost.plusTwo !== null && boost.plusOne !== null && boost.plusTwo !== boost.plusOne;
      return ok && options.includes(boost.plusTwo!) && options.includes(boost.plusOne!) ? [] : ['boostIncomplete'];
    },
    summary: (ctx, { t }) => {
      const { boost } = ctx.choices;
      if (boost === null) return null;
      const abbr = (a: (typeof ABILITIES)[number] | null) => (a ? t(`ability.${a}.abbr`) : '–');
      return boost.mode === 'threeOnes' ? boostOptions(ctx).map((a) => `${abbr(a)} +1`).join(' · ') : `${abbr(boost.plusTwo)} +2 · ${abbr(boost.plusOne)} +1`;
    },
  },
  // 2014: the fixed increases come with the race; Half-Elf picks two abilities, a race the SRD lacks is typed (never required).
  raceBonuses: {
    errors: (ctx) => {
      const spec = raceBonusSpec(ctx);
      return spec.pick && Object.keys(validRaceBonus(spec, ctx.choices.raceBonus)).length !== spec.pick.count ? ['raceBonusIncomplete'] : [];
    },
    summary: (ctx, { t }) => {
      const bonus = raceBonuses(ctx);
      return names(
        ABILITIES.filter((a) => bonus[a] !== 0),
        (a) => `${t(`ability.${a}.abbr`)} ${bonus[a] > 0 ? '+' : '−'}${Math.abs(bonus[a])}`,
      );
    },
  },
  spells: {
    errors: (ctx) => {
      const { choices } = ctx;
      if (!primaryClass(choices)) return [];
      const counts = spellCountsFor(ctx);
      if (counts.open) return [];
      const errors: StepError[] = [];
      if (choices.cantrips.length !== counts.cantrips) errors.push('cantripsIncomplete');
      if (choices.spells.length !== counts.spells) errors.push('spellsIncomplete');
      return errors;
    },
    summary: ({ choices }, { t }) =>
      choices.cantrips.length + choices.spells.length === 0
        ? null
        : t('creation.guide.spells.summary', { cantrips: choices.cantrips.length, spells: choices.spells.length }),
  },
} as const satisfies Partial<Record<StepId, StepLogic>>;

/** Every written step: those of the class and its choices, then the origin, the alignment and the story. */
export const STEP_LOGIC = {
  ...CLASS_STEPS,
  species: {
    errors: (ctx) => {
      const { species } = ctx.choices;
      if (species === null) return [ctx.edition === '2014' ? 'raceRequired' : 'speciesRequired'];
      // An SRD species asks for its lineage or subrace; the user's own options are up to them.
      const srd = findSpecies(ctx.lookup.catalog, species.ref);
      const errors: StepError[] = [];
      if (srd && srd.options.length > 0 && species.optionRef === null) errors.push('optionRequired');
      if (speciesSkillChoice(ctx) && ctx.choices.speciesSkill === null) errors.push('speciesSkillRequired');
      return errors;
    },
    summary: (ctx, { t, locale }) =>
      line(
        filled(resolveSpecies(ctx.lookup, speciesFields(ctx), locale).label),
        ctx.choices.speciesSkill && t(`skill.${ctx.choices.speciesSkill}`),
        names(raceSkillSpec(ctx).fixed, (s) => t(`skill.${s}`)),
      ),
  },
  background: {
    errors: ({ choices }) => (choices.background === null ? ['backgroundRequired'] : []),
    summary: (ctx, { locale }) => filled(resolveBackground(ctx.lookup, backgroundFields(ctx), locale).label),
  },
  // Never required: a character may have no alignment.
  alignment: {
    errors: () => [],
    summary: (ctx, { t }) => alignmentText(ctx, t),
  },
  identity: {
    errors: nameErrors,
    summary: ({ choices }) => filled(choices.name),
  },
  // 2014: alignment, personality and name are one step.
  persona: {
    errors: nameErrors,
    summary: (ctx, { t }) => line(filled(ctx.choices.name), alignmentText(ctx, t)),
  },
  recap: {
    errors: () => [],
    summary: () => null,
  },
} as const satisfies Partial<Record<StepId, StepLogic>>;

export type WrittenStepId = keyof typeof STEP_LOGIC;
export const stepLogic = (id: WrittenStepId): StepLogic => STEP_LOGIC[id];
