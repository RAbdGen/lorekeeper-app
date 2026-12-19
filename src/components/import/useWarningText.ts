import type { TFunction } from 'i18next';

import type { ImportWarning } from '@/features/import';
import { useT } from '@/i18n';

/**
 * Message of an import warning in the UI language. Codes in the params
 * (`skill`, `ability`) are replaced by their translated names, and a missing
 * field (`ability.strength`, `skill.arcana`…) by its label.
 */
export function useWarningText(): (warning: ImportWarning) => string {
  const { t } = useT();
  return (warning) => {
    const params: Record<string, string | number> = { ...warning.params };
    if (typeof params.skill === 'string') params.skill = t(`skill.${params.skill}` as 'skill.arcana');
    if (typeof params.ability === 'string') params.ability = t(`ability.${params.ability}.name` as 'ability.strength.name');
    if (warning.code === 'fieldMissing') params.field = fieldLabel(String(warning.params?.field ?? ''), t);
    return t(`import.warning.${warning.code}`, params);
  };
}

type T = TFunction;

function fieldLabel(field: string, t: T): string {
  const [kind, id] = field.split('.');
  if (id === undefined) return t(`import.field.${field}` as 'import.field.name');
  if (kind === 'ability') return t('import.field.ability', { name: t(`ability.${id}.name` as 'ability.strength.name') });
  if (kind === 'save') return t('import.field.save', { name: t(`ability.${id}.name` as 'ability.strength.name') });
  if (kind === 'skill') return t('import.field.skill', { name: t(`skill.${id}` as 'skill.arcana') });
  return field;
}
