import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { isClassId } from '../../rules/classes';
import { LOCALES, SPELL_SCHOOLS, type SpellText } from '../../db/spells';
import { FIVE_E_DATABASE_NOTICE, SRD_ATTRIBUTION, SRD_ATTRIBUTION_FR } from '../attribution';
import { loadSrdSpells, SRD_SPELL_COUNT, SRD_SPELLS_VERSION } from '../srdSpells';
import meta from '../srd-spells.meta.json';

const spells = loadSrdSpells();
const ROOT = join(__dirname, '..', '..', '..');

describe('embedded SRD 5.2.1 spells', () => {
  it('has 339 spells with the expected number per level', () => {
    expect(spells).toHaveLength(339);
    expect(SRD_SPELL_COUNT).toBe(339);
    const perLevel = Array.from({ length: 10 }, (_, level) => spells.filter((s) => s.level === level).length);
    expect(perLevel).toEqual([27, 57, 57, 42, 34, 38, 31, 20, 17, 16]);
  });

  it('carries the data version in the file and in the small metadata file', () => {
    const file = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'srd-spells.json'), 'utf8')) as { version: string };
    expect(file.version).toBe(SRD_SPELLS_VERSION);
    expect(meta.version).toBe(SRD_SPELLS_VERSION);
    expect(meta.spellCount).toBe(spells.length);
    expect(SRD_SPELLS_VERSION).toMatch(/^5\.2\.1\+[0-9a-f]{12}$/);
  });

  it('uses the neutral codes of the repository, unique SRD slugs and both locales', () => {
    const slugs = new Set<string>();
    for (const s of spells) {
      expect(s.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(s.slug.startsWith('custom-') || s.slug.startsWith('imported-')).toBe(false);
      expect(slugs.has(s.slug)).toBe(false);
      slugs.add(s.slug);
      expect(SPELL_SCHOOLS).toContain(s.school);
      expect(s.classes.length).toBeGreaterThan(0);
      expect(s.classes.every(isClassId)).toBe(true);
      expect([s.components.verbal, s.components.somatic, s.components.material]).toContain(true);
      for (const locale of LOCALES) {
        const t = s.translations?.[locale] as SpellText;
        expect(t).toBeDefined();
        for (const field of ['name', 'castingTime', 'range', 'duration', 'description'] as const) {
          expect(t[field].trim()).not.toBe('');
        }
        expect(t.material !== null).toBe(s.components.material);
      }
    }
  });

  it('keeps ritual and concentration out of the text fields', () => {
    expect(spells.filter((s) => s.ritual)).toHaveLength(29);
    for (const s of spells) {
      for (const locale of LOCALES) {
        const t = s.translations?.[locale] as SpellText;
        expect(t.castingTime).not.toMatch(/ritual|rituel/i);
        expect(t.duration).not.toMatch(/^concentration/i);
      }
    }
    const alarm = spells.find((s) => s.slug === 'alarm');
    expect(alarm).toMatchObject({ ritual: true, concentration: false });
    expect(alarm?.translations?.en?.castingTime).toBe('1 minute');
    expect(alarm?.translations?.fr?.castingTime).toBe('1 minute');
    expect(spells.find((s) => s.slug === 'hold-person')?.translations?.en?.duration).toBe('Up to 1 minute');
  });

  it('writes descriptions as plain lines, list items, table rows or stat block lines', () => {
    for (const s of spells) {
      for (const locale of LOCALES) {
        const t = s.translations?.[locale] as SpellText;
        for (const text of [t.description, t.higherLevels ?? 'x']) {
          expect(text).not.toMatch(/\n\n|^\n|\n$|  |-\n/);
        }
      }
    }
    const confusion = spells.find((s) => s.slug === 'confusion')?.translations?.fr?.description ?? '';
    expect(confusion.split('\n').filter((l) => l.startsWith('| '))).toHaveLength(5);
    const animate = spells.find((s) => s.slug === 'animate-objects')?.translations?.en?.description ?? '';
    expect(animate).toContain('> Str 16 (mod +3, save +3)');
  });

  it('matches the French and English versions of a few well-known spells', () => {
    const by = (slug: string) => spells.find((s) => s.slug === slug)?.translations;
    expect(by('fireball')?.fr?.name).toBe('Boule de feu');
    expect(by('magic-missile')?.fr?.name).toBe('Projectile magique');
    expect(by('wish')?.fr?.name).toBe('Souhait');
    expect(by('prismatic-spray')?.fr?.name).toBe('Embruns prismatiques');
    expect(by('cure-wounds')?.fr?.name).toBe('Soins');
  });
});

describe('attribution', () => {
  it('is in NOTICE.md, with the 5e-database commit and licence', () => {
    const notice = readFileSync(join(ROOT, 'NOTICE.md'), 'utf8');
    expect(notice).toContain(SRD_ATTRIBUTION);
    expect(notice).toContain(SRD_ATTRIBUTION_FR);
    expect(notice).toContain(FIVE_E_DATABASE_NOTICE.commit);
    expect(notice).toContain('MIT License');
    expect(meta.sources.englishText.fiveEDatabaseCommit).toBe(FIVE_E_DATABASE_NOTICE.commit);
    expect(notice).toContain(meta.sources.englishText.pdfSha256);
    expect(notice).toContain(meta.sources.frenchText.pdfSha256);
  });
});
