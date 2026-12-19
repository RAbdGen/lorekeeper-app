import type { ComponentType } from 'react';

import type { ChangeKind, GuidedChoices, StepContext, StepError, StepId, StepLogic } from '@/features/creation';

export interface StepProps {
  ctx: StepContext;
  /** Changes the choices, stored at once; a typed text (`'text'`) after a delay. */
  update: (change: (choices: GuidedChoices) => GuidedChoices, kind?: ChangeKind) => void;
  /** What to show as wrong: empty until the user tried to go on. */
  errors: readonly StepError[];
  /** The steps of the walk, the recap included, in order. */
  steps: readonly StepId[];
  goTo: (step: StepId) => void;
  /** The user's own options could not be read. */
  optionsFailed: boolean;
  retryOptions: () => void;
}

/**
 * A step of the guided creation: what it checks and sums up (`StepLogic`, pure, in `features/creation`), and
 * its screen. The component holds no choice of its own and never navigates by itself between steps: it reads
 * `ctx` and calls `update`.
 */
export interface GuidedStep extends StepLogic {
  Component: ComponentType<StepProps>;
}
