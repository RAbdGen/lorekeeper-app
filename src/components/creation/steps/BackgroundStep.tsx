import { useMemo } from 'react';

import { chooseBackground } from '@/features/creation';
import { backgroundEntries } from '@/features/origins';
import { useLocale, useT } from '@/i18n';
import { OriginChoices } from './OriginChoices';
import type { StepProps } from './types';

export function BackgroundStep({ ctx, update, optionsFailed, retryOptions }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const { lookup, edition, choices } = ctx;
  const entries = useMemo(() => backgroundEntries(lookup, locale), [lookup, locale]);
  return (
    <OriginChoices
      kind="background"
      label={t('origins.title.background')}
      intro={t(edition === '2014' ? 'creation.background.intro2014' : 'creation.background.intro2024')}
      entries={entries}
      current={choices.background}
      onChoose={(entry) => update((c) => chooseBackground(c, entry.ref, entry.name))}
      ctx={ctx}
      optionsFailed={optionsFailed}
      retryOptions={retryOptions}
    />
  );
}
