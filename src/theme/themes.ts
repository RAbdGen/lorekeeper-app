import type { SpellSchool } from '../db/spells';

/**
 * Colour presets. Pure data: no import of a native module, so the tests (and the preview board)
 * can read it. `colors.ts` picks one at module load, from the choice stored on the device.
 *
 * Eight dark presets and two light ones. Every preset sets the whole palette (surfaces AND
 * accent): they must look different at a glance. The first one is the original look of the app
 * and never changes (frozen by a test).
 */

/** Every colour token a screen can use. */
export interface ThemeColors {
  background: string;
  surface: string;
  surfaceRaised: string;
  surfacePressed: string;
  /** Decorative separators and card outlines (not meant to be a 3:1 boundary). */
  border: string;
  borderStrong: string;
  /** Outline of a field the user types in or taps to open (3:1 on the surfaces in the new presets). */
  inputBorder: string;

  text: string;
  textMuted: string;
  /** Tertiary text (hints, counts). Still AA on every surface. */
  textFaint: string;

  accent: string;
  accentPressed: string;
  /** Translucent accent veil (selected row, badge), derived from `accent`. */
  accentSubtle: string;
  /** Text and icons drawn on a filled accent. */
  onAccent: string;

  /** Destructive actions and failures (delete, death save failures, form errors). */
  danger: string;
  dangerSubtle: string;
  /** Knob of the on/off switches. */
  switchThumb: string;

  /** Dimmed backdrop behind a modal sheet. */
  overlay: string;
}

export type SchoolColors = Record<SpellSchool, string>;

export type ThemeScheme = 'dark' | 'light';

export const THEME_IDS = [
  'gilded',
  'moonwatch',
  'deepwood',
  'amethyst',
  'embers',
  'velvet',
  'ashsteel',
  'sunken',
  'vellum',
  'frostdawn',
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

/** The original look of the app. */
export const DEFAULT_THEME_ID: ThemeId = 'gilded';

export interface Theme {
  id: ThemeId;
  scheme: ThemeScheme;
  /**
   * Style of the system bars (expo-status-bar and expo-navigation-bar vocabulary): `light` means
   * light icons, for a dark background.
   */
  statusBar: 'light' | 'dark';
  colors: ThemeColors;
  /** One discreet hue per school of magic, used as text and small markers. */
  schoolColors: SchoolColors;
}

/** `#rrggbb` as `rgba(r, g, b, a)`: the translucent veils are always derived from a solid token. */
export function veil(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** School hues light enough for AA on the dark surfaces, and apart from each other. */
const DARK_SCHOOLS: SchoolColors = {
  abjuration: '#7FA6DB',
  conjuration: '#DE9468',
  divination: '#D9CFA6',
  enchantment: '#DB8FB8',
  evocation: '#E87B6E',
  illusion: '#AE92DE',
  necromancy: '#9EBB6C',
  transmutation: '#6CC4B1',
};

/** School hues dark enough for AA on the light surfaces. */
const LIGHT_SCHOOLS: SchoolColors = {
  abjuration: '#2B5490',
  conjuration: '#8C4312',
  divination: '#5F5520',
  enchantment: '#8E2F66',
  evocation: '#A12B2B',
  illusion: '#5D3F9B',
  necromancy: '#42611A',
  transmutation: '#17615A',
};

/** Dark preset: veils and overlay derive from its own tokens. */
function darkTheme(id: ThemeId, base: Omit<ThemeColors, 'accentSubtle' | 'dangerSubtle' | 'overlay' | 'switchThumb'>): Theme {
  return {
    id,
    scheme: 'dark',
    statusBar: 'light',
    colors: {
      ...base,
      accentSubtle: veil(base.accent, 0.14),
      dangerSubtle: veil(base.danger, 0.14),
      switchThumb: base.text,
      overlay: veil(base.background, 0.78),
    },
    schoolColors: DARK_SCHOOLS,
  };
}

/** Light preset: the veils are a bit stronger on light surfaces, the overlay is a dark scrim. */
function lightTheme(
  id: ThemeId,
  base: Omit<ThemeColors, 'accentSubtle' | 'dangerSubtle' | 'overlay'>,
): Theme {
  return {
    id,
    scheme: 'light',
    statusBar: 'dark',
    colors: {
      ...base,
      accentSubtle: veil(base.accent, 0.1),
      dangerSubtle: veil(base.danger, 0.08),
      overlay: veil(base.text, 0.5),
    },
    schoolColors: LIGHT_SCHOOLS,
  };
}

const gilded: Theme = {
  id: 'gilded',
  scheme: 'dark',
  statusBar: 'light',
  colors: {
    background: '#14110F',
    surface: '#1C1815',
    surfaceRaised: '#262019',
    surfacePressed: '#2D251E',
    border: '#332B24',
    borderStrong: '#52463A',
    // The original look uses the card outline for its fields.
    inputBorder: '#332B24',

    text: '#EFE8DC',
    textMuted: '#B0A596',
    textFaint: '#968B7C',

    accent: '#D4A857',
    accentPressed: '#E3BC72',
    accentSubtle: 'rgba(212, 168, 87, 0.14)',
    onAccent: '#14110F',

    danger: '#E58A7C',
    dangerSubtle: 'rgba(229, 138, 124, 0.14)',
    switchThumb: '#EFE8DC',

    overlay: 'rgba(8, 6, 5, 0.74)',
  },
  schoolColors: DARK_SCHOOLS,
};

export const THEMES: Record<ThemeId, Theme> = {
  gilded,
  // Ink-blue night, pale moonlight accent.
  moonwatch: darkTheme('moonwatch', {
    background: '#0C0F16',
    surface: '#11151F',
    surfaceRaised: '#161C29',
    surfacePressed: '#1B2232',
    border: '#212839',
    borderStrong: '#374157',
    inputBorder: '#66718A',
    text: '#E1E5EF',
    textMuted: '#A5ADC0',
    textFaint: '#8B93A7',
    accent: '#9CB8E8',
    accentPressed: '#B9CCEF',
    onAccent: '#0A0C12',
    danger: '#E58A7C',
  }),
  // Forest floor, lichen-green accent.
  deepwood: darkTheme('deepwood', {
    background: '#0D140F',
    surface: '#131D17',
    surfaceRaised: '#1A261E',
    surfacePressed: '#1F2E24',
    border: '#25352A',
    borderStrong: '#3D5244',
    inputBorder: '#677E6F',
    text: '#E3EDE7',
    textMuted: '#A5C0AE',
    textFaint: '#8BA794',
    accent: '#8ECCA3',
    accentPressed: '#A7D7B7',
    onAccent: '#0B110D',
    danger: '#EE9A8C',
  }),
  // Violet dusk, lilac accent.
  amethyst: darkTheme('amethyst', {
    background: '#100D15',
    surface: '#17121E',
    surfaceRaised: '#1F1828',
    surfacePressed: '#251D2F',
    border: '#2B2336',
    borderStrong: '#463B54',
    inputBorder: '#766986',
    text: '#E7E3EE',
    textMuted: '#B1A5C0',
    textFaint: '#978BA7',
    accent: '#C2A0EE',
    accentPressed: '#D5BEF4',
    onAccent: '#0E0B11',
    danger: '#E58A7C',
  }),
  // Banked hearth, orange accent. Errors lean pink so they stay apart from the accent.
  embers: darkTheme('embers', {
    background: '#150F0C',
    surface: '#1F1512',
    surfaceRaised: '#281C18',
    surfacePressed: '#30221C',
    border: '#372822',
    borderStrong: '#554139',
    inputBorder: '#856E66',
    text: '#EEE5E2',
    textMuted: '#C0ACA5',
    textFaint: '#A7928B',
    accent: '#E98E49',
    accentPressed: '#ECA269',
    onAccent: '#120C0A',
    danger: '#F2889A',
  }),
  // Wine-dark hall, blush-rose accent. Errors lean orange so they stay apart from the accent.
  velvet: darkTheme('velvet', {
    background: '#150C0F',
    surface: '#1F1116',
    surfaceRaised: '#29171D',
    surfacePressed: '#311C23',
    border: '#382129',
    borderStrong: '#563842',
    inputBorder: '#896772',
    text: '#EEE2E6',
    textMuted: '#C0A5AE',
    textFaint: '#A78B94',
    accent: '#E9A5BE',
    accentPressed: '#F0C2D3',
    onAccent: '#120A0D',
    danger: '#F09A6C',
  }),
  // Neutral graphite, silver accent: no hue at all.
  ashsteel: darkTheme('ashsteel', {
    background: '#101012',
    surface: '#17181A',
    surfaceRaised: '#1E2022',
    surfacePressed: '#242629',
    border: '#2A2C2F',
    borderStrong: '#44474B',
    inputBorder: '#727579',
    text: '#E7E8E9',
    textMuted: '#AEB2B7',
    textFaint: '#93989F',
    accent: '#C5CBD3',
    accentPressed: '#D9DDE2',
    onAccent: '#0D0E0F',
    danger: '#E58A7C',
  }),
  // Flooded crypt, aqua accent.
  sunken: darkTheme('sunken', {
    background: '#0B1516',
    surface: '#101E20',
    surfaceRaised: '#16282A',
    surfacePressed: '#1A3032',
    border: '#203739',
    borderStrong: '#365559',
    inputBorder: '#5E7F82',
    text: '#E1EEEF',
    textMuted: '#A5BEC0',
    textFaint: '#8BA4A7',
    accent: '#69D3CC',
    accentPressed: '#84DBD6',
    onAccent: '#0A1213',
    danger: '#EE9A8C',
  }),
  // Cream page, deep bronze accent.
  vellum: lightTheme('vellum', {
    background: '#FAF6EE',
    surface: '#F3ECDD',
    surfaceRaised: '#FFFCF6',
    surfacePressed: '#E2D7C4',
    border: '#DDD1BA',
    borderStrong: '#8F8068',
    inputBorder: '#7C6E57',
    text: '#1F1A14',
    textMuted: '#4E4538',
    textFaint: '#615645',
    accent: '#724800',
    accentPressed: '#573500',
    onAccent: '#FFFBF2',
    danger: '#A12B2B',
    switchThumb: '#FFFCF6',
  }),
  // Cool morning, deep teal accent.
  frostdawn: lightTheme('frostdawn', {
    background: '#F4F7FA',
    surface: '#EBF0F5',
    surfaceRaised: '#FFFFFF',
    surfacePressed: '#D9E1EB',
    border: '#D3DCE7',
    borderStrong: '#76879C',
    inputBorder: '#68798E',
    text: '#131B26',
    textMuted: '#3E4A5B',
    textFaint: '#516074',
    accent: '#095E68',
    accentPressed: '#064A53',
    onAccent: '#F4FBFC',
    danger: '#A12B2B',
    switchThumb: '#FFFFFF',
  }),
};

export const DARK_THEME_IDS: readonly ThemeId[] = THEME_IDS.filter((id) => THEMES[id].scheme === 'dark');
export const LIGHT_THEME_IDS: readonly ThemeId[] = THEME_IDS.filter((id) => THEMES[id].scheme === 'light');

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value);
}

/** Parses a stored value; anything unknown (or missing) is the default preset. */
export function parseThemeId(raw: string | null | undefined): ThemeId {
  return isThemeId(raw) ? raw : DEFAULT_THEME_ID;
}
