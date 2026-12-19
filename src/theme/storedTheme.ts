import { DEFAULT_THEME_ID, parseThemeId, type ThemeId } from './themes';

/** Key of the choice in `expo-sqlite/kv-store` (per-device preference, not part of the SQLite schema). */
export const THEME_STORAGE_KEY = 'lorekeeper.theme';

/** The synchronous part of `expo-sqlite/kv-store` the choice needs (a fake in tests). */
export interface ThemeStorage {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
}

/**
 * The device storage, or null when the native module is not there (Jest, web). Loaded with a
 * `require` inside a `try`: this file is imported by every screen through the theme, and tests
 * import the theme without a native runtime.
 */
function deviceStorage(): ThemeStorage | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('expo-sqlite/kv-store') as { default?: ThemeStorage } & Partial<ThemeStorage>;
    return module.default ?? (module.getItemSync ? (module as ThemeStorage) : null);
  } catch {
    return null;
  }
}

/**
 * The stored preset id, read synchronously (the first render needs the palette). A missing,
 * unknown or unreadable value is the default preset: a broken storage never blocks start-up.
 */
export function readStoredThemeId(storage: ThemeStorage | null = deviceStorage()): ThemeId {
  try {
    return parseThemeId(storage?.getItemSync(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_ID;
  }
}

/** Stores the choice, synchronously. Throws when it could not be written. */
export function writeStoredThemeId(id: ThemeId, storage: ThemeStorage | null = deviceStorage()): void {
  if (!storage) throw new Error('Theme storage is not available');
  storage.setItemSync(THEME_STORAGE_KEY, id);
}
