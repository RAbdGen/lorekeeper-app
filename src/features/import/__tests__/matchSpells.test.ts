import type { SpellEdition, SpellSource } from '../../../db/spells';
import type { SpellEntry } from '../../spells/entries';
import { normalizeText } from '../../spells/normalize';
import { looseKey, matchSpells } from '../matchSpells';
import type { ImportedSpell } from '../types';

let nextId = 1;
function entry(fr: string, en: string, level: number, opts: { edition?: SpellEdition; source?: SpellSource } = {}): SpellEntry {
  return {
    id: nextId++,
    slug: en.toLowerCase().replace(/\W+/g, '-'),
    level,
    school: 'evocation',
    ritual: false,
    concentration: false,
    classes: ['wizard'],
    source: opts.source ?? 'srd',
    edition: opts.edition ?? '2024',
    text: {
      fr: { name: fr, castingTime: '', range: '', duration: '' },
      en: { name: en, castingTime: '', range: '', duration: '' },
    },
    searchName: { fr: normalizeText(fr), en: normalizeText(en) },
  };
}

const spell = (name: string, level: number): ImportedSpell => ({ name, level, status: 'prepared', sourceClass: null });

describe('matchSpells', () => {
  const fireball = entry('Boule de feu', 'Fireball', 3);
  const objects = entry('Animation des objets', 'Animate Objects', 5);
  const mist = entry("Pas brumeux", 'Misty Step', 2);
  const otto = entry("Danse irrésistible d'Otto", "Otto's Irresistible Dance", 6);
  const shield2014 = entry('Bouclier', 'Shield', 1, { edition: '2014', source: 'imported' });
  const shield2024 = entry('Bouclier', 'Shield', 1);
  const catalog = [fireball, objects, mist, otto, shield2014, shield2024];

  it('finds a spell by its normalised French or English name', () => {
    const [a, b, c] = matchSpells([spell('boule de feu', 3), spell('fireball', 3), spell("danse irresistible d’otto", 6)], catalog, '2014');
    expect(a.match).toEqual({ kind: 'found', spell: fireball });
    expect(b.match).toEqual({ kind: 'found', spell: fireball });
    expect(c.match).toEqual({ kind: 'found', spell: otto });
  });

  it('reports a spell that is not in the database', () => {
    const [m] = matchSpells([spell('sort inconnu', 2)], catalog, '2014');
    expect(m.match).toEqual({ kind: 'notFound' });
  });

  it("proposes a variant of the name ('animation d'objets') for confirmation, never silently", () => {
    const [m] = matchSpells([spell("animation d'objets", 5)], catalog, '2014');
    expect(m.match).toEqual({ kind: 'ambiguous', candidates: [objects], loose: true });
  });

  it("prefers the character's edition when an SRD spell and an imported one share a name", () => {
    expect(matchSpells([spell('bouclier', 1)], catalog, '2014')[0].match).toEqual({ kind: 'found', spell: shield2014 });
    expect(matchSpells([spell('bouclier', 1)], catalog, '2024')[0].match).toEqual({ kind: 'found', spell: shield2024 });
  });

  it('lists the candidates, best first, when the choice stays open', () => {
    const a = entry('Soin', 'Cure', 1, { edition: '2014', source: 'imported' });
    const b = entry('Soin', 'Cure', 1, { edition: '2014', source: 'custom' });
    const [m] = matchSpells([spell('soin', 1)], [a, b], '2014');
    expect(m.match.kind).toBe('ambiguous');
    expect(m.match.kind === 'ambiguous' && m.match.candidates).toEqual([a, b]);
  });

  it('uses the level of the sheet to tell homonyms apart', () => {
    const low = entry('Écho', 'Echo', 1);
    const high = entry('Écho', 'Echo', 4);
    expect(matchSpells([spell('écho', 4)], [low, high], '2014')[0].match).toEqual({ kind: 'found', spell: high });
  });

  it('asks for confirmation when the name matches but no spell has the level of the sheet', () => {
    const [m] = matchSpells([spell('boule de feu', 5)], catalog, '2014');
    expect(m.match).toEqual({ kind: 'ambiguous', candidates: [fireball], loose: false });
  });

  it('still asks when several homonyms exist and none has the sheet level', () => {
    const low = entry('Écho', 'Echo', 1);
    const high = entry('Écho', 'Echo', 4);
    const [m] = matchSpells([spell('écho', 2)], [low, high], '2014');
    expect(m.match.kind).toBe('ambiguous');
  });
});

describe('looseKey', () => {
  it('drops articles and prepositions, whatever the apostrophe', () => {
    expect(looseKey("Animation d'objets")).toBe(looseKey('Animation des objets'));
    expect(looseKey('Protection contre une énergie')).toBe(looseKey('Protection contre l’énergie'));
  });
});
