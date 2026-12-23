import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CharacterCard } from '@/components/characters';
import { ArcaneEmblem, Button, Text } from '@/components/ui';
import type { CharacterSummary } from '@/db';
import { GUIDED_CREATION_ENABLED, newCharacterRoute } from '@/features/creation';
import { setPendingImport } from '@/features/import/pendingImport';
import { FileReadError, pickImportFile } from '@/features/import/pickFile';
import { resolveSpecies } from '@/features/origins';
import { useCharacterList } from '@/hooks/useCharacters';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useOriginLookup } from '@/hooks/useOriginLookup';
import { useLocale, useT } from '@/i18n';
import { colors, screenGutter, spacing } from '@/theme';

/** Characters tab: cards, most recently updated first, refreshed each time the tab gains focus. */
export default function CharactersScreen() {
  const { t } = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const list = useCharacterList();
  const { locale } = useLocale();
  const { lookup } = useOriginLookup();

  const openNew = useCallback(() => router.push(newCharacterRoute()), [router]);
  const openCharacter = useCallback(
    (c: CharacterSummary) => router.push({ pathname: '/character/[id]', params: { id: String(c.id) } }),
    [router],
  );
  const guard = useNavigationGuard();
  const playCharacter = useCallback(
    (c: CharacterSummary) => guard(() => router.push({ pathname: '/character/[id]/play', params: { id: String(c.id) } })),
    [guard, router],
  );
  const [picking, setPicking] = useState(false);
  // The picker opens here; the import screen reads and reviews the chosen file.
  const startImport = useCallback(async () => {
    setPicking(true);
    try {
      const file = await pickImportFile();
      if (file) {
        // Not a route parameter: the router would decode the already percent-encoded URI a second time.
        setPendingImport(file);
        router.push('/character/import');
      }
    } catch (e) {
      Alert.alert(t('import.title'), t(`import.error.${e instanceof FileReadError ? e.code : 'pickFailed'}`, { mb: 0 }));
    } finally {
      setPicking(false);
    }
  }, [router, t]);
  const characters = list.status === 'ready' ? list.data : [];

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.title}>
          {t('characters.title')}
        </Text>
      </View>
      {characters.length > 0 ? (
        <View style={styles.actions}>
          <Button
            label={t('import.button')}
            accessibilityLabel={t('import.buttonLabel')}
            compact
            busy={picking}
            onPress={startImport}
          />
          <Button label={t('characters.newCharacter')} icon="plus" compact onPress={openNew} />
        </View>
      ) : null}

      {list.status === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : list.status === 'error' ? (
        <View style={styles.center}>
          <Text variant="body" color="textMuted">
            {t('characters.loadError')}
          </Text>
          <Button label={t('characters.retry')} onPress={list.reload} />
        </View>
      ) : characters.length === 0 ? (
        <View style={styles.empty}>
          <Animated.View entering={FadeIn.duration(600).reduceMotion(ReduceMotion.System)}>
            <ArcaneEmblem />
          </Animated.View>
          <Animated.View
            entering={FadeInDown.duration(420).delay(220).reduceMotion(ReduceMotion.System)}
            style={styles.copy}
          >
            <Text variant="headline" style={styles.centerText}>
              {t('characters.emptyTitle')}
            </Text>
            <Text variant="body" color="textMuted" style={styles.centerText}>
              {t(GUIDED_CREATION_ENABLED ? 'characters.emptyBodyGuided' : 'characters.emptyBody')}
            </Text>
            <Button label={t('characters.newCharacter')} icon="plus" variant="primary" onPress={openNew} style={styles.cta} />
            <Button
              label={t('import.button')}
              accessibilityLabel={t('import.buttonLabel')}
              busy={picking}
              onPress={startImport}
            />
          </Animated.View>
        </View>
      ) : (
        <FlatList
          data={characters}
          keyExtractor={(c) => String(c.id)}
          renderItem={({ item }) => (
            <CharacterCard character={item} speciesLabel={resolveSpecies(lookup, item, locale).label} onPress={openCharacter} onPlay={playCharacter} />
          )}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={Separator}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: screenGutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: screenGutter,
    paddingBottom: spacing.md,
  },
  title: { flexShrink: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    paddingHorizontal: screenGutter + spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  copy: { gap: spacing.sm, alignItems: 'center' },
  centerText: { textAlign: 'center' },
  cta: { marginTop: spacing.lg },
  list: { paddingHorizontal: screenGutter, paddingTop: spacing.xs, paddingBottom: spacing.xl },
  separator: { height: spacing.md },
});
