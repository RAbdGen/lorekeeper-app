import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ABILITIES } from '../../rules/abilities';
import { CLASS_IDS, isClassId } from '../../rules/classes';
import { isSkillId } from '../../rules/skills';
import { SRD51_ATTRIBUTION, SRD51_ATTRIBUTION_FR } from '../attribution';
import { loadSrdOrigins, SRD_ORIGINS_VERSION, type LocalizedText } from '../origins';
import meta from '../srd-origins.meta.json';

const ROOT = join(__dirname, '..', '..', '..');
const data = loadSrdOrigins();
const spellSlugs = new Set(
  (JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'srd-spells.json'), 'utf8')) as { spells: { slug: string }[] }).spells.map((s) => s.slug),
);

/** Every LocalizedText of the file with its path. */
function* localized(value: unknown, path: string): Generator<[string, LocalizedText]> {
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) yield* localized(v, `${path}[${i}]`);
    return;
  }
  const keys = Object.keys(value);
  if (keys.length === 2 && keys.includes('en') && keys.includes('fr')) {
    yield [path, value as LocalizedText];
    return;
  }
  for (const [k, v] of Object.entries(value)) yield* localized(v, `${path}.${k}`);
}

const tableShape = (text: string): number[][] => {
  const out: number[][] = [];
  let run: number[] = [];
  for (const line of [...text.split('\n'), '']) {
    if (line.startsWith('| ')) run.push(line.slice(2).split(' | ').length);
    else if (run.length > 0) {
      out.push(run);
      run = [];
    }
  }
  return out;
};

describe('embedded SRD origins', () => {
  it('carries the same version in the data file and in the small metadata file', () => {
    expect(data.version).toBe(SRD_ORIGINS_VERSION);
    expect(meta.version).toBe(SRD_ORIGINS_VERSION);
    expect(SRD_ORIGINS_VERSION).toMatch(/^5\.2\.1\+5\.1\+[0-9a-f]{12}$/);
  });

  it('has the expected number of entries per edition', () => {
    const count = (list: { edition: string }[], edition: string) => list.filter((x) => x.edition === edition).length;
    expect([count(data.species, '2024'), count(data.species, '2014')]).toEqual([9, 9]);
    expect([count(data.backgrounds, '2024'), count(data.backgrounds, '2014')]).toEqual([4, 1]);
    expect(data.originFeats).toHaveLength(4);
    expect([count(data.subclasses, '2024'), count(data.subclasses, '2014')]).toEqual([12, 12]);
    expect(meta.counts).toEqual({
      species2024: 9,
      races2014: 9,
      backgrounds2024: 4,
      backgrounds2014: 1,
      originFeats: 4,
      subclasses2024: 12,
      subclasses2014: 12,
    });
  });

  it('has unique ids within an edition, as slugs', () => {
    for (const list of [data.species, data.backgrounds, data.originFeats, data.subclasses]) {
      const keys = list.map((x) => `${x.edition}/${x.id}`);
      expect(new Set(keys).size).toBe(keys.length);
      for (const x of list) expect(x.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
    for (const s of data.species) {
      expect(new Set(s.traits.map((t) => t.id)).size).toBe(s.traits.length);
      expect(new Set(s.options.map((o) => o.id)).size).toBe(s.options.length);
      for (const o of s.options) expect(new Set(o.traits.map((t) => t.id)).size).toBe(o.traits.length);
    }
  });

  it('has complete, non-empty English and French text everywhere', () => {
    let texts = 0;
    for (const [path, t] of localized(data, '$')) {
      texts += 1;
      expect(`${path}.en: ${t.en.trim()}`).not.toBe(`${path}.en: `);
      expect(`${path}.fr: ${t.fr.trim()}`).not.toBe(`${path}.fr: `);
      // Same paragraph, bullet and table-row structure in both languages.
      expect(t.fr.split('\n').length).toBe(t.en.split('\n').length);
      expect(tableShape(t.fr)).toEqual(tableShape(t.en));
      for (const text of [t.en, t.fr]) {
        expect(text).not.toMatch(/[­ ‐‑]| {2}|\n\n|^\s|\s$/);
        for (const table of tableShape(text)) expect(new Set(table).size).toBe(1);
      }
    }
    expect(texts).toBeGreaterThan(700);
  });

  it('uses the neutral codes of the repository', () => {
    for (const s of data.subclasses) {
      expect(isClassId(s.classId)).toBe(true);
      expect(s.features.length).toBeGreaterThan(0);
      expect(s.firstLevel).toBe(Math.min(...s.features.map((f) => f.level)));
      for (const f of s.features) {
        expect(f.level).toBeGreaterThanOrEqual(1);
        expect(f.level).toBeLessThanOrEqual(20);
      }
      expect(s.features.map((f) => f.level)).toEqual([...s.features.map((f) => f.level)].sort((a, b) => a - b));
    }
    for (const b of data.backgrounds) {
      expect(b.skills.every(isSkillId)).toBe(true);
      expect(b.skills).toHaveLength(2);
      expect(b.abilityOptions.every((a) => (ABILITIES as readonly string[]).includes(a))).toBe(true);
    }
    for (const s of data.species) {
      expect(s.speedFt).toBeGreaterThan(0);
      expect(s.sizes.length).toBeGreaterThan(0);
      const bonuses = [s.abilityBonuses, ...s.options.map((o) => o.abilityBonuses)];
      for (const b of bonuses) {
        if (b === null) continue;
        for (const a of Object.keys(b.fixed)) expect((ABILITIES as readonly string[]).includes(a)).toBe(true);
      }
    }
  });

  it('has exactly one subclass per class and edition', () => {
    for (const edition of ['2024', '2014']) {
      const classes = data.subclasses.filter((s) => s.edition === edition).map((s) => s.classId);
      expect([...classes].sort()).toEqual([...CLASS_IDS].sort());
    }
  });

  it('keeps 2024 and 2014 rules apart', () => {
    for (const s of data.species) {
      if (s.edition === '2024') expect(s.abilityBonuses).toBeNull();
      else expect(s.abilityBonuses).not.toBeNull();
    }
    for (const b of data.backgrounds) {
      if (b.edition === '2024') {
        expect(b.abilityOptions).toHaveLength(3);
        expect(b.feat).not.toBeNull();
      } else expect(b.abilityOptions).toEqual([]);
    }
  });

  it('only grants SRD spells that exist in the spell data, and Origin feats that exist', () => {
    for (const s of data.species) {
      for (const g of [...s.spells, ...s.options.flatMap((o) => o.spells)]) {
        expect(spellSlugs.has(g.slug)).toBe(true);
        expect(g.level).toBeGreaterThanOrEqual(1);
      }
    }
    const feats = new Set(data.originFeats.map((f) => f.id));
    for (const b of data.backgrounds) if (b.feat) expect(feats.has(b.feat.id)).toBe(true);
  });

  it('matches the spot checks made against the PDFs', () => {
    const elf = data.species.find((s) => s.edition === '2024' && s.id === 'elf');
    expect(elf?.options.map((o) => o.id)).toEqual(['drow', 'high-elf', 'wood-elf']);
    expect(elf?.options.find((o) => o.id === 'wood-elf')?.speedFt).toBe(35);
    expect(elf?.options.find((o) => o.id === 'drow')?.spells).toEqual([
      { slug: 'dancing-lights', level: 1 },
      { slug: 'faerie-fire', level: 3 },
      { slug: 'darkness', level: 5 },
    ]);
    const tiefling = data.species.find((s) => s.edition === '2024' && s.id === 'tiefling');
    expect(tiefling?.options.map((o) => o.name.fr)).toEqual(['Abyssal', 'Chtonien', 'Infernal']);
    const hill = data.species.find((s) => s.edition === '2014' && s.id === 'dwarf')?.options[0];
    expect(hill?.name).toEqual({ en: 'Hill Dwarf', fr: 'Nain des collines' });
    expect(hill?.abilityBonuses?.fixed).toEqual({ wisdom: 1 });
    const halfElf = data.species.find((s) => s.edition === '2014' && s.id === 'half-elf');
    expect(halfElf?.abilityBonuses).toEqual({ fixed: { charisma: 2 }, choices: [{ count: 2, amount: 1, except: ['charisma'] }] });
    const sage = data.backgrounds.find((b) => b.edition === '2024' && b.id === 'sage');
    expect(sage?.abilityOptions).toEqual(['constitution', 'intelligence', 'wisdom']);
    expect(sage?.feat).toEqual({ id: 'magic-initiate', variant: 'wizard' });
    expect(sage?.skills).toEqual(['arcana', 'history']);
    const life = data.subclasses.find((s) => s.edition === '2024' && s.classId === 'cleric');
    expect(life?.name.fr).toBe('Domaine de la Vie');
    expect(life?.features.map((f) => f.level)).toEqual([3, 3, 3, 6, 17]);
    const evoker = data.subclasses.find((s) => s.edition === '2014' && s.classId === 'wizard');
    expect(evoker?.firstLevel).toBe(2);
    expect(evoker?.category).toEqual({ en: 'Arcane Tradition', fr: 'Tradition arcanique' });
  });

  it('carries the SRD 5.1 attribution, word for word', () => {
    expect(SRD51_ATTRIBUTION).toContain('System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC');
    expect(SRD51_ATTRIBUTION_FR).toContain('Document de Référence du Système 5.1');
    const notice = readFileSync(join(ROOT, 'NOTICE.md'), 'utf8');
    expect(notice).toContain(SRD51_ATTRIBUTION);
    expect(notice).toContain(SRD51_ATTRIBUTION_FR);
  });
});
