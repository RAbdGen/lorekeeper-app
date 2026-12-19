import { TextField } from '@/components/ui';
import { useT } from '@/i18n';

import type { SectionProps } from './types';

export function StorySection({ draft, update }: SectionProps) {
  const { t } = useT();
  const fields = ['appearance', 'personality', 'backstory', 'notes'] as const;
  return (
    <>
      {fields.map((field) => (
        <TextField
          key={field}
          label={t(`characterForm.${field}`)}
          value={draft[field]}
          onChangeText={(value) => update((d) => ({ ...d, [field]: value }))}
          multiline
        />
      ))}
    </>
  );
}
