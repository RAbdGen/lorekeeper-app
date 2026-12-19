import { reloadAppAsync } from 'expo';
import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemeOption } from '@/components/theme';
import { Button, Text } from '@/components/ui';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useT } from '@/i18n';
import {
  activeTheme,
  colors,
  DARK_THEME_IDS,
  LIGHT_THEME_IDS,
  readStoredThemeId,
  screenGutter,
  spacing,
  THEMES,
  writeStoredThemeId,
  type ThemeId,
} from '@/theme';

/** Under this width (dp) the presets stack in one column instead of two. */
const TWO_COLUMNS_MIN_WIDTH = 320;
/** How long to wait for the reload before telling it did not happen. */
const RELOAD_TIMEOUT_MS = 6000;

type Status = 'idle' | 'applying' | 'saveFailed' | 'reloadFailed';

/**
 * Settings > Theme. Choosing a preset only selects it; "Apply" stores it (synchronously, the next
 * start reads it before the first render) and reloads the app, because every style is built once
 * from the palette at load. Only reachable from Settings, so no form can be open and unsaved
 * behind it.
 */
export default function ThemeScreen() {
  const { t } = useT();
  const bottom = useBottomInset(spacing.lg);
  const { width: windowWidth } = useWindowDimensions();
  // What a previous, failed reload left stored: it applies at the next launch.
  const [stored, setStored] = useState<ThemeId>(readStoredThemeId);
  const [selected, setSelected] = useState<ThemeId>(stored);
  const [status, setStatus] = useState<Status>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const columns = windowWidth >= TWO_COLUMNS_MIN_WIDTH ? 2 : 1;
  const optionWidth = Math.floor((windowWidth - 2 * screenGutter - (columns - 1) * spacing.md) / columns);
  const busy = status === 'applying';
  // A choice left pending by a failed reload can still be taken back.
  const unchanged = selected === activeTheme.id && stored === activeTheme.id;

  const apply = async () => {
    if (busy || unchanged) return;
    setStatus('applying');
    try {
      writeStoredThemeId(selected);
    } catch {
      setStatus('saveFailed');
      return;
    }
    setStored(selected);
    if (selected === activeTheme.id) {
      // Already on screen: the pending choice is dropped, nothing to reload.
      setStatus('idle');
      return;
    }
    try {
      await reloadAppAsync('Theme changed');
      // The JS context is gone when the reload works; if we are still here, it did not happen.
      timer.current = setTimeout(() => setStatus('reloadFailed'), RELOAD_TIMEOUT_MS);
    } catch {
      setStatus('reloadFailed');
    }
  };

  const badgeOf = (id: ThemeId): string | undefined =>
    id === activeTheme.id ? t('theme.current') : id === stored ? t('theme.pending') : undefined;

  const group = (ids: readonly ThemeId[], title: string) => (
    <View style={styles.group}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.grid}>
        {ids.map((id) => {
          const theme = THEMES[id];
          const name = t(`theme.name.${id}`);
          return (
            <ThemeOption
              key={id}
              theme={theme}
              name={name}
              badge={badgeOf(id)}
              selected={selected === id}
              width={optionWidth}
              accessibilityLabel={t('theme.optionLabel', {
                name,
                scheme: t(theme.scheme === 'dark' ? 'theme.schemeDark' : 'theme.schemeLight'),
              })}
              onSelect={() => {
                if (busy) return;
                setSelected(id);
                setStatus('idle');
              }}
            />
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t('theme.title') }} />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text variant="small" color="textMuted">
          {t('theme.intro')}
        </Text>
        <View style={styles.groups} accessibilityRole="radiogroup" accessibilityLabel={t('theme.groupLabel')}>
          {group(DARK_THEME_IDS, t('theme.groupDark'))}
          {group(LIGHT_THEME_IDS, t('theme.groupLight'))}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: bottom }]}>
        {status === 'saveFailed' || status === 'reloadFailed' ? (
          <Text variant="small" color="danger" accessibilityLiveRegion="polite">
            {t(`theme.${status}`)}
          </Text>
        ) : (
          <Text variant="small" color="textMuted">
            {t('theme.reloadNotice')}
          </Text>
        )}
        <Button
          label={busy ? t('theme.applying') : t('theme.apply')}
          accessibilityLabel={t('theme.apply')}
          variant="primary"
          block
          busy={busy}
          disabled={unchanged}
          onPress={() => void apply()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.lg },
  groups: { gap: spacing.xl },
  group: { gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  footer: {
    gap: spacing.md,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
