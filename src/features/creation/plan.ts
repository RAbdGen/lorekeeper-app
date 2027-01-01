import type { CharacterEdition } from '../../db/characters';
import type { SpellSummary } from '../../db/spells';
import { effectiveSpellSlots } from '../../rules/spellcasting';
import { isSrdClassId, type ClassId } from '../../rules/classes';
import { getCustomClasses, type CustomClasses } from '../../rules/customClasses';
import { findBackground, findSpecies, findSpeciesOption, type OriginLookup } from '../origins/catalog';
import type { GuidedChoices } from './choices';

export const STEP_IDS = [
  'class',
  'classChoices',
  'subclass',
  'background',
  'featAndTool',
  'species',
  'languages',
  'languagesAndTools',
  'equipment',
  'attacks',
  'abilities',
  'boosts',
  'raceBonuses',
  'alignment',
  'persona',
  'spells',
  'identity',
  'recap',
] as const;
export type StepId = (typeof STEP_IDS)[number];

/** Everything a step may look at: it has no state of its own. */
export interface StepContext {
  edition: CharacterEdition;
  choices: GuidedChoices;
  lookup: OriginLookup;
  /** The user's own spells, of every class. Absent: not read (yet), so those already chosen are left alone. */
  customSpells?: readonly CustomSpell[];
  /** The rules read the user's own classes in memory; the screen passes them so that the context changes with them. */
  customClasses?: CustomClasses;
}

export type CustomSpell = Pick<SpellSummary, 'slug' | 'name' | 'level' | 'school' | 'classes'>;

export interface PlannedStep {
  id: StepId;
  /** False: the step has nothing to ask for these choices, it is skipped. Default: always asked. Pure. */
  applies?: (ctx: StepContext) => boolean;
}

/** The classes already chosen, with their level and subclass. */
const chosenClasses = ({ choices }: StepContext): { classId: ClassId; level: number; subclassRef: string | null }[] =>
  choices.classes.flatMap(({ classId, level, subclass }) => (classId ? [{ classId, level, subclassRef: subclass?.ref ?? null }] : []));

const hasClass = (ctx: StepContext) => chosenClasses(ctx).length > 0;

/** A class high enough to have its subclass, in the rules of the character. */
const hasSubclass = (ctx: StepContext) =>
  chosenClasses(ctx).some(({ classId, level }) => {
    if (isSrdClassId(classId)) {
      return ctx.lookup.catalog.file.subclasses.some((s) => s.classId === classId && s.edition === ctx.edition && s.firstLevel <= level);
    }
    const own = getCustomClasses().get(classId);
    return own !== undefined && level >= own.subclassLevel;
  });

/** Casts spells at these levels: a 2014 paladin does not at level 1. */
function hasSpells(ctx: StepContext): boolean {
  const classes = chosenClasses(ctx);
  if (classes.length === 0) return false;
  const { slots, pact } = effectiveSpellSlots(classes, ctx.edition);
  return pact !== null || slots.some((n) => n > 0);
}

/** What the catalog does not know (the user's own option, a name left alone) is asked: only the user knows. */
function backgroundGives(test: (background: NonNullable<ReturnType<typeof findBackground>>) => boolean) {
  return ({ choices: { background }, lookup }: StepContext): boolean => {
    if (background === null) return false;
    const srd = findBackground(lookup.catalog, background.ref);
    return srd === null || test(srd);
  };
}

function raceGivesBonuses({ choices: { species }, lookup }: StepContext): boolean {
  if (species === null) return false;
  const srd = findSpecies(lookup.catalog, species.ref);
  if (srd === null) return true;
  if (srd.abilityBonuses !== null) return true;
  if (species.optionRef === null) return false;
  const option = findSpeciesOption(lookup.catalog, species.optionRef);
  return option === null || option.option.abilityBonuses !== null;
}

/**
 * The steps of each edition, in the order the rules ask them. All of them, even those not written yet:
 * `visibleSteps` keeps the ones that have a screen.
 */
export const STEP_PLANS: Readonly<Record<CharacterEdition, readonly PlannedStep[]>> = {
  '2024': [
    { id: 'class' },
    { id: 'subclass', applies: hasSubclass },
    { id: 'background' },
    { id: 'featAndTool', applies: backgroundGives((b) => b.feat !== null || b.tools.length > 0) },
    { id: 'species' },
    // After the background and the species: they give skills that the class must not offer again.
    { id: 'classChoices', applies: hasClass },
    { id: 'languages' },
    { id: 'equipment', applies: (ctx) => hasClass(ctx) && ctx.choices.background !== null },
    // After the packages, whose weapons are attacks already.
    { id: 'attacks', applies: hasClass },
    // Before the scores: the abilities step shows each total with its bonus.
    { id: 'boosts', applies: backgroundGives((b) => b.abilityOptions.length > 0) },
    { id: 'abilities' },
    { id: 'alignment' },
    { id: 'spells', applies: hasSpells },
    { id: 'identity' },
    { id: 'recap' },
  ],
  '2014': [
    { id: 'species' },
    { id: 'class' },
    { id: 'subclass', applies: hasSubclass },
    { id: 'background' },
    // After the race and the background: they give skills (and the Half-Elf picks two) that the class must not offer again.
    { id: 'classChoices', applies: hasClass },
    { id: 'raceBonuses', applies: raceGivesBonuses },
    { id: 'abilities' },
    { id: 'languagesAndTools' },
    { id: 'equipment' },
    { id: 'attacks', applies: hasClass },
    { id: 'spells', applies: hasSpells },
    { id: 'persona' },
    { id: 'recap' },
  ],
};

/** The steps to walk through: those that have a screen (`available`) and something to ask. */
export function visibleSteps(ctx: StepContext, available: ReadonlySet<StepId>): StepId[] {
  return STEP_PLANS[ctx.edition].filter((s) => available.has(s.id) && (s.applies?.(ctx) ?? true)).map((s) => s.id);
}

/**
 * Where a draft resumes: its step, else the closest one before it (the step is skipped now, or has no screen
 * in this version), else the first one.
 */
export function resumeStep(ctx: StepContext, available: ReadonlySet<StepId>, step: string): StepId {
  const visible = visibleSteps(ctx, available);
  const order = STEP_PLANS[ctx.edition].map((s) => s.id);
  const at = order.findIndex((id) => id === step);
  return visible.filter((id) => order.indexOf(id) <= at).at(-1) ?? visible[0];
}
