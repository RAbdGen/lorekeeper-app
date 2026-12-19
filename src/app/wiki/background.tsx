import { useRouter } from 'expo-router';
import { useMemo } from 'react';

import { OriginPicker, openOriginDetail } from '@/components/origins';
import { backgroundEntries } from '@/features/origins';
import { useGrimoireEdition } from '@/hooks/useGrimoireEdition';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';

/** Wiki: every background, read-only: the origin list without "create" and "choose". */
export default function WikiBackgroundScreen() {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const { lookup, status, reload } = useOriginLookup();
  const [grimoireEdition] = useGrimoireEdition();
  const edition = grimoireEdition === '2014' ? '2014' : '2024';
  const entries = useMemo(() => backgroundEntries(lookup, locale), [lookup, locale]);
  return (
    <OriginPicker
      title={t('origins.title.background')}
      intro={t('wiki.intros.background')}
      entries={entries}
      edition={edition}
      currentRef={null}
      freeText={null}
      status={status}
      onRetry={reload}
      showOtherEditionAtStart={grimoireEdition === 'both'}
      onOpen={(entry) => openOriginDetail(router, 'background', { ref: entry.ref })}
    />
  );
}
