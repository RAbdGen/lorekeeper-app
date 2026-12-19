import type { IndexKind } from '@/data/officialIndex';
import { DigestCard } from '@/components/origins';
import { findDigest, type OriginCatalog } from '@/features/origins';
import { useLocale } from '@/i18n';

/** The short digest (idea, pros, cons) of an option of the official index. Nothing when it has none. */
export function DigestView({ kind, optionRef, catalog }: { kind: Exclude<IndexKind, 'class'>; optionRef: string; catalog: OriginCatalog }) {
  const { locale } = useLocale();
  const digest = findDigest(catalog, kind, optionRef);
  return digest ? <DigestCard digest={digest} locale={locale} compact /> : null;
}
