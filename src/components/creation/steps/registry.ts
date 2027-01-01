import { STEP_LOGIC, stepsWritten, type StepId, type WrittenStepId } from '@/features/creation';
import type { CharacterEdition } from '@/db';
import { AbilitiesStep } from './AbilitiesStep';
import { AttacksStep } from './AttacksStep';
import { BackgroundStep } from './BackgroundStep';
import { EquipmentStep } from './EquipmentStep';
import { ClassChoicesStep, ClassStep, SubclassStep } from './ClassSteps';
import { BoostsStep, FeatAndToolStep, LanguagesStep, RaceBonusesStep } from './OriginSteps';
import { AlignmentStep, IdentityStep, PersonaStep } from './PersonaSteps';
import { RecapStep } from './RecapStep';
import { SpeciesStep } from './SpeciesStep';
import { SpellsStep } from './SpellsStep';
import type { GuidedStep } from './types';

/** The steps that have a screen: a planned step appears once its logic and its component are here. */
export const GUIDED_STEPS: Readonly<Record<WrittenStepId, GuidedStep>> = {
  class: { ...STEP_LOGIC.class, Component: ClassStep },
  classChoices: { ...STEP_LOGIC.classChoices, Component: ClassChoicesStep },
  subclass: { ...STEP_LOGIC.subclass, Component: SubclassStep },
  species: { ...STEP_LOGIC.species, Component: SpeciesStep },
  background: { ...STEP_LOGIC.background, Component: BackgroundStep },
  featAndTool: { ...STEP_LOGIC.featAndTool, Component: FeatAndToolStep },
  languages: { ...STEP_LOGIC.languages, Component: LanguagesStep },
  equipment: { ...STEP_LOGIC.equipment, Component: EquipmentStep },
  attacks: { ...STEP_LOGIC.attacks, Component: AttacksStep },
  abilities: { ...STEP_LOGIC.abilities, Component: AbilitiesStep },
  boosts: { ...STEP_LOGIC.boosts, Component: BoostsStep },
  raceBonuses: { ...STEP_LOGIC.raceBonuses, Component: RaceBonusesStep },
  alignment: { ...STEP_LOGIC.alignment, Component: AlignmentStep },
  spells: { ...STEP_LOGIC.spells, Component: SpellsStep },
  identity: { ...STEP_LOGIC.identity, Component: IdentityStep },
  persona: { ...STEP_LOGIC.persona, Component: PersonaStep },
  recap: { ...STEP_LOGIC.recap, Component: RecapStep },
};

/** The steps of an edition that have a screen: the 2014 plan only gets those written for it. */
export const availableSteps = (edition: CharacterEdition): ReadonlySet<StepId> => stepsWritten(edition);

export const guidedStep = (id: StepId): GuidedStep => {
  const step = (GUIDED_STEPS as Partial<Record<StepId, GuidedStep>>)[id];
  // `visibleSteps` only gives available steps.
  if (!step) throw new Error(`No screen for the step ${id}`);
  return step;
};
