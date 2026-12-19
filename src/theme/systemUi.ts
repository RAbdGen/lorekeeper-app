import { NavigationBar } from 'expo-navigation-bar';
import * as SystemUI from 'expo-system-ui';
import { Appearance, Platform } from 'react-native';

import { activeTheme } from './colors';

/**
 * Aligns what the system draws with the active preset. Called at every start, before the first
 * render, from the root layout (not from `index.ts`: it imports native modules).
 *  - the app colour scheme, so system dialogs, the keyboard and the pickers match;
 *  - the root view background, so a resize or an overscroll never shows the wrong colour;
 *  - the style of the Android navigation buttons (effective with the buttons navigation and
 *    `enforceContrast: false`, set in the `expo-navigation-bar` plugin of `app.json`).
 * The status bar style is a component of the root layout. Each call is best effort: a system
 * that refuses leaves the defaults, which are dark like the splash screen.
 */
export function applySystemTheme(): void {
  try {
    Appearance.setColorScheme(activeTheme.scheme);
  } catch {
    // Keep the system default.
  }
  SystemUI.setBackgroundColorAsync(activeTheme.colors.background).catch(() => undefined);
  if (Platform.OS === 'android') {
    try {
      NavigationBar.setStyle(activeTheme.statusBar);
    } catch {
      // Keep the system default.
    }
  }
}
