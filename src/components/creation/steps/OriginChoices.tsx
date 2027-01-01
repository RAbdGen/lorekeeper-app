import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { CreateCard, HideNonSrdRow, OptionChoice, openCustomForm, openOriginDetail, useSummaryLines } from '@/components/origins';
import { Button, PressableScale, Text } from '@/components/ui';
import { filterOriginEntries, hasNonSrd, withoutNonSrd, type OriginEntry } from '@/features/origins';
import { useHideNonSrd } from '@/hooks/useHideNonSrd';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useT } from '@/i18n';
import type { ClassId } from '@/rules';
import { spacing } from '@/theme';
import { DigestView } from '../DigestView';
import type { StepProps } from './types';

interface OriginChoicesProps extends Pick<StepProps, 'ctx' | 'optionsFailed' | 'retryOptions'> {
  kind: 'species' | 'background' | 'subclass';
  /** The class of a subclass: the option the user creates belongs to it. */
  classId?: ClassId;
  label: string;
  intro: string;
  /** Both editions: those of the character are shown. */
  entries: readonly OriginEntry[];
  current: { ref: string | null; optionRef?: string | null; label: string } | null;
  onChoose: (entry: OriginEntry) => void;
  /** Under the chosen card: the options of a species. */
  below?: (entry: OriginEntry) => ReactNode;
}

/**
 * The entries of the catalog and the user's own ones, chosen on the spot: the choice goes straight to the
 * draft, so it survives a reload (unlike the pickers of the form, see `pickChannel.ts`). The details and the
 * creation of an option open above, and answer nothing.
 */
export function OriginChoices({ kind, classId, label, intro, entries: all, current, onChoose, below, ctx, optionsFailed, retryOptions }: OriginChoicesProps) {
  const { t } = useT();
  const router = useRouter();
  const guard = useNavigationGuard();
  const linesOf = useSummaryLines();
  const { edition } = ctx;
  const [hideNonSrd, setHideNonSrd] = useHideNonSrd();
  const entries = hideNonSrd ? withoutNonSrd(all, [current?.ref, current?.optionRef]) : all;
  const own = filterOriginEntries(entries, { edition, includeOtherEdition: false, query: '' });
  // A draft may hold an entry of the other edition: never hide the current choice.
  const other = entries.find((e) => e.ref === current?.ref && !own.includes(e));
  return (
    <>
      <Text variant="body" color="textMuted">
        {intro}
      </Text>
      {current !== null && current.ref === null ? (
        <Text variant="small" color="accent">
          {t('creation.onlyName', { name: current.label })}
        </Text>
      ) : null}
      {optionsFailed ? (
        <View style={styles.row}>
          <Text variant="small" color="danger" style={styles.flex}>
            {t('creation.listError')}
          </Text>
          <Button label={t('origins.retry')} compact onPress={retryOptions} />
        </View>
      ) : null}
      {hasNonSrd(all) ? <HideNonSrdRow value={hideNonSrd} onChange={setHideNonSrd} /> : null}
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {(other ? [...own, other] : own).map((entry) => {
          const selected = entry.ref === current?.ref;
          return (
            <OptionChoice
              key={entry.ref}
              title={entry.name}
              selected={selected}
              onPress={() => onChoose(entry)}
              badges={{ tier: entry.tier, edition: entry.edition, characterEdition: edition }}
              footer={
                <>
                  <PressableScale
                    onPress={() => guard(() => openOriginDetail(router, kind, { ref: entry.ref }))}
                    accessibilityRole="link"
                    accessibilityLabel={t('creation.detailsLabel', { name: entry.name })}
                    hitSlop={{ top: 6, bottom: 6 }}
                    style={styles.link}
                  >
                    <Text variant="label" color="accent">
                      {t('creation.details')}
                    </Text>
                  </PressableScale>
                  {selected ? below?.(entry) : null}
                </>
              }
            >
              {linesOf(entry)
                .filter((line) => line !== entry.idea) // the digest below shows it
                .map((line, i) => (
                <Text key={i} variant="small" color={i === 0 ? 'textMuted' : 'textFaint'}>
                  {line}
                </Text>
              ))}
              <DigestView kind={kind} optionRef={entry.ref} catalog={ctx.lookup.catalog} />
            </OptionChoice>
          );
        })}
      </View>
      <CreateCard
        title={t('creation.create')}
        body={t('creation.createBody')}
        onPress={() => guard(() => openCustomForm(router, { kind, edition, classId }))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  list: { gap: spacing.md },
  link: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
});
