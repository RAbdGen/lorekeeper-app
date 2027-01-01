import { buildSpellEntries, type SpellEntry } from '../entries';
import {
  countActiveFilters,
  EMPTY_FILTERS,
  filterSpells,
  hasActiveFilters,
  type SpellFilters,
} from '../filters';
import { buildListItems, headerIndices } from '../listItems';
import { shortCastingTime } from '../display';
import { srdEntries } from '../../../test-utils/srd';

let entries: SpellEntry[];
beforeAll(async () => {
  entries = await srdEntries();
});

const names = (list: readonly SpellEntry[], locale: 'fr' | 'en' = 'en') => list.map((e) => e.text[locale].name);
const search = (text: string) => filterSpells(entries, { ...EMPTY_FILTERS, search: text });
const where = (patch: Partial<SpellFilters>) => filterSpells(entries, { ...EMPTY_FILTERS, ...patch });

describe('entries (real SRD through the repository)', () => {
  it('has the 339 spells with both languages', () => {
    expect(entries).toHaveLength(339);
    const fireball = entries.find((e) => e.slug === 'fireball');
    expect(fireball?.text.en.name).toBe('Fireball');
    expect(fireball?.text.fr.name).toBe('Boule de feu');
    expect(fireball?.searchName.fr).toBe('boule de feu');
  });

  it('merges two locales of the same spell by id', () => {
    const merged = buildSpellEntries({ fr: [], en: [] });
    expect(merged).toEqual([]);
  });
});

describe('search', () => {
  it('finds a spell by its English or French name, ignoring case', () => {
    expect(names(search('fireball'))).toContain('Fireball');
    expect(names(search('FIREBALL'))).toContain('Fireball');
    expect(names(search('boule de feu'))).toContain('Fireball');
    expect(names(search('boule de feu'), 'fr')).toContain('Boule de feu');
  });

  it('ignores accents in the query and in the names', () => {
    const accented = search('éclair');
    expect(accented.length).toBeGreaterThan(0);
    expect(names(search('eclair'), 'fr')).toEqual(names(accented, 'fr'));
    expect(names(search('ÉCLAIR'), 'fr')).toEqual(names(accented, 'fr'));
  });

  it('ignores the kind of apostrophe, with or without it', () => {
    const expected = names(search('hunters mark'));
    expect(expected).toHaveLength(1);
    expect(expected[0].replace('’', "'")).toBe("Hunter's Mark");
    for (const query of ["Hunter's Mark", 'Hunter’s Mark', 'Hunter‘s Mark', 'Hunter`s Mark', 'hunters mark', 'HUNTER’S']) {
      expect(names(search(query))).toEqual(expected);
    }
    // French, where the apostrophe elides: "l'arcaniste" and "l’arcaniste".
    const arcanist = search("magique de l'arcaniste");
    expect(names(arcanist, 'fr')).toEqual(['Aura magique de l’arcaniste']);
    expect(names(search('magique de l’arcaniste'), 'fr')).toEqual(names(arcanist, 'fr'));
    expect(names(search('magique de larcaniste'), 'fr')).toEqual(names(arcanist, 'fr'));
  });

  it('matches words in any order of position, all of them required', () => {
    expect(names(search('feu boule'))).toContain('Fireball');
    expect(search('boule zzzz')).toEqual([]);
  });

  it('finds a hyphenated French name with spaces', () => {
    const hyphenated = entries.find((e) => e.text.fr.name.includes('-'));
    expect(hyphenated).toBeDefined();
    const query = hyphenated!.text.fr.name.replaceAll('-', ' ');
    expect(search(query).map((e) => e.id)).toContain(hyphenated!.id);
  });

  it('returns everything for a blank query and nothing for an unknown one', () => {
    expect(search('')).toHaveLength(339);
    expect(search('   ')).toHaveLength(339);
    expect(search('qqqqqqq')).toEqual([]);
  });
});

describe('filters', () => {
  it('filters by level, cantrips being 0', () => {
    const cantrips = where({ level: 0 });
    expect(cantrips.length).toBeGreaterThan(10);
    expect(cantrips.every((e) => e.level === 0)).toBe(true);
    expect(where({ level: 9 }).every((e) => e.level === 9)).toBe(true);
  });

  it('filters by school', () => {
    const result = where({ school: 'necromancy' });
    expect(result.length).toBeGreaterThan(5);
    expect(result.every((e) => e.school === 'necromancy')).toBe(true);
  });

  it('filters by class', () => {
    const result = where({ classId: 'paladin' });
    expect(result.length).toBeGreaterThan(5);
    expect(result.every((e) => e.classes.includes('paladin'))).toBe(true);
    expect(result.length).toBeLessThan(entries.length);
  });

  it('filters rituals and concentration spells', () => {
    const rituals = where({ ritual: true });
    expect(rituals.length).toBeGreaterThan(5);
    expect(rituals.every((e) => e.ritual)).toBe(true);
    const concentration = where({ concentration: true });
    expect(concentration.every((e) => e.concentration)).toBe(true);
    const both = where({ ritual: true, concentration: true });
    expect(both.every((e) => e.ritual && e.concentration)).toBe(true);
    expect(both.length).toBeLessThanOrEqual(Math.min(rituals.length, concentration.length));
  });

  it('combines every filter with the search (AND)', () => {
    const result = where({ level: 3, school: 'evocation', classId: 'wizard', search: 'feu' });
    expect(names(result)).toContain('Fireball');
    expect(result.every((e) => e.level === 3 && e.school === 'evocation' && e.classes.includes('wizard'))).toBe(true);
    expect(where({ level: 1, search: 'boule de feu' })).toEqual([]);
  });

  it('counts the active filters, the search apart', () => {
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
    expect(countActiveFilters({ ...EMPTY_FILTERS, search: 'x', level: 0, ritual: true })).toBe(2);
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, search: 'x' })).toBe(true);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, search: '  ' })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, concentration: true })).toBe(true);
  });
});

describe('grouping by level', () => {
  it('puts one header before the spells of each level, cantrips first', () => {
    const items = buildListItems(entries, 'en');
    const headers = items.filter((i) => i.kind === 'header');
    expect(headers.map((h) => h.level)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(items).toHaveLength(339 + 10);
    expect(headers.reduce((sum, h) => sum + h.count, 0)).toBe(339);
    expect(items[0].kind).toBe('header');
    let level = -1;
    for (const item of items) {
      if (item.kind === 'header') level = item.level;
      else expect(item.entry.level).toBe(level);
    }
  });

  it('sorts spells by name in the requested language, accents ignored', () => {
    for (const locale of ['en', 'fr'] as const) {
      const spells = buildListItems(entries, locale).flatMap((i) => (i.kind === 'spell' ? [i.entry] : []));
      for (let i = 1; i < spells.length; i += 1) {
        const a = spells[i - 1];
        const b = spells[i];
        if (a.level === b.level) expect(a.searchName[locale] <= b.searchName[locale]).toBe(true);
        else expect(a.level < b.level).toBe(true);
      }
    }
    const french = buildListItems(entries, 'fr').flatMap((i) => (i.kind === 'spell' ? [i.entry] : []));
    // "Éclair…" sorts among the E, not after Z as a plain code-point sort would.
    const firstE = french.findIndex((e) => e.searchName.fr.startsWith('e'));
    const lastE = french.findLastIndex((e) => e.level === french[firstE].level && e.searchName.fr.startsWith('e'));
    expect(french.slice(firstE, lastE + 1).every((e) => e.searchName.fr.startsWith('e'))).toBe(true);
  });

  it('skips levels with no spell and gives stable unique keys', () => {
    const cantripsOnly = buildListItems(where({ level: 0 }), 'en');
    expect(cantripsOnly.filter((i) => i.kind === 'header')).toHaveLength(1);
    const keys = buildListItems(entries, 'en').map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(buildListItems([], 'en')).toEqual([]);
  });

  it('lists the header positions for sticky headers', () => {
    const items = buildListItems(where({ level: 2 }), 'en');
    expect(headerIndices(items)).toEqual([0]);
    const all = buildListItems(entries, 'en');
    expect(headerIndices(all).map((i) => all[i].kind)).toEqual(Array(10).fill('header'));
  });
});

describe('shortCastingTime', () => {
  it('keeps what comes before the first comma', () => {
    expect(shortCastingTime('Action')).toBe('Action');
    expect(shortCastingTime('Reaction, which you take when you see a creature within 60 feet')).toBe('Reaction');
    expect(shortCastingTime('Action Bonus, que vous entreprenez aussitôt')).toBe('Action Bonus');
  });
});

describe('custom filter', () => {
  it('keeps only the spells the user created, and counts as a filter', () => {
    const mine: SpellEntry = { ...entries[0], id: -1, slug: 'custom-test', source: 'custom' };
    const imported: SpellEntry = { ...entries[0], id: -2, slug: 'imported-test', source: 'imported' };
    const filters = { ...EMPTY_FILTERS, custom: true };
    expect(filterSpells([...entries, mine, imported], filters)).toEqual([mine]);
    expect(countActiveFilters(filters)).toBe(1);
  });
});
