import { Stack, useFocusEffect, usePreventRemove, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { BackupCard, NoticeText, formatDate, type Notice } from '@/components/backup';
import { Button, Text } from '@/components/ui';
import { backupMeta, listRescues, pickFolder, saveBackup, type Rescue } from '@/features/backup/files';
import { BackupError } from '@/features/backup/format';
import { createBackup } from '@/features/backup/run';
import { setPendingImport } from '@/features/import/pendingImport';
import { FileReadError, pickImportFile } from '@/features/import/pickFile';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useLocale, useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

/** `picking`: a system picker is open, "back" belongs to it. `writing`: the screen cannot be left. */
type Phase = 'idle' | 'picking' | 'writing';

/** Settings > Backup: save to a file, restore one, and the safety copies. */
export default function BackupScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const guard = useNavigationGuard();
  const { isHere } = useScreenExit();
  const { t } = useT();
  const { locale } = useLocale();
  const bottom = useBottomInset(spacing.xxl);
  const [phase, setPhase] = useState<Phase>('idle');
  // Set synchronously: a second tap comes before the next render.
  const busy = useRef(false);
  const [exportNotice, setExportNotice] = useState<Notice | null>(null);
  const [importNotice, setImportNotice] = useState<Notice | null>(null);
  const [rescues, setRescues] = useState<Rescue[] | 'error' | null>(null);

  usePreventRemove(phase === 'writing');

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listRescues().then(
        (found) => !cancelled && setRescues(found),
        (e) => {
          console.warn('[backup] safety copies unreadable', e);
          if (!cancelled) setRescues('error');
        },
      );
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const once = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setExportNotice(null);
    setImportNotice(null);
    try {
      await action();
    } finally {
      busy.current = false;
      setPhase('idle');
    }
  };

  const save = () =>
    once(async () => {
      try {
        setPhase('picking');
        const folder = await pickFolder();
        if (folder === null) return;
        setPhase('writing');
        const meta = backupMeta();
        const { text, verified } = await createBackup(db, meta);
        const name = await saveBackup(folder, text, meta.now);
        setExportNotice(
          verified
            ? { text: t('backup.exported', { name }), failed: false }
            : { text: t('backup.unverified'), failed: true },
        );
      } catch (e) {
        console.error('[backup] export failed', e);
        setExportNotice({ text: t(`backup.error.${e instanceof BackupError ? e.code : 'generic'}`), failed: true });
      }
    });

  const open = (file: Parameters<typeof setPendingImport>[0]) =>
    guard(() => {
      setPendingImport(file);
      router.push('/backup/import');
    });

  const pick = () =>
    once(async () => {
      try {
        setPhase('picking');
        // Any type: file managers often do not know JSON. The content is what is checked.
        const file = await pickImportFile(['*/*']);
        if (file && isHere()) open(file);
      } catch (e) {
        console.warn('[backup] pick failed', e);
        setImportNotice({ text: t(e instanceof FileReadError ? `import.error.${e.code}` : 'backup.error.generic', { mb: 0 }), failed: true });
      }
    });

  const idle = phase === 'idle';
  return (
    <>
      <Stack.Screen options={{ title: t('backup.title') }} />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <Text variant="body">{t('backup.intro')}</Text>
        <Text variant="small" color="textMuted">
          {t('backup.privacy')}
        </Text>

        <BackupCard title={t('backup.exportTitle')}>
          <Text variant="small" color="textMuted">
            {t('backup.exportBody')}
          </Text>
          <Button
            label={t(phase === 'writing' ? 'backup.exporting' : 'backup.exportAction')}
            variant="primary"
            block
            busy={phase === 'writing'}
            disabled={!idle}
            onPress={() => void save()}
          />
          <NoticeText notice={exportNotice} />
        </BackupCard>

        <BackupCard title={t('backup.importTitle')}>
          <Text variant="small" color="textMuted">
            {t('backup.importBody')}
          </Text>
          <Button label={t('backup.importAction')} block disabled={!idle} onPress={() => void pick()} />
          <NoticeText notice={importNotice} />
        </BackupCard>

        <BackupCard title={t('backup.rescueTitle')}>
          <Text variant="small" color="textMuted">
            {t('backup.rescueBody')}
          </Text>
          {rescues === 'error' ? (
            <Text variant="small" color="danger">
              {t('backup.rescueError')}
            </Text>
          ) : rescues?.length === 0 ? (
            <Text variant="small" color="textFaint">
              {t('backup.rescueNone')}
            </Text>
          ) : (
            rescues?.map((rescue) => (
              <Button
                key={rescue.name}
                label={t('backup.rescueOpen', { date: formatDate(rescue.date, locale) })}
                block
                disabled={!idle}
                onPress={() => open({ uri: rescue.uri, name: rescue.name, size: null })}
              />
            ))
          )}
        </BackupCard>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, gap: spacing.lg },
});
