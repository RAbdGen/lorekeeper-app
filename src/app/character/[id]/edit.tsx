import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { CharacterForm } from '@/components/characters';
import { Text } from '@/components/ui';
import { getCharacter, updateCharacter, type Character } from '@/db';
import { draftFromCharacter, hpCurrentAfterEdit, speedUnitFor, type CharacterDraft } from '@/features/characters';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useLocale, useT } from '@/i18n';
import { colors, spacing } from '@/theme';

type State = { status: 'loading' } | { status: 'missing' } | { status: 'ready'; character: Character; draft: CharacterDraft };

/**
 * Edit every field of a sheet, including right after its creation. The draft
 * is built once, from the stored character, so a language change while
 * editing does not reset the typed values.
 */
export default function EditCharacterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const { leave } = useScreenExit();
  const { t } = useT();
  const { locale } = useLocale();
  const [unit] = useState(() => speedUnitFor(locale));
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    getCharacter(db, Number(id)).then(
      (character) => {
        if (cancelled) return;
        setState(character ? { status: 'ready', character, draft: draftFromCharacter(character, unit) } : { status: 'missing' });
      },
      () => !cancelled && setState({ status: 'missing' }),
    );
    return () => {
      cancelled = true;
    };
  }, [db, id, unit]);

  if (state.status !== 'ready') {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: t('characterForm.editTitle') }} />
        {state.status === 'loading' ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Text variant="body" color="textMuted">
            {t('sheet.notFoundBody')}
          </Text>
        )}
      </View>
    );
  }

  const { character } = state;
  return (
    <>
      <Stack.Screen options={{ title: t('characterForm.editTitle') }} />
      <CharacterForm
        characterId={character.id}
        initial={state.draft}
        unit={unit}
        submitLabel={t('characterForm.save')}
        onCancel={() => router.back()}
        onSubmit={async (patch) => {
          await updateCharacter(db, character.id, {
            ...patch,
            hpCurrent: hpCurrentAfterEdit(character.hpMax, character.hpCurrent, patch.hpMax),
          });
          leave();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.background },
});
