import Storage from 'expo-sqlite/kv-store';

import { getPreference, setLocalePreference } from '../../i18n/instance';
import { readStoredThemeId, writeStoredThemeId } from '../../theme/storedTheme';
import { readGrimoireEdition, saveGrimoireEdition } from '../spells/edition';
import { readNonSrd, saveNonSrd } from '../origins/nonSrd';
import { readPlayEffects, savePlayEffects } from '../play/logic';
import type { BackupSettings } from './format';

/** The preferences a backup carries. They live in the kv-store, apart from the database and its transaction. */
export function readSettings(): BackupSettings {
  return {
    locale: getPreference(),
    grimoireEdition: readGrimoireEdition(Storage),
    theme: readStoredThemeId(),
    playEffects: readPlayEffects(Storage),
    nonSrd: readNonSrd(Storage),
  };
}

/** Best effort, after the data is written: both functions swallow a storage failure. */
export async function applySettings(settings: BackupSettings): Promise<void> {
  if (settings.locale) await setLocalePreference(settings.locale);
  if (settings.theme) {
    try {
      // Shown at the next launch, like a choice whose reload failed.
      writeStoredThemeId(settings.theme);
    } catch (e) {
      console.warn('[backup] the theme could not be restored', e);
    }
  }
  if (settings.grimoireEdition) await saveGrimoireEdition(Storage, settings.grimoireEdition);
  if (settings.playEffects) await savePlayEffects(Storage, settings.playEffects);
  if (settings.nonSrd) await saveNonSrd(Storage, settings.nonSrd);
}
