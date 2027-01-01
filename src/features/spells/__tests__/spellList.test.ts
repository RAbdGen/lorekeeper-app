import { SPELL_SCHOOLS } from '../../../db/spells';
import { CLASS_IDS } from '../../../rules/classes';
import type { SpellEntry } from '../entries';
import { EMPTY_FILTERS, type SpellFilters } from '../filters';
import { buildSpellList, spellListKey, type SpellList } from '../listItems';
import { srdEntries } from '../../../test-utils/srd';

let entries: SpellEntry[];
beforeAll(async () => {
  entries = await srdEntries();
});

/**
 * FlashList reads layouts[stickyIndex] on every scroll event and throws
 * "index out of bounds, not enough layouts" when an index is past the data.
 */
function expectConsistent(list: SpellList) {
  const { items, stickyIndices, spellCount } = list;
  for (const index of stickyIndices) {
    expect(Number.isInteger(index)).toBe(true);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(items.length);
    expect(items[index].kind).toBe('header');
  }
  // Ascending and without duplicates (FlashList binary-searches them).
  expect([...stickyIndices].sort((a, b) => a - b)).toEqual(stickyIndices);
  expect(new Set(stickyIndices).size).toBe(stickyIndices.length);
  // Every header is in the list of indices, and followed by at least one spell.
  expect(items.filter((i) => i.kind === 'header')).toHaveLength(stickyIndices.length);
  for (const index of stickyIndices) {
    expect(items[index + 1]?.kind).toBe('spell');
  }
  expect(spellCount).toBe(items.length - stickyIndices.length);
  expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
}

const SEARCHES = ['', 'fireball', 'boule', 'a', 'cure', 'zzzzzz', '  '];
const LEVELS: (number | null)[] = [null, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

describe('buildSpellList: indices always match the data', () => {
  it('holds for every combination of search, level, school, class, ritual, concentration and locale', () => {
    let combinations = 0;
    for (const locale of ['fr', 'en'] as const) {
      for (const search of SEARCHES) {
        for (const level of LEVELS) {
          for (const school of [null, ...SPELL_SCHOOLS]) {
            for (const classId of [null, 'wizard'] as const) {
              for (const [ritual, concentration] of [
                [false, false],
                [true, false],
                [false, true],
                [true, true],
              ] as const) {
                const filters: SpellFilters = { search, level, school, classId, ritual, concentration, custom: false };
                expectConsistent(buildSpellList(entries, filters, locale));
                combinations += 1;
              }
            }
          }
        }
      }
    }
    expect(combinations).toBeGreaterThan(5000);
  });

  it('covers every class and every school on their own', () => {
    for (const classId of CLASS_IDS) {
      expectConsistent(buildSpellList(entries, { ...EMPTY_FILTERS, classId }, 'en'));
    }
    for (const school of SPELL_SCHOOLS) {
      expectConsistent(buildSpellList(entries, { ...EMPTY_FILTERS, school }, 'fr'));
    }
  });

  it('handles an empty list: no items, no indices', () => {
    const none = buildSpellList(entries, { ...EMPTY_FILTERS, search: 'zzzzzz' }, 'en');
    expect(none).toEqual({ items: [], stickyIndices: [], spellCount: 0 });
    expect(buildSpellList([], EMPTY_FILTERS, 'en')).toEqual({ items: [], stickyIndices: [], spellCount: 0 });
  });

  it('handles a single result: one header then one spell', () => {
    const one = buildSpellList(entries, { ...EMPTY_FILTERS, search: 'disintegrate' }, 'en');
    expect(one.spellCount).toBe(1);
    expect(one.items).toHaveLength(2);
    expect(one.stickyIndices).toEqual([0]);
    expectConsistent(one);
  });

  it('keeps a single header when the filter removes all the other levels', () => {
    const level2 = buildSpellList(entries, { ...EMPTY_FILTERS, level: 2 }, 'en');
    expect(level2.stickyIndices).toEqual([0]);
    expect(level2.items.length).toBeGreaterThan(2);
    expectConsistent(level2);
  });

  it('shrinks the indices with the data (the list never keeps stale indices)', () => {
    const all = buildSpellList(entries, EMPTY_FILTERS, 'en');
    expect(all.stickyIndices).toHaveLength(10);
    const narrowed = buildSpellList(entries, { ...EMPTY_FILTERS, search: 'disintegrate' }, 'en');
    expect(Math.max(...all.stickyIndices)).toBeGreaterThan(narrowed.items.length);
    expect(Math.max(...narrowed.stickyIndices)).toBeLessThan(narrowed.items.length);
  });
});

describe('spellListKey', () => {
  it('changes with every input that changes the list content, and only with those', () => {
    const base = spellListKey(EMPTY_FILTERS, 'en');
    expect(spellListKey({ ...EMPTY_FILTERS }, 'en')).toBe(base);
    expect(spellListKey(EMPTY_FILTERS, 'fr')).not.toBe(base);
    expect(spellListKey({ ...EMPTY_FILTERS, search: 'a' }, 'en')).not.toBe(base);
    expect(spellListKey({ ...EMPTY_FILTERS, level: 0 }, 'en')).not.toBe(base);
    expect(spellListKey({ ...EMPTY_FILTERS, level: null }, 'en')).not.toBe(
      spellListKey({ ...EMPTY_FILTERS, level: 0 }, 'en'),
    );
    expect(spellListKey({ ...EMPTY_FILTERS, school: 'evocation' }, 'en')).not.toBe(base);
    expect(spellListKey({ ...EMPTY_FILTERS, classId: 'wizard' }, 'en')).not.toBe(base);
    expect(spellListKey({ ...EMPTY_FILTERS, ritual: true }, 'en')).not.toBe(base);
    expect(spellListKey({ ...EMPTY_FILTERS, concentration: true }, 'en')).not.toBe(base);
  });
});
