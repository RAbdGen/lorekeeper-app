import { TextField } from '@/components/ui';
import { PROFICIENCY_KINDS } from '@/db';
import { useT } from '@/i18n';

import type { SectionProps } from './types';

export function ProficienciesSection({ draft, update }: SectionProps) {
  const { t } = useT();
  return (
    <>
      {PROFICIENCY_KINDS.map((kind) => (
        <TextField
          key={kind}
          label={t(`proficiencyKind.${kind}`)}
          value={draft.proficiencies[kind]}
          onChangeText={(value) => update((d) => ({ ...d, proficiencies: { ...d.proficiencies, [kind]: value } }))}
          multiline
          hint={t('characterForm.proficienciesHint')}
        />
      ))}
    </>
  );
}
