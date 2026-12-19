import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';

import { OriginPicker, editionParam, openCustomForm, openOriginDetail, stringParam } from '@/components/origins';
import { getOriginCatalog, speciesEntries, suggestOrigin } from '@/features/origins';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';

/** Species (2024) or race (2014) picker of the character form. */
export default function SpeciesPickerScreen() {
  const params = useLocalSearchParams<{ requestId?: string; edition?: string; current?: string; currentOption?: string; text?: string }>();
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const { lookup, status, reload } = useOriginLookup();
  const edition = editionParam(params.edition) ?? '2024';
  const requestId = stringParam(params.requestId);
  const current = stringParam(params.current) ?? null;
  const entries = useMemo(() => speciesEntries(lookup, locale), [lookup, locale]);
  const text = stringParam(params.text) ?? null;
  const suggestion = useMemo(() => suggestOrigin(getOriginCatalog(), 'species', text, edition), [text, edition]);

  return (
    <OriginPicker
      title={edition === '2014' ? t('origins.title.race') : t('origins.title.species')}
      intro={edition === '2014' ? t('origins.intro.race') : t('origins.intro.species')}
      entries={entries}
      edition={edition}
      currentRef={current}
      currentOption={stringParam(params.currentOption) ?? null}
      suggestion={suggestion}
      freeText={text}
      status={status}
      onRetry={reload}
      onOpen={(entry, option) =>
        openOriginDetail(router, 'species', {
          ref: entry.ref,
          // An option the user touched, else the one of the current choice (the species touched again).
          option: option ? option.ref : entry.ref === current ? stringParam(params.currentOption) : null,
          requestId,
          depth: 2,
        })
      }
      onCreate={(name) => openCustomForm(router, { kind: 'species', name, requestId, depth: 2 })}
    />
  );
}
