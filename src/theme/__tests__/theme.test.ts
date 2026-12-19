import { SPELL_SCHOOLS } from '../../db/spells';
import { colors, schoolColors } from '../colors';
import { contrastRatio } from '../contrast';
import { textStyles } from '../typography';

const AA = 4.5;

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });

  it('rejects anything but #rrggbb', () => {
    expect(() => contrastRatio('red', '#ffffff')).toThrow();
  });
});

describe('theme colours', () => {
  const surfaces = [colors.background, colors.surface, colors.surfaceRaised, colors.surfacePressed];

  it.each(['text', 'textMuted', 'textFaint', 'accent', 'accentPressed', 'danger'] as const)(
    '%s is AA on every surface',
    (token) => {
      for (const surface of surfaces) {
        expect(contrastRatio(colors[token], surface)).toBeGreaterThanOrEqual(AA);
      }
    },
  );

  it('keeps the on-accent text AA on the accent', () => {
    expect(contrastRatio(colors.onAccent, colors.accent)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(colors.onAccent, colors.accentPressed)).toBeGreaterThanOrEqual(AA);
  });

  it('has a colour per school, AA on every surface', () => {
    expect(Object.keys(schoolColors).sort()).toEqual([...SPELL_SCHOOLS].sort());
    for (const school of SPELL_SCHOOLS) {
      for (const surface of surfaces) {
        expect(contrastRatio(schoolColors[school], surface)).toBeGreaterThanOrEqual(AA);
      }
    }
  });

  it('gives every school a distinct colour', () => {
    expect(new Set(Object.values(schoolColors)).size).toBe(SPELL_SCHOOLS.length);
  });

  it('keeps the page background close to the documented #14110F', () => {
    expect(colors.background).toBe('#14110F');
    expect(colors.accent).toBe('#D4A857');
  });
});

describe('text styles', () => {
  it('never set fontWeight (each weight is its own font family)', () => {
    for (const style of Object.values(textStyles)) {
      expect(style.fontWeight).toBeUndefined();
      expect(style.lineHeight).toBeGreaterThan(style.fontSize as number);
    }
  });
});
