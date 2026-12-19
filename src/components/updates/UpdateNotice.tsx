import Storage from 'expo-sqlite/kv-store';
import * as Updates from 'expo-updates';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { markChangelogRead, unreadChangelog } from '@/features/updates';
import { useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';
import { ChangelogSheet } from './ChangelogSheet';

/**
 * Above the tab bar: the notice of a downloaded update, and what is new at the first start after one.
 * Only on the tabs, where restarting loses no form being filled in and interrupts no game.
 */
export function UpdateNotice() {
  const { t } = useT();
  const { isUpdatePending } = Updates.useUpdates();
  const [unread] = useState(() => unreadChangelog(Storage, Updates.isEmbeddedLaunch));
  const [open, setOpen] = useState(unread.length > 0);
  const [status, setStatus] = useState<'idle' | 'restarting' | 'failed'>('idle');

  const restart = () => {
    setStatus('restarting');
    Updates.reloadAsync().catch(() => setStatus('failed'));
  };
  const close = () => {
    markChangelogRead(Storage);
    setOpen(false);
  };

  return (
    <>
      {isUpdatePending ? (
        <View style={styles.banner}>
          <View style={styles.text} accessibilityLiveRegion="polite">
            <Text variant="bodyStrong">{t('updates.ready')}</Text>
            <Text variant="small" color={status === 'failed' ? 'danger' : 'textMuted'}>
              {t(status === 'failed' ? 'updates.failed' : 'updates.readyHint')}
            </Text>
          </View>
          <Button label={t('updates.restart')} variant="primary" compact busy={status === 'restarting'} onPress={restart} />
        </View>
      ) : null}
      <ChangelogSheet visible={open} entries={unread} onClose={close} />
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: screenGutter,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.accent,
    backgroundColor: colors.surfaceRaised,
  },
  text: { flex: 1, gap: spacing.xxs },
});
