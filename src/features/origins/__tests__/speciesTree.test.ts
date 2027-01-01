import { loadSrdOrigins } from '../../../data/origins';
import type { CustomOrigin } from '../../../db/customOrigins';
import {
  FOLD_ABOVE,
  filterOriginEntries,
  buildOriginCatalog,
  makeLookup,
  speciesEntries,
  speciesRows,
  type SpeciesRow,
} from '..';

// The SRD alone: these tests are about its entries, whatever the official index holds.
const catalog = buildOriginCatalog(loadSrdOrigins());

function custom(partial: Partial<CustomOrigin> & Pick<CustomOrigin, 'id' | 'kind'>): CustomOrigin {
  return {
    ref: `custom:${partial.id}`,
    classId: null,
    parentRef: null,
    edition: null,
    name: { fr: '', en: '' },
    description: { fr: '', en: '' },
    features: [],
    skills: [],
    spells: [],
    spellcasting: null,
    abilityBonuses: {},
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

// Synthetic user options.
const ownElf = custom({ id: 1, kind: 'species_option', parentRef: 'srd:2024:elf', name: { fr: 'Elfe test', en: 'Test elf' } });
const ownFolk = custom({ id: 2, kind: 'species', name: { fr: 'Peuple test', en: 'Test folk' }, edition: '2024' });
const ownFolkKin = custom({ id: 3, kind: 'species_option', parentRef: 'custom:2', name: { fr: 'Cousin test', en: 'Test kin' } });
const entries = speciesEntries(makeLookup(catalog, [ownElf, ownFolk, ownFolkKin]), 'fr');

function rows(edition: '2014' | '2024', query = '', over: Partial<Parameters<typeof speciesRows>[1]> = {}): SpeciesRow[] {
  const visible = filterOriginEntries(entries, { edition, includeOtherEdition: false, query });
  return speciesRows(visible, { query, currentRef: null, currentOption: null, toggled: {}, ...over });
}
const keys = (list: SpeciesRow[]) => list.map((r) => r.key);

describe('species picker rows', () => {
  it('lists the dwarf subrace under Dwarf in 2014 (the sub-option is visible in the list)', () => {
    const list = rows('2014');
    const at = keys(list).indexOf('family:srd:2014:dwarf');
    expect(list[at + 1]).toMatchObject({ type: 'option', key: 'option:srd:2014:dwarf/hill-dwarf' });
    const row = list[at + 1];
    expect(row.type === 'option' ? row.option.name : null).toBe('Nain des collines');
  });

  it('invents no dwarf subspecies in 2024', () => {
    const list = rows('2024');
    const dwarf = list.find((r) => r.key === 'family:srd:2024:dwarf');
    expect(dwarf).toMatchObject({ type: 'family', optionCount: 0, expanded: false });
    expect(keys(list)).not.toContain('option:srd:2024:dwarf/hill-dwarf');
  });

  it('unfolds the families of up to four options, folds the others (ten draconic ancestries)', () => {
    const list = rows('2014');
    expect(list.find((r) => r.key === 'family:srd:2014:dragonborn')).toMatchObject({ expanded: false, optionCount: 10 });
    expect(list.filter((r) => r.type === 'option' && r.entry.ref === 'srd:2014:dragonborn')).toHaveLength(0);
    expect(list.find((r) => r.key === 'family:srd:2014:elf')).toMatchObject({ expanded: true, optionCount: 1 });
    const goliath = rows('2024').find((r) => r.key === 'family:srd:2024:goliath');
    expect(goliath).toMatchObject({ expanded: false, optionCount: 6 });
    expect(FOLD_ABOVE).toBe(4);
  });

  it('lists the options of a species with the user’s own ones, and those of a custom species', () => {
    const list = rows('2024');
    const elfOptions = list.filter((r) => r.type === 'option' && r.entry.ref === 'srd:2024:elf').map((r) => r.key);
    expect(elfOptions).toEqual(['option:srd:2024:elf/drow', 'option:srd:2024:elf/wood-elf', 'option:srd:2024:elf/high-elf', 'option:custom:1']);
    expect(list.find((r) => r.key === 'family:srd:2024:elf')).toMatchObject({ optionCount: 4, expanded: true });
    expect(keys(list)).toContain('option:custom:3');
  });

  it('lets the user fold and unfold, over the default', () => {
    expect(rows('2024', '', { toggled: { 'srd:2024:elf': false } }).some((r) => r.key === 'option:srd:2024:elf/drow')).toBe(false);
    const open = rows('2014', '', { toggled: { 'srd:2014:dragonborn': true } });
    expect(open.filter((r) => r.type === 'option' && r.entry.ref === 'srd:2014:dragonborn')).toHaveLength(10);
  });

  it('a search that finds an option unfolds its folded family and lists that option only', () => {
    const list = rows('2014', 'drakeide noir');
    expect(keys(list)).toEqual(['family:srd:2014:dragonborn', 'option:srd:2014:dragonborn/black-dragon']);
    expect(list[0]).toMatchObject({ expanded: true, optionCount: 1 });
  });

  it('finds a sub-option by itself, in either language', () => {
    expect(keys(rows('2014', 'collines'))).toEqual(['family:srd:2014:dwarf', 'option:srd:2014:dwarf/hill-dwarf']);
    expect(keys(rows('2024', 'wood elf'))).toEqual(['family:srd:2024:elf', 'option:srd:2024:elf/wood-elf']);
    expect(keys(rows('2024', 'elfe test'))).toEqual(['family:srd:2024:elf', 'option:custom:1']);
  });

  it('a search by the species name keeps the default state of its family', () => {
    const list = rows('2014', 'drakeide');
    expect(list.find((r) => r.key === 'family:srd:2014:dragonborn')).toMatchObject({ expanded: false });
  });

  it('frames the current choice at the right level', () => {
    const onOption = rows('2024', '', { currentRef: 'srd:2024:elf', currentOption: 'srd:2024:elf/drow' });
    expect(onOption.find((r) => r.key === 'family:srd:2024:elf')).toMatchObject({ current: false });
    expect(onOption.find((r) => r.key === 'option:srd:2024:elf/drow')).toMatchObject({ current: true });
    expect(onOption.filter((r) => r.current)).toHaveLength(1);

    const onFamily = rows('2024', '', { currentRef: 'srd:2024:elf', currentOption: null });
    expect(onFamily.find((r) => r.key === 'family:srd:2024:elf')).toMatchObject({ current: true });
    expect(onFamily.filter((r) => r.current)).toHaveLength(1);
  });

  it('shows a folded family open when it holds the current option', () => {
    const list = rows('2014', '', { currentRef: 'srd:2014:dragonborn', currentOption: 'srd:2014:dragonborn/red-dragon' });
    expect(list.find((r) => r.key === 'family:srd:2014:dragonborn')).toMatchObject({ expanded: true, current: false });
    expect(list.find((r) => r.key === 'option:srd:2014:dragonborn/red-dragon')).toMatchObject({ current: true });
  });

  it('a current option that no longer exists leaves the species framed', () => {
    const list = rows('2024', '', { currentRef: 'srd:2024:elf', currentOption: 'custom:99' });
    expect(list.find((r) => r.key === 'family:srd:2024:elf')).toMatchObject({ current: true });
  });

  it('has unique keys, distinct for families and options', () => {
    const list = rows('2024');
    expect(new Set(keys(list)).size).toBe(list.length);
  });
});
