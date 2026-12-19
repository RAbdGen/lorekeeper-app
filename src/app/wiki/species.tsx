import { useRouter } from 'expo-router';
import { useMemo } from 'react';

import { OriginPicker, openOriginDetail } from '@/components/origins';
import { speciesEntries } from '@/features/origins';
import { useGrimoireEdition } from '@/hooks/useGrimoireEdition';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';

/** Wiki: every species (2024) or race (2014), read-only: the origin list without "create" and "choose". */
export default function WikiSpeciesScreen() {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const { lookup, status, reload } = useOriginLookup();
  const [grimoireEdition] = useGrimoireEdition();
  const edition = grimoireEdition === '2014' ? '2014' : '2024';
  const entries = useMemo(() => speciesEntries(lookup, locale), [lookup, locale]);
  return (
    <OriginPicker
      title={edition === '2014' ? t('origins.title.race') : t('origins.title.species')}
      intro={edition === '2014' ? t('wiki.intros.race') : t('wiki.intros.species')}
      entries={entries}
      edition={edition}
      currentRef={null}
      freeText={null}
      status={status}
      onRetry={reload}
      showOtherEditionAtStart={grimoireEdition === 'both'}
      onOpen={(entry, option) => openOriginDetail(router, 'species', { ref: entry.ref, option: option?.ref })}
    />
  );
}
