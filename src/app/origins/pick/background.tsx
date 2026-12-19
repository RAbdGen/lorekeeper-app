import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';

import { OriginPicker, editionParam, openCustomForm, openOriginDetail, stringParam } from '@/components/origins';
import { backgroundEntries, getOriginCatalog, suggestOrigin } from '@/features/origins';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';

/** Background picker of the character form. */
export default function BackgroundPickerScreen() {
  const params = useLocalSearchParams<{ requestId?: string; edition?: string; current?: string; text?: string }>();
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const { lookup, status, reload } = useOriginLookup();
  const edition = editionParam(params.edition) ?? '2024';
  const requestId = stringParam(params.requestId);
  const current = stringParam(params.current) ?? null;
  const entries = useMemo(() => backgroundEntries(lookup, locale), [lookup, locale]);
  const text = stringParam(params.text) ?? null;
  const suggestion = useMemo(() => suggestOrigin(getOriginCatalog(), 'background', text, edition), [text, edition]);

  return (
    <OriginPicker
      title={t('origins.title.background')}
      intro={edition === '2014' ? t('origins.intro.background2014') : t('origins.intro.background2024')}
      entries={entries}
      edition={edition}
      currentRef={current}
      suggestion={suggestion}
      freeText={text}
      status={status}
      onRetry={reload}
      onOpen={(entry) => openOriginDetail(router, 'background', { ref: entry.ref, requestId, depth: 2 })}
      onCreate={(name) => openCustomForm(router, { kind: 'background', name, requestId, depth: 2 })}
    />
  );
}
