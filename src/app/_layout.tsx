import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Suspense, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { DatabaseErrorBoundary } from '@/components/backup';
import { Text } from '@/components/ui';
import { DATABASE_NAME } from '@/db';
import { openDatabase } from '@/features/backup/databaseOpen';
import { useT } from '@/i18n';
import { activeTheme, colors, fontFamilies, spacing, useAppFonts } from '@/theme';
import { applySystemTheme } from '@/theme/systemUi';

// Keep the splash screen (same colour as the app) until the fonts are ready.
void SplashScreen.preventAutoHideAsync();

// Colour scheme, root background and navigation buttons of the active preset, before the first render.
applySystemTheme();

// The base theme carries the fonts and the light or dark flag the navigators read.
const baseNavigationTheme = activeTheme.scheme === 'dark' ? DarkTheme : DefaultTheme;

const navigationTheme: Theme = {
  ...baseNavigationTheme,
  colors: {
    ...baseNavigationTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
    notification: colors.accent,
  },
};

function DatabaseFallback() {
  const { t } = useT();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.accent} />
      <Text variant="small" color="textMuted">
        {t('grimoire.loading')}
      </Text>
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useAppFonts();
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={activeTheme.statusBar} />
      <DatabaseErrorBoundary>
      <Suspense fallback={<DatabaseFallback />}>
        {/* Children render only once openDatabase (migrations, SRD seed) has resolved. */}
        <SQLiteProvider databaseName={DATABASE_NAME} onInit={openDatabase} useSuspense>
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: colors.background },
              headerStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
              headerTintColor: colors.accent,
              headerTitleStyle: { fontFamily: fontFamilies.bodyMedium, color: colors.text },
              headerBackButtonDisplayMode: 'minimal',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="spell/[slug]" options={{ title: '' }} />
            <Stack.Screen name="spell/custom" options={{ title: '' }} />
            <Stack.Screen name="character/new" options={{ title: '' }} />
            <Stack.Screen name="character/free" options={{ title: '' }} />
            <Stack.Screen name="character/guided" options={{ title: '' }} />
            <Stack.Screen name="character/import" options={{ title: '' }} />
            <Stack.Screen name="character/[id]/index" options={{ title: '' }} />
            <Stack.Screen name="character/[id]/play" options={{ headerShown: false }} />
            <Stack.Screen name="character/[id]/edit" options={{ title: '' }} />
            <Stack.Screen name="character/[id]/spells" options={{ title: '' }} />
            <Stack.Screen name="origins/pick/species" options={{ title: '' }} />
            <Stack.Screen name="origins/pick/background" options={{ title: '' }} />
            <Stack.Screen name="origins/pick/subclass" options={{ title: '' }} />
            <Stack.Screen name="origins/species" options={{ title: '' }} />
            <Stack.Screen name="origins/background" options={{ title: '' }} />
            <Stack.Screen name="origins/subclass" options={{ title: '' }} />
            <Stack.Screen name="origins/custom" options={{ title: '' }} />
            <Stack.Screen name="origins/class" options={{ title: '' }} />
            <Stack.Screen name="origins/manage" options={{ title: '' }} />
            <Stack.Screen name="wiki/classes" options={{ title: '' }} />
            <Stack.Screen name="wiki/class/[id]" options={{ title: '' }} />
            <Stack.Screen name="wiki/species" options={{ title: '' }} />
            <Stack.Screen name="wiki/background" options={{ title: '' }} />
            <Stack.Screen name="wiki/feats" options={{ title: '' }} />
            <Stack.Screen name="wiki/feat/[id]" options={{ title: '' }} />
            <Stack.Screen name="backup/index" options={{ title: '' }} />
            <Stack.Screen name="backup/import" options={{ title: '' }} />
            <Stack.Screen name="theme" options={{ title: '' }} />
          </Stack>
        </SQLiteProvider>
      </Suspense>
      </DatabaseErrorBoundary>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    backgroundColor: colors.background,
  },
});
