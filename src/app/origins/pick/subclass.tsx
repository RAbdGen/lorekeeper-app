import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';

import { OriginMissing, OriginPicker, editionParam, intParam, openCustomForm, openOriginDetail, stringParam } from '@/components/origins';
import { getOriginCatalog, subclassCategory, subclassEntries, suggestOrigin } from '@/features/origins';
import { useClassName } from '@/hooks/useClassName';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';
import { isClassId } from '@/rules';

/** Subclass picker of one class row of the character form (`classId`, and its `level`). */
export default function SubclassPickerScreen() {
  const params = useLocalSearchParams<{
    requestId?: string;
    edition?: string;
    current?: string;
    text?: string;
    classId?: string;
    level?: string;
  }>();
  const { t } = useT();
  const classLabel = useClassName();
  const { locale } = useLocale();
  const router = useRouter();
  const { lookup, status, reload } = useOriginLookup();
  const edition = editionParam(params.edition) ?? '2024';
  const requestId = stringParam(params.requestId);
  const current = stringParam(params.current) ?? null;
  const classParam = stringParam(params.classId);
  const classId = classParam && isClassId(classParam) ? classParam : null;
  const level = intParam(params.level, 0);
  const entries = useMemo(() => (classId ? subclassEntries(lookup, classId, locale) : []), [lookup, classId, locale]);
  const text = stringParam(params.text) ?? null;
  const suggestion = useMemo(() => suggestOrigin(getOriginCatalog(), 'subclass', text, edition, classId), [text, edition, classId]);

  if (!classId) return <OriginMissing loading={false} />;
  return (
    <OriginPicker
      title={t('origins.title.subclass', { class: classLabel(classId) })}
      intro={t('origins.intro.subclass')}
      entries={entries}
      edition={edition}
      currentRef={current}
      suggestion={suggestion}
      freeText={text}
      heading={subclassCategory(lookup.catalog, classId, edition, locale)}
      status={status}
      onRetry={reload}
      onOpen={(entry) => openOriginDetail(router, 'subclass', { ref: entry.ref, requestId, depth: 2, level: level || undefined })}
      onCreate={(name) => openCustomForm(router, { kind: 'subclass', classId, name, requestId, depth: 2 })}
    />
  );
}
