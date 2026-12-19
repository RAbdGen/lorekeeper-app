import { StyleSheet, View } from 'react-native';

import { BottomSheet, Button, Text } from '@/components/ui';
import { useT } from '@/i18n';
import { spacing } from '@/theme';

interface ExitSheetProps {
  visible: boolean;
  /** The newest choices could not be stored: leaving loses them. */
  failed: boolean;
  busy: boolean;
  onStay: () => void;
  onLeave: () => void;
}

/** Confirmation before leaving the guided creation: the draft is kept. */
export function ExitSheet({ visible, failed, busy, onStay, onLeave }: ExitSheetProps) {
  const { t } = useT();
  return (
    <BottomSheet visible={visible} title={t('creation.exit.title')} closeLabel={t('creation.exit.stay')} onClose={onStay}>
      <View style={styles.body}>
        {failed ? (
          <Text variant="body" color="danger" accessibilityLiveRegion="polite">
            {t('creation.exit.error')}
          </Text>
        ) : (
          <Text variant="body" color="textMuted">
            {t('creation.exit.body')}
          </Text>
        )}
        <View style={styles.actions}>
          <Button label={t('creation.exit.stay')} variant="ghost" disabled={busy} onPress={onStay} />
          <Button
            label={t(failed ? 'creation.exit.leaveAnyway' : 'creation.exit.leave')}
            variant={failed ? 'danger' : 'primary'}
            busy={busy}
            onPress={onLeave}
          />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg, paddingVertical: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm },
});
