import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatDate } from '@/components/backup';
import { BottomSheet, Button, Text } from '@/components/ui';
import { STEP_IDS, type StoredDraft } from '@/features/creation';
import { useLocale, useT } from '@/i18n';
import { colors, radii, spacing } from '@/theme';
import { useStepTitle } from './useStepTitle';

const idOf = (draft: StoredDraft) => (draft.status === 'ready' ? draft.draft.id : draft.id);

/** Name of a draft on screen: the character's, or what stands for it. */
function useDraftName() {
  const { t } = useT();
  return (draft: StoredDraft) =>
    draft.status === 'unreadable'
      ? t('creation.drafts.unreadable')
      : draft.draft.choices.name.trim() || t('creation.drafts.untitled');
}

interface DraftListProps {
  drafts: readonly StoredDraft[];
  onResume: (id: number) => void;
  /** Rejects to show the error. */
  onDelete: (id: number) => Promise<void>;
}

/** The drafts to resume or delete. One that cannot be read is told as such, and can only be deleted. */
export function DraftList({ drafts, onResume, onDelete }: DraftListProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const nameOf = useDraftName();
  const titleOf = useStepTitle();
  const [deleting, setDeleting] = useState<StoredDraft | null>(null);
  return (
    <View style={styles.list}>
      {drafts.map((stored) => {
        const name = nameOf(stored);
        const { edition, updatedAt } = stored.status === 'ready' ? stored.draft : stored;
        const step = stored.status === 'ready' ? STEP_IDS.find((id) => id === stored.draft.step) : undefined;
        return (
          <View key={idOf(stored)} style={styles.card}>
            <Text variant="item" accessibilityRole="header">
              {name}
            </Text>
            <Text variant="small" color="textMuted">
              {step ? t('creation.drafts.line', { edition: t(`edition.${edition}`), step: titleOf(step, edition) }) : t(`edition.${edition}`)}
            </Text>
            <Text variant="caption" color="textFaint">
              {t('creation.drafts.date', { date: formatDate(updatedAt, locale) })}
            </Text>
            {stored.status === 'unreadable' ? (
              <Text variant="small" color="danger">
                {t(`creation.drafts.unreadableReason.${stored.reason}`)}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <Button
                label={t('creation.drafts.deleteConfirm')}
                accessibilityLabel={t('creation.drafts.deleteLabel', { name })}
                variant="danger"
                icon="trash"
                compact
                onPress={() => setDeleting(stored)}
              />
              {stored.status === 'ready' ? (
                <Button
                  label={t('creation.drafts.resume')}
                  accessibilityLabel={t('creation.drafts.resumeLabel', { name })}
                  compact
                  onPress={() => onResume(stored.draft.id)}
                />
              ) : null}
            </View>
          </View>
        );
      })}
      <DeleteDraftSheet draft={deleting} onClose={() => setDeleting(null)} onDelete={onDelete} />
    </View>
  );
}

interface DeleteDraftSheetProps {
  /** The draft to delete; null: closed. */
  draft: StoredDraft | null;
  onClose: () => void;
  onDelete: (id: number) => Promise<void>;
}

export function DeleteDraftSheet({ draft, onClose, onDelete }: DeleteDraftSheetProps) {
  const { t } = useT();
  const nameOf = useDraftName();
  return (
    <BottomSheet
      visible={draft !== null}
      title={draft ? t('creation.drafts.deleteTitle', { name: nameOf(draft) }) : ''}
      closeLabel={t('creation.drafts.cancel')}
      onClose={onClose}
    >
      {draft ? <DeleteBody draft={draft} onClose={onClose} onDelete={onDelete} /> : null}
    </BottomSheet>
  );
}

function DeleteBody({ draft, onClose, onDelete }: DeleteDraftSheetProps & { draft: StoredDraft }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onDelete(idOf(draft));
      onClose();
    } catch (e) {
      console.warn('[creation] draft not deleted', e);
      setFailed(true);
      setBusy(false);
    }
  };
  return (
    <View style={styles.sheet}>
      <Text variant="body" color="textMuted">
        {t(draft.status === 'unreadable' ? 'creation.drafts.deleteUnreadableBody' : 'creation.drafts.deleteBody')}
      </Text>
      {failed ? (
        <Text variant="small" color="danger" accessibilityLiveRegion="polite">
          {t('creation.drafts.deleteError')}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button label={t('creation.drafts.cancel')} variant="ghost" onPress={onClose} />
        <Button label={t('creation.drafts.deleteConfirm')} variant="danger" icon="trash" busy={busy} onPress={() => void confirm()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.sm },
  sheet: { gap: spacing.lg, paddingVertical: spacing.sm },
});
