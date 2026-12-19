import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { CharacterForm } from '@/components/characters';
import { editionParam, stringParam } from '@/components/origins';
import { createCharacter } from '@/db';
import { emptyDraft, setDraftEdition, speedUnitFor } from '@/features/characters';
import { useScreenExit } from '@/hooks/useScreenExit';
import { useLocale, useT } from '@/i18n';

/**
 * Manual creation. On save, the new sheet replaces this screen (back goes to the list), and the screen that
 * offers the two modes when the form was opened from it (`from=new`).
 */
export default function FreeCharacterScreen() {
  const params = useLocalSearchParams<{ edition?: string; from?: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const { isHere, leave } = useScreenExit();
  const { t } = useT();
  const { locale } = useLocale();
  const unit = speedUnitFor(locale);
  const [initial] = useState(() => setDraftEdition(emptyDraft(unit), editionParam(params.edition) ?? '2024'));

  return (
    <>
      <Stack.Screen options={{ title: t('characterForm.newTitle') }} />
      <CharacterForm
        initial={initial}
        unit={unit}
        submitLabel={t('characterForm.save')}
        onCancel={() => router.back()}
        onSubmit={async (patch) => {
          const created = await createCharacter(db, patch);
          const sheet = { pathname: '/character/[id]', params: { id: String(created.id) } } as const;
          // Not over another screen, if the user left during the save.
          if (stringParam(params.from) === 'new') {
            if (leave(2)) router.push(sheet);
          } else if (isHere()) router.replace(sheet);
        }}
      />
    </>
  );
}
