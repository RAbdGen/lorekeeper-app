import { SPELL_SCHOOLS } from '../../db/spells';
import { colors, schoolColors } from '../colors';
import { contrastRatio } from '../contrast';
import { readStoredThemeId, THEME_STORAGE_KEY, writeStoredThemeId, type ThemeStorage } from '../storedTheme';
import {
  DARK_THEME_IDS,
  DEFAULT_THEME_ID,
  isThemeId,
  LIGHT_THEME_IDS,
  parseThemeId,
  THEME_IDS,
  THEMES,
  veil,
  type ThemeColors,
} from '../themes';

const AA = 4.5;
const NON_TEXT = 3;

/** Every key a screen can read, so a preset can never miss one. */
const COLOR_KEYS = [
  'background',
  'surface',
  'surfaceRaised',
  'surfacePressed',
  'border',
  'borderStrong',
  'inputBorder',
  'text',
  'textMuted',
  'textFaint',
  'accent',
  'accentPressed',
  'accentSubtle',
  'onAccent',
  'danger',
  'dangerSubtle',
  'switchThumb',
  'overlay',
] as const satisfies readonly (keyof ThemeColors)[];

const SOLID_KEYS = COLOR_KEYS.filter((k) => !['accentSubtle', 'dangerSubtle', 'overlay'].includes(k));

/** CIE76 colour difference between two `#rrggbb` colours (a few units are invisible). */
function colourDistance(a: string, b: string): number {
  const lab = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, bl] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((r * 0.4124 + g * 0.3576 + bl * 0.1805) / 0.95047);
    const y = f(r * 0.2126 + g * 0.7152 + bl * 0.0722);
    const z = f((r * 0.0193 + g * 0.1192 + bl * 0.9505) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** `rgba(r, g, b, a)` laid over a solid colour, as `#rrggbb`. */
function over(veilColour: string, base: string): string {
  const [r, g, b, a] = veilColour.match(/[\d.]+/g)!.map(Number);
  const n = parseInt(base.slice(1), 16);
  const mix = (top: number, bottom: number) => Math.round(top * a + bottom * (1 - a));
  const out = [mix(r, (n >> 16) & 255), mix(g, (n >> 8) & 255), mix(b, n & 255)];
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

describe('theme list', () => {
  it('has ten presets: eight dark and two light', () => {
    expect(THEME_IDS).toHaveLength(10);
    expect(new Set(THEME_IDS).size).toBe(10);
    expect(DARK_THEME_IDS).toHaveLength(8);
    expect(LIGHT_THEME_IDS).toHaveLength(2);
    expect(Object.keys(THEMES).sort()).toEqual([...THEME_IDS].sort());
    for (const id of THEME_IDS) expect(THEMES[id].id).toBe(id);
  });

  it('pairs the scheme with the matching system bar style', () => {
    for (const id of THEME_IDS) {
      expect(THEMES[id].statusBar).toBe(THEMES[id].scheme === 'dark' ? 'light' : 'dark');
    }
  });

  it('makes every preset different from the others, surfaces and accent', () => {
    for (const a of THEME_IDS) {
      for (const b of THEME_IDS) {
        if (a >= b) continue;
        expect(THEMES[a].colors.background).not.toBe(THEMES[b].colors.background);
        expect(THEMES[a].colors.accent).not.toBe(THEMES[b].colors.accent);
        expect(colourDistance(THEMES[a].colors.accent, THEMES[b].colors.accent)).toBeGreaterThan(12);
      }
    }
  });
});

describe('default preset', () => {
  it('is the original look of the app, frozen', () => {
    expect(DEFAULT_THEME_ID).toBe('gilded');
    expect(THEMES.gilded.scheme).toBe('dark');
    expect(THEMES.gilded.colors).toEqual({
      background: '#14110F',
      surface: '#1C1815',
      surfaceRaised: '#262019',
      surfacePressed: '#2D251E',
      border: '#332B24',
      borderStrong: '#52463A',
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
    });
    expect(THEMES.gilded.schoolColors).toEqual({
      abjuration: '#7FA6DB',
      conjuration: '#DE9468',
      divination: '#D9CFA6',
      enchantment: '#DB8FB8',
      evocation: '#E87B6E',
      illusion: '#AE92DE',
      necromancy: '#9EBB6C',
      transmutation: '#6CC4B1',
    });
  });

  it('is what the app loads when nothing is stored (the tests run without a device storage)', () => {
    expect(colors).toBe(THEMES.gilded.colors);
    expect(schoolColors).toBe(THEMES.gilded.schoolColors);
  });

  it('keeps the card outlines at their known, subtle contrast', () => {
    const { border, borderStrong, surface } = THEMES.gilded.colors;
    expect(contrastRatio(border, surface)).toBeGreaterThan(1.1);
    expect(contrastRatio(borderStrong, surface)).toBeLessThan(2.1);
    expect(contrastRatio(borderStrong, THEMES.gilded.colors.background)).toBeGreaterThanOrEqual(2.0);
  });
});

describe.each(THEME_IDS)('preset %s', (id) => {
  const theme = THEMES[id];
  const c = theme.colors;
  const surfaces = [c.background, c.surface, c.surfaceRaised, c.surfacePressed];
  const isNew = id !== DEFAULT_THEME_ID;

  it('sets every colour key, as a valid colour', () => {
    expect(Object.keys(c).sort()).toEqual([...COLOR_KEYS].sort());
    for (const key of SOLID_KEYS) expect(c[key]).toMatch(/^#[0-9A-F]{6}$/);
    for (const key of ['accentSubtle', 'dangerSubtle', 'overlay'] as const) {
      expect(c[key]).toMatch(/^rgba\(\d+, \d+, \d+, [\d.]+\)$/);
    }
  });

  it('keeps the surfaces in order, from the page to the pressed row', () => {
    const lum = (hex: string) => contrastRatio(hex, theme.scheme === 'dark' ? '#000000' : '#FFFFFF');
    // Dark: each surface is lighter than the previous one. Light: the page and raised sheets are the lightest.
    if (theme.scheme === 'dark') {
      expect(lum(c.background)).toBeLessThan(lum(c.surface));
      expect(lum(c.surface)).toBeLessThan(lum(c.surfaceRaised));
      expect(lum(c.surfaceRaised)).toBeLessThan(lum(c.surfacePressed));
    } else {
      expect(lum(c.surfacePressed)).toBeGreaterThan(lum(c.surface));
      expect(lum(c.surface)).toBeGreaterThan(lum(c.background));
    }
  });

  it.each(['text', 'textMuted', 'textFaint', 'accent', 'accentPressed', 'danger'] as const)(
    '%s is AA on every surface',
    (token) => {
      for (const surface of surfaces) {
        expect(contrastRatio(c[token], surface)).toBeGreaterThanOrEqual(AA);
      }
    },
  );

  it('keeps the text on a filled accent AA', () => {
    expect(contrastRatio(c.onAccent, c.accent)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(c.onAccent, c.accentPressed)).toBeGreaterThanOrEqual(AA);
  });

  it('keeps accent and danger text AA on their own translucent veil', () => {
    for (const surface of surfaces) {
      expect(contrastRatio(c.accent, over(c.accentSubtle, surface))).toBeGreaterThanOrEqual(AA);
      expect(contrastRatio(c.danger, over(c.dangerSubtle, surface))).toBeGreaterThanOrEqual(AA);
    }
  });

  it('has a colour per school, AA on every surface, each one distinct', () => {
    expect(Object.keys(theme.schoolColors).sort()).toEqual([...SPELL_SCHOOLS].sort());
    const values = SPELL_SCHOOLS.map((school) => theme.schoolColors[school]);
    expect(new Set(values).size).toBe(SPELL_SCHOOLS.length);
    for (const school of SPELL_SCHOOLS) {
      for (const surface of surfaces) {
        expect(contrastRatio(theme.schoolColors[school], surface)).toBeGreaterThanOrEqual(AA);
      }
    }
    for (let i = 0; i < values.length; i++) {
      for (let j = i + 1; j < values.length; j++) {
        expect(colourDistance(values[i], values[j])).toBeGreaterThan(15);
      }
    }
  });

  it('keeps the accent apart from the danger colour', () => {
    expect(colourDistance(c.accent, c.danger)).toBeGreaterThan(20);
  });

  it('has a dim backdrop that darkens the screen', () => {
    const alpha = Number(c.overlay.match(/[\d.]+/g)![3]);
    expect(alpha).toBeGreaterThanOrEqual(0.5);
  });

  (isNew ? it : it.skip)('draws field outlines, icons and the switch with 3:1 contrast', () => {
    for (const surface of surfaces) {
      expect(contrastRatio(c.inputBorder, surface)).toBeGreaterThanOrEqual(NON_TEXT);
      expect(contrastRatio(c.accent, surface)).toBeGreaterThanOrEqual(NON_TEXT);
      expect(contrastRatio(c.textMuted, surface)).toBeGreaterThanOrEqual(NON_TEXT);
    }
    // The knob must stand out from the off track (the on track is the accent, the knob keeps its own colour).
    expect(contrastRatio(c.switchThumb, c.borderStrong)).toBeGreaterThanOrEqual(NON_TEXT);
  });
});

describe('veil', () => {
  it('writes a colour at an opacity', () => {
    expect(veil('#D4A857', 0.14)).toBe('rgba(212, 168, 87, 0.14)');
  });
});

describe('theme id', () => {
  it('recognises the presets', () => {
    for (const id of THEME_IDS) expect(isThemeId(id)).toBe(true);
    expect(isThemeId('neon')).toBe(false);
    expect(isThemeId(3)).toBe(false);
  });

  it('falls back to the default preset on a missing or unknown value', () => {
    expect(parseThemeId('frostdawn')).toBe('frostdawn');
    expect(parseThemeId('neon')).toBe(DEFAULT_THEME_ID);
    expect(parseThemeId('')).toBe(DEFAULT_THEME_ID);
    expect(parseThemeId(null)).toBe(DEFAULT_THEME_ID);
    expect(parseThemeId(undefined)).toBe(DEFAULT_THEME_ID);
  });
});

describe('stored theme', () => {
  const fake = (initial: string | null): ThemeStorage & { values: Map<string, string> } => {
    const values = new Map<string, string>();
    if (initial !== null) values.set(THEME_STORAGE_KEY, initial);
    return {
      values,
      getItemSync: (key) => values.get(key) ?? null,
      setItemSync: (key, value) => void values.set(key, value),
    };
  };

  it('reads the stored preset', () => {
    expect(readStoredThemeId(fake('vellum'))).toBe('vellum');
  });

  it('falls back to the default on an empty, unknown or unreadable storage', () => {
    expect(readStoredThemeId(fake(null))).toBe(DEFAULT_THEME_ID);
    expect(readStoredThemeId(fake('neon'))).toBe(DEFAULT_THEME_ID);
    expect(readStoredThemeId(null)).toBe(DEFAULT_THEME_ID);
    const broken: ThemeStorage = {
      getItemSync: () => {
        throw new Error('storage unavailable');
      },
      setItemSync: () => undefined,
    };
    expect(readStoredThemeId(broken)).toBe(DEFAULT_THEME_ID);
  });

  it('writes the choice under the theme key, and what is written is read back', () => {
    const storage = fake(null);
    writeStoredThemeId('sunken', storage);
    expect(storage.values.get(THEME_STORAGE_KEY)).toBe('sunken');
    expect(readStoredThemeId(storage)).toBe('sunken');
  });

  it('fails loudly when it cannot write, so the screen can say so', () => {
    expect(() => writeStoredThemeId('sunken', null)).toThrow();
  });
});
