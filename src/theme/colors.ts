import { readStoredThemeId } from './storedTheme';
import { THEMES, type Theme, type ThemeColors } from './themes';

/**
 * Colour tokens of the active preset (`themes.ts`). The preset is read once, when this module
 * loads, from the choice stored on the device; changing it reloads the app. So `colors` is a plain
 * object that every `StyleSheet.create` can read at module load.
 *
 * The default preset is warm near-black surfaces, ivory text and a gold accent. Every text colour
 * of every preset is checked against the surfaces it sits on (WCAG AA, 4.5:1) in
 * `__tests__/themes.test.ts`.
 */
export const activeTheme: Theme = THEMES[readStoredThemeId()];

export const colors: ThemeColors = activeTheme.colors;

/**
 * One discreet hue per school of magic. They are used as text and as small markers, so each one
 * is AA on the surfaces of its preset.
 */
export const schoolColors = activeTheme.schoolColors;

export type ColorToken = keyof ThemeColors;
