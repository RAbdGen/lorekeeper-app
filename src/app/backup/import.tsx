import { Stack, usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { BackupCard, formatDate } from '@/components/backup';
import { BottomSheet, Button, Icon, PressableScale, Segmented, Text } from '@/components/ui';
import { customOriginName } from '@/db';
import { applyBackup, type ImportResult } from '@/db/backup';
import { notifyDataImported } from '@/features/backup/events';
import { backupMeta, rescueStore } from '@/features/backup/files';
import { BackupError, MAX_BACKUP_BYTES, parseBackupBytes, type Backup } from '@/features/backup/format';
import { addsSomething, defaultSelection, planImport, type ImportPlan, type PlannedCharacter } from '@/features/backup/plan';
import { replaceAll } from '@/features/backup/run';
import { applySettings } from '@/features/backup/settings';
import { takePendingImport } from '@/features/import/pendingImport';
import { FileReadError, readFileBytes } from '@/features/import/pickFile';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useClassName } from '@/hooks/useClassName';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useLocale, useT } from '@/i18n';
import { colors, hitTarget, radii, screenGutter, spacing } from '@/theme';

type Mode = 'add' | 'replace';

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'review'; backup: Backup; plan: ImportPlan; failed: string | null }
  | { status: 'working' }
  | { status: 'done'; result: ImportResult };

/** A backup file, or a safety copy: read and checked in full, shown, and written only on request. */
export default function BackupImportScreen() {
  const db = useSQLiteContext();
  const { leave } = useScreenExit();
  const { t } = useT();
  const { locale } = useLocale();
  const bottom = useBottomInset(spacing.xxl);
  // Taken once, when the screen opens.
  const [file] = useState(takePendingImport);
  const [state, setState] = useState<State>(file ? { status: 'loading' } : { status: 'idle' });
  const [mode, setMode] = useState<Mode>('add');
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [confirming, setConfirming] = useState(false);
  // Set synchronously: a second tap comes before the next render.
  const busy = useRef(false);

  // "Back" does nothing while the database is being written.
  usePreventRemove(state.status === 'working');

  const errorText = (e: unknown, fallback: 'generic' | 'importFailed'): string => {
    if (e instanceof BackupError) return t(`backup.error.${e.code}`);
    if (e instanceof FileReadError) return t(`backup.error.${e.code === 'tooLarge' ? 'tooLarge' : 'unreadable'}`);
    return t(`backup.error.${fallback}`);
  };

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    (async () => {
      try {
        // Lets the loading state paint first.
        await new Promise((resolve) => setTimeout(resolve, 0));
        const backup = parseBackupBytes(await readFileBytes(file, MAX_BACKUP_BYTES));
        const plan = await planImport(db, backup);
        if (cancelled) return;
        setSelected(defaultSelection(plan));
        setState({ status: 'review', backup, plan, failed: null });
      } catch (e) {
        console.warn('[backup] file refused', e instanceof Error ? `${e.name}: ${e.message}` : e);
        if (!cancelled) setState({ status: 'error', message: errorText(e, 'generic') });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Read once: a change of language must not read the file again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, db]);

  const run = async (backup: Backup, plan: ImportPlan) => {
    if (busy.current) return;
    busy.current = true;
    setConfirming(false);
    setState({ status: 'working' });
    try {
      let result: ImportResult;
      if (mode === 'replace') {
        result = await replaceAll(db, backup, rescueStore, backupMeta());
        await applySettings(backup.settings);
      } else {
        result = await applyBackup(db, backup.data, { kind: 'add', characterIds: selected });
      }
      notifyDataImported();
      setState({ status: 'done', result });
    } catch (e) {
      console.error('[backup] import failed', e);
      setState({ status: 'review', backup, plan, failed: errorText(e, 'importFailed') });
    }
    busy.current = false;
  };

  const toggle = (id: number) =>
    setSelected((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  if (state.status !== 'review' && state.status !== 'done') {
    return (
      <View style={[styles.center, { paddingBottom: bottom }]} accessibilityLiveRegion="polite">
        <Stack.Screen options={{ title: t('backup.review.title') }} />
        {state.status === 'loading' || state.status === 'working' ? (
          <>
            <ActivityIndicator color={colors.accent} size="large" />
            <Text variant="body" style={styles.centerText}>
              {t(state.status === 'working' ? 'backup.working' : 'backup.review.loading')}
            </Text>
          </>
        ) : (
          <>
            <Text
              variant="body"
              color={state.status === 'error' ? 'danger' : 'text'}
              accessibilityRole={state.status === 'error' ? 'alert' : undefined}
              style={styles.centerText}
            >
              {state.status === 'error' ? state.message : t('backup.review.noFile')}
            </Text>
            <Button label={t('backup.review.back')} onPress={() => leave()} />
          </>
        )}
      </View>
    );
  }

  if (state.status === 'done') {
    const { added, missing } = state.result;
    return (
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: bottom }]}>
        <Stack.Screen options={{ title: t('backup.done.title') }} />
        <BackupCard title={t('backup.done.title')}>
          <Line label={t('backup.done.characters')} value={String(added.characters)} />
          <Line label={t('backup.done.classes')} value={String(added.customClasses)} />
          <Line label={t('backup.done.options')} value={String(added.customOrigins)} />
          <Line label={t('backup.done.spells')} value={String(added.spells)} />
        </BackupCard>
        {missing.length > 0 ? (
          <BackupCard title={t('backup.done.missing')}>
            {missing.map(({ slug, character }, i) => (
              <Text key={i} variant="small" color="textMuted">
                {t('backup.done.missingLine', { spell: slug, character })}
              </Text>
            ))}
          </BackupCard>
        ) : null}
        <Button label={t('backup.done.close')} variant="primary" block onPress={() => leave()} />
      </ScrollView>
    );
  }

  const { backup, plan, failed } = state;
  const { current } = plan;
  const canAdd = addsSomething(plan, selected);
  const empty = current.characters + current.customClasses + current.customOrigins + current.spells === 0;
  return (
    <>
      <Stack.Screen options={{ title: t('backup.review.title') }} />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View>
          <Text variant="body">{t('backup.review.date', { date: formatDate(backup.exportedAt, locale) })}</Text>
          {backup.appVersion !== '' ? (
            <Text variant="small" color="textMuted">
              {t('backup.review.version', { version: backup.appVersion })}
            </Text>
          ) : null}
          <Text variant="small" color="textMuted">
            {t('backup.privacy')}
          </Text>
        </View>

        <Segmented
          options={[
            { value: 'add', label: t('backup.review.add') },
            { value: 'replace', label: t('backup.review.replace') },
          ]}
          value={mode}
          onChange={setMode}
          accessibilityLabel={t('backup.review.modeLabel')}
        />
        <Text variant="small" color="textMuted">
          {t(mode === 'add' ? 'backup.review.addHint' : 'backup.review.replaceHint')}
        </Text>

        <BackupCard title={t('backup.review.characters')}>
          {plan.characters.length === 0 ? (
            <Text variant="small" color="textMuted">
              {t('backup.review.noCharacter')}
            </Text>
          ) : null}
          {plan.characters.map((character) => (
            <CharacterRow
              key={character.id}
              character={character}
              checked={mode === 'replace' || selected.has(character.id)}
              // "Replace everything" restores the whole file: there is nothing to choose.
              onToggle={mode === 'add' ? () => toggle(character.id) : null}
            />
          ))}
        </BackupCard>

        <BackupCard title={t('backup.review.classes')}>
          <Text variant="body">{t('backup.review.counts', plan.customClasses)}</Text>
        </BackupCard>
        <BackupCard title={t('backup.review.options')}>
          <Text variant="body">{t('backup.review.counts', plan.customOrigins)}</Text>
        </BackupCard>
        <BackupCard title={t('backup.review.spells')}>
          <Text variant="body">{t('backup.review.counts', plan.spells)}</Text>
        </BackupCard>

        {failed ? (
          <Text variant="body" color="danger" accessibilityRole="alert">
            {failed}
          </Text>
        ) : null}
        {mode === 'add' ? (
          <>
            {canAdd ? null : (
              <Text variant="small" color="textMuted">
                {t('backup.review.nothing')}
              </Text>
            )}
            <Button
              label={t('backup.review.addAction')}
              variant="primary"
              block
              disabled={!canAdd}
              onPress={() => void run(backup, plan)}
            />
          </>
        ) : (
          <Button label={t('backup.review.replaceAction')} variant="danger" block onPress={() => setConfirming(true)} />
        )}
      </ScrollView>

      <BottomSheet
        visible={confirming}
        title={t('backup.confirm.title')}
        closeLabel={t('backup.confirm.cancel')}
        onClose={() => setConfirming(false)}
      >
        <View style={styles.sheet}>
          <Text variant="body">
            {current.characters === 0
              ? t('backup.confirm.bodyNone')
              : current.characters === 1
                ? t('backup.confirm.body.one')
                : t('backup.confirm.body.many', { count: current.characters })}
          </Text>
          {empty ? null : (
            <Text variant="small" color="textMuted">
              {t('backup.confirm.rescue')}
            </Text>
          )}
          <Button label={t('backup.confirm.confirm')} variant="danger" block onPress={() => void run(backup, plan)} />
          <Button label={t('backup.confirm.cancel')} variant="ghost" block onPress={() => setConfirming(false)} />
        </View>
      </BottomSheet>
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line} accessible accessibilityLabel={`${label} : ${value}`}>
      <Text variant="body" style={styles.shrink}>
        {label}
      </Text>
      <Text variant="bodyStrong" color="accent">
        {value}
      </Text>
    </View>
  );
}

function CharacterRow({
  character,
  checked,
  onToggle,
}: {
  character: PlannedCharacter;
  checked: boolean;
  onToggle: (() => void) | null;
}) {
  const { t } = useT();
  const { locale } = useLocale();
  const classLabel = useClassName();
  const classes = character.classes
    .map(({ classId, customName, level }) =>
      t('backup.review.classLevel', { class: customName ? customOriginName({ name: customName }, locale) : classLabel(classId), level }),
    )
    .join(', ');
  const status =
    character.status === 'identical'
      ? t('backup.review.identical')
      : character.status === 'sameName'
        ? t('backup.review.sameName')
        : null;
  const missing =
    character.missing.length === 0
      ? null
      : character.missing.length === 1
        ? t('backup.review.missing.one')
        : t('backup.review.missing.many', { count: character.missing.length });
  return (
    <PressableScale
      onPress={onToggle ?? undefined}
      disabled={onToggle === null}
      pressedScale={0.985}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: onToggle === null }}
      accessibilityLabel={[character.name, classes, status, missing].filter(Boolean).join(', ')}
      style={styles.row}
    >
      <View style={[styles.box, checked && styles.boxChecked]}>
        {checked ? <Icon name="check" color={colors.onAccent} size={16} /> : null}
      </View>
      <View style={styles.rowText}>
        <Text variant="item" numberOfLines={2}>
          {character.name}
        </Text>
        {classes ? (
          <Text variant="small" color="textMuted">
            {classes}
          </Text>
        ) : null}
        {status ? (
          <Text variant="caption" color="accent">
            {status}
          </Text>
        ) : null}
        {missing ? (
          <Text variant="caption" color="danger">
            {missing}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.sm, gap: spacing.lg },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: screenGutter,
    backgroundColor: colors.background,
  },
  centerText: { textAlign: 'center' },
  sheet: { gap: spacing.md },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  shrink: { flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: hitTarget },
  rowText: { flex: 1, gap: spacing.xxs },
  box: {
    width: spacing.xl,
    height: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  boxChecked: { borderColor: colors.accent, backgroundColor: colors.accent },
});
