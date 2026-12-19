import type { CharacterEdition } from '@/db';
import type { StepId } from '@/features/creation';
import { useT } from '@/i18n';

/** Title of a step: what 2024 calls a species, 2014 calls a race. */
export function useStepTitle(): (step: StepId, edition: CharacterEdition) => string {
  const { t } = useT();
  return (step, edition) => (step === 'species' && edition === '2014' ? t('origins.title.race') : t(`creation.step.${step}`));
}
