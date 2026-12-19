import { CormorantGaramond_500Medium_Italic } from '@expo-google-fonts/cormorant-garamond/500Medium_Italic';
import { CormorantGaramond_600SemiBold } from '@expo-google-fonts/cormorant-garamond/600SemiBold';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_400Regular_Italic } from '@expo-google-fonts/instrument-sans/400Regular_Italic';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { useFonts } from 'expo-font';

/**
 * Only the faces the app uses are imported from their own sub-path, so Metro
 * does not bundle the other weights of each package. `useFonts` works in Expo
 * Go (the `expo-font` config plugin does not).
 */
const FONT_FILES = {
  CormorantGaramond_600SemiBold,
  CormorantGaramond_500Medium_Italic,
  InstrumentSans_400Regular,
  InstrumentSans_400Regular_Italic,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
};

/** `[loaded, error]`: render once either one is set (a missing font falls back to the system font). */
export function useAppFonts(): [boolean, Error | null] {
  return useFonts(FONT_FILES);
}
