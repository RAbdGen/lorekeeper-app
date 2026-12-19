import { Component, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Text } from '@/components/ui';
import { isDatabaseOpen, isSchemaTooNew } from '@/features/backup/databaseOpen';
import { canExportDatabase, exportDatabase, pickFolder } from '@/features/backup/files';
import { BackupError } from '@/features/backup/format';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

/**
 * Around the SQLite provider (which throws its errors with `useSuspense`): when the database cannot be opened
 * or migrated, a readable screen instead of a crash. The database is only ever read here. Any other error
 * goes on to the next boundary.
 */
export class DatabaseErrorBoundary extends Component<{ children: ReactNode }, { error: unknown; failed: boolean }> {
  state = { error: null as unknown, failed: false };

  static getDerivedStateFromError(error: unknown) {
    return { error, failed: true };
  }

  componentDidCatch(error: unknown) {
    if (!isDatabaseOpen()) console.error('[database] could not be opened', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (isDatabaseOpen()) throw this.state.error;
    return <DatabaseErrorScreen tooNew={isSchemaTooNew(this.state.error)} />;
  }
}

function DatabaseErrorScreen({ tooNew }: { tooNew: boolean }) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset(spacing.xxl);
  const [readable] = useState(canExportDatabase);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);

  const copy = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const folder = await pickFolder();
      if (folder !== null) {
        await exportDatabase(folder);
        setMessage({ text: t('databaseError.exported'), failed: false });
      }
    } catch (e) {
      console.error('[database] raw copy failed', e);
      setMessage({ text: t(`backup.error.${e instanceof BackupError ? e.code : 'writeFailed'}`), failed: true });
    }
    busyRef.current = false;
    setBusy(false);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.xl, paddingBottom: bottom }]}
    >
      <Text variant="title" accessibilityRole="header">
        {t('databaseError.title')}
      </Text>
      <Text variant="body" accessibilityRole="alert">
        {t(tooNew ? 'databaseError.tooNew' : 'databaseError.body')}
      </Text>
      <Text variant="small" color="textMuted">
        {t('databaseError.restart')}
      </Text>
      {readable ? (
        <>
          <Text variant="small" color="textMuted">
            {t('databaseError.exportHint')}
          </Text>
          <Button
            label={t(busy ? 'databaseError.exporting' : 'databaseError.export')}
            busy={busy}
            block
            onPress={() => void copy()}
          />
        </>
      ) : null}
      {message ? (
        <Text variant="body" color={message.failed ? 'danger' : 'accent'} accessibilityLiveRegion="polite">
          {message.text}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, gap: spacing.lg },
});
