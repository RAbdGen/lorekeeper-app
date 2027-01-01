import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { useCharacterSheet } from '@/hooks/useCharacters';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { bulletList, useLocale, useT } from '@/i18n';
import { Hint } from './parts';
import { styles } from './styles';

/** The spells of a saved character, and the way to change them: they are saved on their own screen, not by this form. */
export function SpellsSection({ characterId }: { characterId: number | null }) {
  const { t } = useT();
  return characterId === null ? <Hint>{t('characterForm.spellsNew')}</Hint> : <SavedSpells characterId={characterId} />;
}

function SavedSpells({ characterId }: { characterId: number }) {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const guard = useNavigationGuard();
  const sheet = useCharacterSheet(characterId, locale);
  const names = sheet.status === 'ready' ? sheet.data.spells.map((s) => s.spell.name) : [];
  return (
    <>
      {sheet.status === 'ready' ? (
        <Text variant="body" color={names.length > 0 ? 'text' : 'textMuted'}>
          {names.length > 0 ? bulletList(names).trim() : t('characterForm.spellsNone')}
        </Text>
      ) : null}
      <View style={styles.inlineStart}>
        <Button
          label={t('characterForm.spellsManage')}
          icon="plus"
          compact
          onPress={() => guard(() => router.push({ pathname: '/character/[id]/spells', params: { id: String(characterId) } }))}
        />
      </View>
      <Hint>{t('characterForm.spellsHint')}</Hint>
    </>
  );
}
