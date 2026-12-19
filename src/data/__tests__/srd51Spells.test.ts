import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { isClassId } from '../../rules/classes';
import { LOCALES, SPELL_SCHOOLS, srdCounterpartSlug, type SpellText } from '../../db/spells';
import { FIVE_E_DATABASE_NOTICE, SRD51_ATTRIBUTION, SRD51_ATTRIBUTION_FR } from '../attribution';
import { loadSrd51Spells, SRD51_SPELL_COUNT, SRD51_SPELLS_VERSION } from '../srd51Spells';
import { loadSrdSpells } from '../srdSpells';
import meta from '../srd51-spells.meta.json';

const spells = loadSrd51Spells();
const bySlug = (slug: string) => spells.find((s) => s.slug === `srd51-${slug}`);
const ROOT = join(__dirname, '..', '..', '..');

describe('embedded SRD 5.1 spells (2014 rules)', () => {
  it('has 319 spells with the expected number per level', () => {
    expect(spells).toHaveLength(319);
    expect(SRD51_SPELL_COUNT).toBe(319);
    const perLevel = Array.from({ length: 10 }, (_, level) => spells.filter((s) => s.level === level).length);
    expect(perLevel).toEqual([24, 49, 54, 42, 31, 37, 31, 20, 16, 15]);
  });

  it('carries the data version in the file and in the small metadata file', () => {
    const file = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'srd51-spells.json'), 'utf8')) as { version: string };
    expect(file.version).toBe(SRD51_SPELLS_VERSION);
    expect(meta.version).toBe(SRD51_SPELLS_VERSION);
    expect(meta.spellCount).toBe(spells.length);
    expect(SRD51_SPELLS_VERSION).toMatch(/^5\.1\+[0-9a-f]{12}$/);
  });

  it('is 2014 data: unique srd51- slugs, the edition in the data, neutral codes, both locales', () => {
    const slugs = new Set<string>();
    for (const s of spells) {
      expect(s.slug).toMatch(/^srd51-[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(s.edition).toBe('2014');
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
        for (const text of [t.description, t.higherLevels ?? 'x']) {
          expect(text).not.toMatch(/\n\n|^\n|\n$|  |-\n|[­‐‑]/);
        }
      }
    }
  });

  it('links to the 2024 SRD by the slug: 317 shared, 2 only in 2014, 22 only in 2024', () => {
    const y2024 = new Set(loadSrdSpells().map((s) => s.slug));
    const counterparts = spells.map((s) => srdCounterpartSlug(s.slug));
    expect(counterparts.filter((slug) => y2024.has(slug))).toHaveLength(317);
    expect(spells.filter((s) => !y2024.has(srdCounterpartSlug(s.slug))).map((s) => s.slug).sort()).toEqual([
      'srd51-branding-smite',
      'srd51-feeblemind',
    ]);
    const y2014 = new Set(spells.map((s) => s.slug));
    expect([...y2024].filter((slug) => !y2014.has(srdCounterpartSlug(slug)))).toHaveLength(22);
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
    expect(bySlug('alarm')).toMatchObject({ ritual: true, concentration: false, level: 1, school: 'abjuration' });
    expect(bySlug('hold-person')?.translations?.en?.duration).toBe('Up to 1 minute');
    expect(bySlug('hold-person')?.translations?.fr?.duration).toBe('Jusqu’à 1 minute');
  });

  it('writes tables, lists and higher-level paragraphs as in the 2024 data', () => {
    const confusion = bySlug('confusion')?.translations;
    expect(confusion?.en?.description.split('\n').filter((l) => l.startsWith('| '))).toEqual([
      '| d10 | Behavior',
      expect.stringMatching(/^\| 1 \| The creature uses all its movement/),
      '| 2–6 | The creature doesn’t move or take actions this turn.',
      expect.stringMatching(/^\| 7–8 \| The creature uses its action/),
      '| 9–10 | The creature can act and move normally.',
    ]);
    expect(confusion?.fr?.description.split('\n').filter((l) => l.startsWith('| '))).toHaveLength(5);
    const teleport = bySlug('teleport')?.translations?.en?.description.split('\n').filter((l) => l.startsWith('| '));
    expect(teleport?.[0]).toBe('| Familiarity | Mishap | Similar Area | Off Target | On Target');
    expect(teleport).toHaveLength(8);
    expect(bySlug('animate-objects')?.translations?.en?.description).toContain('| Large | 50 | 10 | +6 to hit, 2d10 + 2 damage | 14 | 10');
    expect(bySlug('wish')?.translations?.fr?.description.split('\n').filter((l) => l.startsWith('• '))).toHaveLength(5);
    expect(bySlug('acid-arrow')?.translations?.en?.higherLevels).toMatch(/^When you cast this spell using a spell slot of 3rd level or higher/);
    // Cantrip scaling is part of the description in 5.1 (no "Cantrip Upgrade" paragraph).
    expect(bySlug('fire-bolt')?.translations?.en?.higherLevels).toBeNull();
    expect(bySlug('fire-bolt')?.translations?.en?.description).toMatch(/increases by 1d10 when you reach 5th level/);
  });

  it('has its own school, classes and wording where the 2014 rules differ from the 2024 ones', () => {
    const y2024 = loadSrdSpells();
    const changedSchool = spells.filter((s) => {
      const other = y2024.find((x) => x.slug === srdCounterpartSlug(s.slug));
      return other !== undefined && other.school !== s.school;
    });
    expect(changedSchool.length).toBeGreaterThan(10);
    expect(bySlug('acid-splash')?.school).toBe('conjuration');
    expect(y2024.find((s) => s.slug === 'acid-splash')?.school).toBe('evocation');
    expect(bySlug('feeblemind')).toMatchObject({ level: 8, classes: ['bard', 'druid', 'warlock', 'wizard'] });
    expect(bySlug('branding-smite')).toMatchObject({ level: 2, classes: ['paladin'] });
  });

  it('matches the French and English names of the official SRD 5.1', () => {
    const name = (slug: string, locale: 'fr' | 'en') => bySlug(slug)?.translations?.[locale]?.name;
    expect(name('fireball', 'fr')).toBe('Boule de feu');
    expect(name('wish', 'fr')).toBe('Souhait');
    expect(name('feeblemind', 'fr')).toBe('Esprit faible');
    expect(name('enlarge-reduce', 'fr')).toBe('Agrandissement/rapetissement');
    expect(name('acid-splash', 'en')).toBe('Acid Splash');
  });
});

describe('SRD 5.1 attribution', () => {
  it('is in NOTICE.md next to the 5.2.1 one, with the PDF hashes and the 5e-database file hash', () => {
    const notice = readFileSync(join(ROOT, 'NOTICE.md'), 'utf8');
    expect(notice).toContain(SRD51_ATTRIBUTION);
    expect(notice).toContain(SRD51_ATTRIBUTION_FR);
    expect(notice).toContain(meta.sources.englishText.pdfSha256);
    expect(notice).toContain(meta.sources.frenchText.pdfSha256);
    expect(notice).toContain(meta.sources.englishText.fiveEDatabaseFileSha256);
    expect(meta.sources.englishText.fiveEDatabaseCommit).toBe(FIVE_E_DATABASE_NOTICE.commit);
    expect(notice).toContain('Interdit à la revente');
  });

  it('is the text the SRD asks for, word for word', () => {
    expect(SRD51_ATTRIBUTION).toMatch(/^This work includes material taken from the System Reference Document 5\.1 \("SRD 5\.1"\) by Wizards of the Coast LLC and available at https:\/\/dnd\.wizards\.com\/resources\/systems-reference-document\. /);
    expect(SRD51_ATTRIBUTION_FR).toContain('dnd.wizards.com/fr/resources/systems-reference-document');
    expect(SRD51_ATTRIBUTION_FR).toContain('legalcode.fr');
  });
});
