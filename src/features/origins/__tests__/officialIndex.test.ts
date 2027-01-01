import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { checkOfficialIndex } from '../../../data/officialIndexCheck';
import { loadSrdOrigins } from '../../../data/origins';
import type { CustomOrigin } from '../../../db/customOrigins';
import { en, fr } from '../../../i18n/catalogs';
import { CLASS_IDS } from '../../../rules/classes';
import { SYNTHETIC_INDEX, syntheticCatalog } from '../../../test-utils/officialIndexFixture';
import {
  backgroundChoiceKeys,
  backgroundEntries,
  buildOriginCatalog,
  countOtherEdition,
  customOriginGroups,
  describeBackground,
  describeSpecies,
  describeSpeciesOption,
  describeSubclass,
  digestPoints,
  filterOriginEntries,
  findDigest,
  getOriginCatalog,
  hasEntryNamed,
  makeLookup,
  nameKey,
  recognizeBackground,
  recognizeSpecies,
  recognizeSubclass,
  resolveBackground,
  resolveSpecies,
  resolveSubclass,
  speciesChoiceKeys,
  speciesEntries,
  speciesRows,
  subclassAliasRef,
  subclassCategory,
  subclassChoiceKeys,
  subclassEntries,
  suggestOrigin,
  tierFilterChoices,
  type OriginEntry,
} from '..';

const srd = loadSrdOrigins();
const catalog = syntheticCatalog();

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

// The user's own children of an index species and of an SRD one.
const ownOfIndex = custom({ id: 1, kind: 'species_option', parentRef: 'srd:2024:zorblat', name: { fr: 'Zorblate perso', en: 'My Zorblat' } });
const ownOfSrd = custom({ id: 2, kind: 'species_option', parentRef: 'srd:2024:elf', name: { fr: 'Elfe perso', en: 'My Elf' } });
const ownPath = custom({ id: 3, kind: 'subclass', classId: 'barbarian', name: { fr: 'Voie perso', en: 'My path' } });
const lookup = makeLookup(catalog, [ownOfIndex, ownOfSrd, ownPath]);
/** The same catalog once the index lost its entries. */
const withoutIndex = makeLookup(buildOriginCatalog(srd), [ownOfIndex]);

describe('the synthetic index used by these tests', () => {
  it('passes the validator, so that the tests describe a valid index', () => {
    const result = checkOfficialIndex(SYNTHETIC_INDEX, { srd, classIds: CLASS_IDS });
    expect(result.errors).toEqual([]);
  });
});

describe('catalog with an index', () => {
  it('indexes the entries by ref, next to the SRD ones', () => {
    expect([...catalog.indexSpecies.keys()].sort()).toEqual(['srd:2014:zorblat', 'srd:2024:zorblat']);
    expect([...catalog.indexBackgrounds.keys()].sort()).toEqual(['srd:2014:wanderer-of-nowhere', 'srd:2024:wanderer-of-nowhere']);
    expect([...catalog.indexSubclasses.keys()].sort()).toEqual(['srd:2014:zorb-path', 'srd:2024:path-of-zorb', 'srd:2024:zorb-college']);
    expect([...catalog.indexOptions.keys()].sort()).toEqual([
      'srd:2014:zorblat/hill-zorblat',
      'srd:2024:elf/elf-extra',
      'srd:2024:elf/elf-glade',
      'srd:2024:zorblat/zorblat-red',
    ]);
    expect([...catalog.indexClasses.keys()]).toEqual(['2024:zorbmancer']);
    // The SRD maps are the SRD's alone.
    expect(catalog.species.has('srd:2024:zorblat')).toBe(false);
    expect(catalog.species.size).toBe(18);
  });

  it('is the SRD plus the embedded index file, entry for entry', () => {
    const embedded = getOriginCatalog();
    const kinds = (kind: string) => embedded.index.entries.filter((e) => e.kind === kind).length;
    expect(embedded.indexSpecies.size).toBe(kinds('species'));
    expect(embedded.indexBackgrounds.size).toBe(kinds('background'));
    expect(embedded.indexSubclasses.size).toBe(kinds('subclass'));
    expect(embedded.indexOptions.size).toBe(kinds('species_option'));
    expect(embedded.indexClasses.size).toBe(kinds('class'));
    expect(embedded.species.size).toBe(srd.species.length);
  });

  it('lets the SRD win over an index entry that collides with it (the validator refuses such a file)', () => {
    const clash = buildOriginCatalog(srd, {
      version: 1,
      entries: [
        { kind: 'species', edition: '2024', id: 'dwarf', name: { en: 'Impostor', fr: 'Imposteur' }, book: 'phb-2024' },
        { kind: 'species_option', edition: '2024', id: 'drow', parentId: 'elf', name: { en: 'Impostor', fr: 'Imposteur' }, book: 'phb-2024' },
      ],
      digests: [],
    });
    expect(clash.indexSpecies.size).toBe(0);
    expect(clash.indexOptions.size).toBe(0);
    expect(describeSpecies(clash, 'srd:2024:dwarf')?.tier).toBe('srd');
  });

  it('finds the digest of an SRD entry and of an index entry, per kind', () => {
    expect(findDigest(catalog, 'species', 'srd:2024:dwarf')?.idea.en).toBe('A synthetic note on an SRD species');
    expect(findDigest(catalog, 'species', 'srd:2024:zorblat')?.idea.en).toBe('A synthetic folk');
    expect(findDigest(catalog, 'species_option', 'srd:2024:elf/drow')?.idea.en).toBe('A synthetic note on an SRD option');
    expect(findDigest(catalog, 'species_option', 'srd:2024:zorblat/zorblat-red')?.idea.fr).toBe('A red synthetic folk (fr)');
    expect(findDigest(catalog, 'background', 'srd:2024:sage')).not.toBeNull();
    expect(findDigest(catalog, 'subclass', 'srd:2024:path-of-zorb')).not.toBeNull();
    // Another edition, another kind, an option ref for a plain kind, no ref: none.
    expect(findDigest(catalog, 'species', 'srd:2014:dwarf')).toBeNull();
    expect(findDigest(catalog, 'background', 'srd:2024:zorblat')).toBeNull();
    expect(findDigest(catalog, 'species', 'srd:2024:elf/drow')).toBeNull();
    expect(findDigest(catalog, 'species_option', 'srd:2024:elf')).toBeNull();
    expect(findDigest(catalog, 'species', 'custom:1')).toBeNull();
    expect(findDigest(catalog, 'species', null)).toBeNull();
  });
});

describe('tier of an entry', () => {
  it('is found in the catalog, whatever the srd: prefix of the ref', () => {
    expect(describeSpecies(catalog, 'srd:2024:dwarf')?.tier).toBe('srd');
    expect(describeSpecies(catalog, 'srd:2024:zorblat')?.tier).toBe('index');
    expect(describeSpeciesOption(catalog, 'srd:2024:elf/drow')).toMatchObject({ tier: 'srd', speciesRef: 'srd:2024:elf' });
    expect(describeSpeciesOption(catalog, 'srd:2024:elf/elf-extra')).toMatchObject({ tier: 'index', speciesRef: 'srd:2024:elf' });
    expect(describeSpeciesOption(catalog, 'srd:2024:zorblat/zorblat-red')).toMatchObject({ tier: 'index', speciesRef: 'srd:2024:zorblat' });
    expect(describeBackground(catalog, 'srd:2024:sage')?.tier).toBe('srd');
    expect(describeBackground(catalog, 'srd:2024:wanderer-of-nowhere')?.tier).toBe('index');
    expect(describeSubclass(catalog, 'srd:2024:path-of-zorb')).toMatchObject({ tier: 'index', classId: 'barbarian' });
    expect(describeSpecies(catalog, 'srd:2024:nothing')).toBeNull();
    expect(describeSpecies(catalog, 'custom:1')).toBeNull();
  });

  it('ignores an index option whose species is nowhere', () => {
    const orphan = buildOriginCatalog(srd, {
      version: 1,
      entries: [{ kind: 'species_option', edition: '2024', id: 'lost', parentId: 'nobody', name: { en: 'Lost', fr: 'Perdu' }, book: 'phb-2024' }],
      digests: [],
    });
    expect(describeSpeciesOption(orphan, 'srd:2024:nobody/lost')).toBeNull();
  });

  it('labels a species, its option and its edition, with the tier of the species', () => {
    const species = { species: 'x', speciesRef: 'srd:2024:zorblat', speciesOptionRef: null };
    expect(resolveSpecies(lookup, species, 'fr')).toMatchObject({ label: 'Zorblate', source: 'index', ref: 'srd:2024:zorblat', edition: '2024' });
    const red = { species: 'x', speciesRef: 'srd:2024:zorblat', speciesOptionRef: 'srd:2024:zorblat/zorblat-red' };
    // The name of the option already says its species: not repeated.
    expect(resolveSpecies(lookup, red, 'fr')).toMatchObject({ label: 'Zorblate rouge', source: 'index', optionLabel: 'Zorblate rouge', optionRef: red.speciesOptionRef });
    expect(resolveSpecies(lookup, red, 'en').label).toBe('Red Zorblat');
    const extraOfIndex = { species: 'x', speciesRef: 'srd:2024:elf', speciesOptionRef: 'srd:2024:elf/elf-extra' };
    expect(resolveSpecies(lookup, extraOfIndex, 'fr')).toMatchObject({ label: 'Elfe (Extra)', source: 'srd' });
    // An index option under an SRD species: the species keeps its tier.
    const extra = { species: 'x', speciesRef: 'srd:2024:elf', speciesOptionRef: 'srd:2024:elf/elf-glade' };
    expect(resolveSpecies(lookup, extra, 'en')).toMatchObject({ label: 'Elf of the Glade', source: 'srd', optionRef: extra.speciesOptionRef });
    expect(resolveSpecies(lookup, extra, 'fr').label).toBe('Elfe de la clairière');
    // The user's own option under an index species.
    expect(resolveSpecies(lookup, { species: 'x', speciesRef: 'srd:2024:zorblat', speciesOptionRef: 'custom:1' }, 'fr')).toMatchObject({
      label: 'Zorblate perso',
      source: 'index',
      optionRef: 'custom:1',
    });
  });

  it('does not take an option of another species', () => {
    const wrong = { species: 'Texte', speciesRef: 'srd:2024:dwarf', speciesOptionRef: 'srd:2024:zorblat/zorblat-red' };
    expect(resolveSpecies(lookup, wrong, 'fr')).toMatchObject({ label: 'Texte', optionLabel: null, optionRef: null });
  });

  it('labels a background and a subclass with their tier', () => {
    expect(resolveBackground(lookup, { background: 'x', backgroundRef: 'srd:2024:wanderer-of-nowhere' }, 'fr')).toMatchObject({
      label: 'Errant de nulle part',
      source: 'index',
      edition: '2024',
    });
    expect(resolveBackground(lookup, { background: 'x', backgroundRef: 'srd:2024:sage' }, 'en').source).toBe('srd');
    const subclass = { subclass: 'x', subclassRef: 'srd:2024:path-of-zorb', classId: 'barbarian' as const };
    expect(resolveSubclass(lookup, subclass, 'fr')).toMatchObject({ label: 'Voie de Zorb', source: 'index', ref: 'srd:2024:path-of-zorb' });
    // Another class: the stored text.
    expect(resolveSubclass(lookup, { ...subclass, classId: 'wizard' }, 'fr')).toMatchObject({ label: 'x', source: 'text', ref: null });
  });

  it('falls back to the stored text when the entry has gone from the index', () => {
    const species = { species: 'Zorblate (Zorblate rouge)', speciesRef: 'srd:2024:zorblat', speciesOptionRef: 'srd:2024:zorblat/zorblat-red' };
    expect(resolveSpecies(withoutIndex, species, 'fr')).toMatchObject({ label: 'Zorblate (Zorblate rouge)', source: 'text', ref: null });
    expect(resolveSpecies(withoutIndex, { ...species, speciesOptionRef: null }, 'fr')).toMatchObject({ source: 'text', ref: null });
    expect(resolveBackground(withoutIndex, { background: 'Errant', backgroundRef: 'srd:2024:wanderer-of-nowhere' }, 'fr')).toMatchObject({
      label: 'Errant',
      source: 'text',
      ref: null,
    });
    expect(resolveSubclass(withoutIndex, { subclass: 'Voie', subclassRef: 'srd:2024:path-of-zorb', classId: 'barbarian' }, 'fr')).toMatchObject({
      label: 'Voie',
      source: 'text',
    });
    // An option that has gone but whose species is still there: the stored text says more than the species.
    const optionGone = { species: 'Elfe de la clairière', speciesRef: 'srd:2024:elf', speciesOptionRef: 'srd:2024:elf/elf-glade' };
    expect(resolveSpecies(withoutIndex, optionGone, 'fr')).toMatchObject({ label: 'Elfe de la clairière', source: 'srd', optionRef: null });
    // Nothing stored either.
    expect(resolveSpecies(withoutIndex, { species: '', speciesRef: 'srd:2024:zorblat', speciesOptionRef: null }, 'fr').source).toBe('none');
  });
});

describe('lists with an index', () => {
  const species = speciesEntries(lookup, 'fr');
  const own = filterOriginEntries(species, { edition: '2024', includeOtherEdition: false, query: '' });

  it('lists SRD species, then those of the index, then the user\'s own', () => {
    expect(own.map((e) => e.tier)).toEqual([...Array(9).fill('srd'), 'index']);
    const zorblat = own.find((e) => e.ref === 'srd:2024:zorblat')!;
    expect(zorblat).toMatchObject({ tier: 'index', name: 'Zorblate', otherName: 'Zorblat', edition: '2024', idea: 'A synthetic folk (fr)' });
    expect(zorblat.summary).toEqual({ kind: 'index', book: 'Manuel des joueurs (2024)', category: null });
    expect(own.find((e) => e.ref === 'srd:2024:dwarf')?.idea).toBe('A synthetic note on an SRD species (fr)');
    expect(own.find((e) => e.ref === 'srd:2024:halfling')?.idea).toBeNull();
  });

  it('puts the options of a species in order: SRD, index, then the user\'s own, each with its tier', () => {
    const elf = own.find((e) => e.ref === 'srd:2024:elf')!;
    expect(elf.options.map((o) => o.tier)).toEqual(['srd', 'srd', 'srd', 'index', 'index', 'custom']);
    expect(elf.options.slice(3).map((o) => [o.ref, o.name])).toEqual([
      ['srd:2024:elf/elf-glade', 'Elfe de la clairière'],
      ['srd:2024:elf/elf-extra', 'Extra'],
      ['custom:2', 'Elfe perso'],
    ]);
    const zorblat = own.find((e) => e.ref === 'srd:2024:zorblat')!;
    expect(zorblat.options.map((o) => [o.ref, o.tier])).toEqual([
      ['srd:2024:zorblat/zorblat-red', 'index'],
      ['custom:1', 'custom'],
    ]);
  });

  it('finds an index option by its name, alone or with its species, from either species', () => {
    const found = (query: string) => filterOriginEntries(species, { edition: '2024', includeOtherEdition: false, query }).map((e) => e.ref);
    expect(found('clairière')).toEqual(['srd:2024:elf']);
    expect(found('elf glade')).toEqual(['srd:2024:elf']);
    expect(found('red zorblat')).toEqual(['srd:2024:zorblat']);
    expect(found('zorblate rouge')).toEqual(['srd:2024:zorblat']);
    // The family of an option found by it is unfolded, with the option listed.
    const rows = speciesRows(filterOriginEntries(species, { edition: '2024', includeOtherEdition: false, query: 'clairière' }), {
      query: 'clairière',
      currentRef: null,
      currentOption: null,
      toggled: {},
    });
    expect(rows.map((r) => r.key)).toEqual(['family:srd:2024:elf', 'option:srd:2024:elf/elf-glade']);
  });

  it('keeps the two editions apart, and the other edition comes after', () => {
    const races = filterOriginEntries(species, { edition: '2014', includeOtherEdition: false, query: '' });
    expect(races.filter((e) => e.tier === 'index').map((e) => e.ref)).toEqual(['srd:2014:zorblat']);
    expect(races.find((e) => e.ref === 'srd:2014:zorblat')?.options.map((o) => o.name)).toEqual(['Zorblate des collines']);
    expect(countOtherEdition(species, { edition: '2014', query: '' })).toBe(own.length);
  });

  it('filters by tier: an SRD species that carries index options stays as their family', () => {
    const only = (tier: 'srd' | 'index' | 'custom') => filterOriginEntries(species, { edition: '2024', includeOtherEdition: false, query: '', tier });
    const index = only('index');
    expect(index.map((e) => e.ref)).toEqual(['srd:2024:elf', 'srd:2024:zorblat']);
    expect(index[0].options.map((o) => o.tier)).toEqual(['index', 'index']);
    expect(index[1].options.map((o) => o.ref)).toEqual(['srd:2024:zorblat/zorblat-red']);
    const mine = only('custom');
    expect(mine.map((e) => e.ref)).toEqual(['srd:2024:elf', 'srd:2024:zorblat']);
    expect(mine.flatMap((e) => e.options.map((o) => o.ref))).toEqual(['custom:2', 'custom:1']);
    const official = only('srd');
    expect(official).toHaveLength(9);
    expect(official.find((e) => e.ref === 'srd:2024:elf')?.options.every((o) => o.tier === 'srd')).toBe(true);
    // The search only sees what the filter kept.
    expect(filterOriginEntries(species, { edition: '2024', includeOtherEdition: false, query: 'clairière', tier: 'srd' })).toEqual([]);
    expect(filterOriginEntries(species, { edition: '2024', includeOtherEdition: false, query: 'clairière', tier: 'index' })).toHaveLength(1);
    // "All" is no filter.
    expect(filterOriginEntries(species, { edition: '2024', includeOtherEdition: false, query: '', tier: 'all' })).toEqual(own);
  });

  it('lists backgrounds and subclasses of the index after the SRD ones, the subclasses of their class only', () => {
    const backgrounds = backgroundEntries(lookup, 'en');
    expect(backgrounds.filter((e) => e.edition === '2024').map((e) => [e.name, e.tier])).toEqual([
      ['Acolyte', 'srd'],
      ['Criminal', 'srd'],
      ['Sage', 'srd'],
      ['Soldier', 'srd'],
      ['Wanderer of Nowhere', 'index'],
    ]);
    expect(backgrounds.find((e) => e.ref === 'srd:2024:sage')?.idea).toBe('A synthetic note on an SRD background');
    const barbarian = subclassEntries(lookup, 'barbarian', 'en');
    expect(barbarian.map((e) => e.tier)).toEqual(['srd', 'srd', 'index', 'index', 'custom']);
    expect(barbarian.filter((e) => e.tier === 'index').map((e) => e.ref).sort()).toEqual(['srd:2014:zorb-path', 'srd:2024:path-of-zorb']);
    expect(subclassEntries(lookup, 'wizard', 'en').some((e) => e.tier === 'index')).toBe(false);
  });

  it('gives an index subclass the category the SRD gives to that class in that edition', () => {
    const entry = subclassEntries(lookup, 'barbarian', 'en').find((e) => e.ref === 'srd:2014:zorb-path')!;
    expect(entry.summary).toEqual({ kind: 'index', book: "Player's Handbook (2014)", category: subclassCategory(catalog, 'barbarian', '2014', 'en') });
    expect(entry.summary).toMatchObject({ category: 'Primal Path' });
    expect(subclassCategory(catalog, 'barbarian', '2024', 'fr')).toBe(srd.subclasses.find((s) => s.classId === 'barbarian' && s.edition === '2024')?.category.fr);
    expect(subclassCategory(catalog, 'zorbmancer', '2024', 'en')).toBeNull();
  });

  it('offers the tier filter only on long lists that have two tiers or more', () => {
    const entries = (n: number, tier: OriginEntry['tier']) =>
      Array.from({ length: n }, (_, i): OriginEntry => ({
        ref: `srd:2024:synthetic-${tier}-${i}`,
        tier,
        edition: '2024',
        name: `Entry ${i}`,
        otherName: null,
        summary: { kind: 'custom', excerpt: '' },
        idea: null,
        searchNames: [`entry ${i}`],
        selfNames: [`entry ${i}`],
        options: [],
      }));
    expect(tierFilterChoices([...entries(12, 'srd')])).toEqual([]);
    expect(tierFilterChoices([...entries(10, 'srd'), ...entries(2, 'index')])).toEqual([]);
    expect(tierFilterChoices([...entries(10, 'srd'), ...entries(3, 'index')])).toEqual(['all', 'srd', 'index']);
    expect(tierFilterChoices([...entries(13, 'srd')])).toEqual([]);
    expect(tierFilterChoices([...entries(10, 'srd'), ...entries(2, 'index'), ...entries(1, 'custom')])).toEqual(['all', 'srd', 'index', 'custom']);
    // The options count as rows.
    const family = { ...entries(1, 'srd')[0], options: entries(12, 'index').map((e) => ({ ref: e.ref, tier: e.tier, edition: e.edition, name: e.name, otherName: null, searchNames: e.searchNames })) };
    expect(tierFilterChoices([family])).toEqual(['all', 'srd', 'index']);
    expect(tierFilterChoices(species.filter((e) => e.edition === '2024'))).toEqual(['all', 'srd', 'index', 'custom']);
  });

  it('lists ~250 entries without any cost worth a virtual list: the data layer builds and filters them in a few milliseconds', () => {
    const entries = Array.from({ length: 250 }, (_, i) => ({
      kind: i % 3 === 0 ? ('background' as const) : ('species' as const),
      edition: i % 2 === 0 ? ('2024' as const) : ('2014' as const),
      id: `synthetic-${i}`,
      name: { en: `Synthetic entry ${i}`, fr: `Entrée synthétique ${i}` },
      book: 'phb-2024',
    }));
    const big = makeLookup(buildOriginCatalog(srd, { version: 1, entries, digests: [] }), []);
    const start = Date.now();
    const built = speciesEntries(big, 'en');
    const rows = filterOriginEntries(built, { edition: '2024', includeOtherEdition: true, query: 'entry 1', tier: 'index' });
    speciesRows(rows, { query: 'entry 1', currentRef: null, currentOption: null, toggled: {} });
    backgroundEntries(big, 'en');
    expect(Date.now() - start).toBeLessThan(500);
    expect(built.filter((e) => e.tier === 'index')).toHaveLength(250 - Math.ceil(250 / 3));
  });

  it('says an entry of the index exists by name (no option of that name to create)', () => {
    expect(hasEntryNamed(species, 'Zorblate rouge')).toBe(true);
    expect(hasEntryNamed(species, 'Red Zorblat')).toBe(true);
    expect(hasEntryNamed(species, 'Zorblat (Red Zorblat)')).toBe(true);
    expect(hasEntryNamed(species, 'Nothing like it')).toBe(false);
  });
});

describe('recognising a text as an entry of the index', () => {
  it('finds a species, and its options with their species or by a name that says it', () => {
    expect(recognizeSpecies(catalog, 'Zorblate', '2024')).toEqual({ speciesRef: 'srd:2024:zorblat', optionRef: null });
    expect(recognizeSpecies(catalog, 'zorblat', '2014')).toEqual({ speciesRef: 'srd:2014:zorblat', optionRef: null });
    expect(recognizeSpecies(catalog, 'Zorblat (Red Zorblat)', '2024')).toEqual({ speciesRef: 'srd:2024:zorblat', optionRef: 'srd:2024:zorblat/zorblat-red' });
    expect(recognizeSpecies(catalog, 'red zorblat', '2024')).toEqual({ speciesRef: 'srd:2024:zorblat', optionRef: 'srd:2024:zorblat/zorblat-red' });
    // The option of an SRD species.
    expect(recognizeSpecies(catalog, 'Elfe (Elfe de la clairière)', '2024')).toEqual({ speciesRef: 'srd:2024:elf', optionRef: 'srd:2024:elf/elf-glade' });
    expect(recognizeSpecies(catalog, 'Elfe de la clairière', '2024')).toEqual({ speciesRef: 'srd:2024:elf', optionRef: 'srd:2024:elf/elf-glade' });
  });

  it('does not take the bare name of an index option that does not say its species, nor another edition', () => {
    expect(recognizeSpecies(catalog, 'Extra', '2024')).toBeNull();
    expect(recognizeSpecies(catalog, 'Elf (Extra)', '2024')).toEqual({ speciesRef: 'srd:2024:elf', optionRef: 'srd:2024:elf/elf-extra' });
    expect(recognizeSpecies(catalog, 'Red Zorblat', '2014')).toBeNull();
    expect(recognizeSpecies(catalog, 'Hill Zorblat', '2024')).toBeNull();
    expect(recognizeSpecies(catalog, 'Hill Zorblat', '2014')).toEqual({ speciesRef: 'srd:2014:zorblat', optionRef: 'srd:2014:zorblat/hill-zorblat' });
  });

  it('keeps recognising the SRD, and leaves a name two entries share free', () => {
    expect(recognizeSpecies(catalog, 'Drow', '2024')).toEqual({ speciesRef: 'srd:2024:elf', optionRef: 'srd:2024:elf/drow' });
    const twins = buildOriginCatalog(srd, {
      version: 1,
      entries: [
        { kind: 'species', edition: '2024', id: 'twin-a', name: { en: 'Twin A', fr: 'Jumeau A' }, book: 'phb-2024' },
        { kind: 'species', edition: '2024', id: 'twin-b', name: { en: 'Twin B', fr: 'Jumeau B' }, book: 'phb-2024' },
        { kind: 'species_option', edition: '2024', id: 'shared-a', parentId: 'twin-a', name: { en: 'Twin Shared', fr: 'Jumeau partagé' }, book: 'phb-2024' },
        { kind: 'species_option', edition: '2024', id: 'shared-b', parentId: 'twin-b', name: { en: 'Twin Shared', fr: 'Jumeau partagé' }, book: 'phb-2024' },
      ],
      digests: [],
    });
    expect(recognizeSpecies(twins, 'Twin Shared', '2024')).toBeNull();
    expect(recognizeSpecies(twins, 'Twin A (Twin Shared)', '2024')?.speciesRef).toBe('srd:2024:twin-a');
  });

  it('finds a background and a subclass of the class and edition', () => {
    expect(recognizeBackground(catalog, 'errant de nulle part', '2024')).toBe('srd:2024:wanderer-of-nowhere');
    expect(recognizeBackground(catalog, 'Wanderer of Nowhere', '2014')).toBe('srd:2014:wanderer-of-nowhere');
    expect(recognizeBackground(catalog, 'Sage', '2024')).toBe('srd:2024:sage');
    expect(recognizeSubclass(catalog, 'Voie de Zorb', '2024', 'barbarian')).toBe('srd:2024:path-of-zorb');
    expect(recognizeSubclass(catalog, 'Voie de Zorb', '2024', 'wizard')).toBeNull();
    expect(recognizeSubclass(catalog, 'Voie de Zorb', '2014', 'barbarian')).toBeNull();
  });

  it('offers it as a suggestion, never applied by itself', () => {
    expect(suggestOrigin(catalog, 'species', 'Zorblate', '2024')).toEqual({ ref: 'srd:2024:zorblat', optionRef: null });
    expect(suggestOrigin(catalog, 'background', 'Wanderer of Nowhere', '2024')).toEqual({ ref: 'srd:2024:wanderer-of-nowhere', optionRef: null });
    expect(suggestOrigin(catalog, 'subclass', 'Zorb Path', '2014', 'barbarian')).toEqual({ ref: 'srd:2014:zorb-path', optionRef: null });
  });

  it('gives the names of a choice in both languages, for the original text a form offers back', () => {
    const keys = (ref: string, option: string | null) => [...speciesChoiceKeys(lookup, ref, option)].sort();
    expect(keys('srd:2024:zorblat', null)).toEqual(['zorblat', 'zorblate']);
    expect(keys('srd:2024:zorblat', 'srd:2024:zorblat/zorblat-red')).toEqual(['red zorblat', 'rouge zorblate']);
    expect(keys('srd:2024:zorblat', 'srd:2024:zorblat/zorblat-red')).not.toContain('zorblat');
    expect(keys('srd:2024:zorblat', 'srd:2014:zorblat/hill-zorblat')).toEqual([]);
    expect(keys('srd:2024:elf', 'srd:2024:elf/elf-glade')).toContain(nameKey('Elfe de la clairière'));
    expect([...backgroundChoiceKeys(lookup, 'srd:2024:wanderer-of-nowhere')].sort()).toEqual([nameKey('Errant de nulle part'), nameKey('Wanderer of Nowhere')].sort());
    expect([...subclassChoiceKeys(lookup, 'srd:2024:path-of-zorb', 'barbarian')]).toHaveLength(2);
    expect([...subclassChoiceKeys(lookup, 'srd:2024:path-of-zorb', 'wizard')]).toEqual([]);
  });
});

describe('subclass aliases follow the catalog, not the prefix', () => {
  it('only pair SRD subclasses', () => {
    expect(subclassAliasRef(catalog, 'srd:2014:school-of-evocation')).toBe('srd:2024:evoker');
    expect(subclassAliasRef(catalog, 'srd:2024:path-of-zorb')).toBeNull();
    expect(subclassAliasRef(catalog, 'srd:2024:zorb-college')).toBeNull();
  });

  it('give none to an index subclass that happens to carry the id of an SRD alias, once the SRD no longer has it', () => {
    const swapped = buildOriginCatalog(
      { ...srd, subclasses: srd.subclasses.filter((s) => s.id !== 'evoker' && s.id !== 'school-of-evocation') },
      {
        version: 1,
        entries: [
          { kind: 'subclass', edition: '2024', id: 'evoker', classId: 'wizard', name: { en: 'Synthetic Evoker', fr: 'Évocateur synthétique' }, book: 'phb-2024' },
          { kind: 'subclass', edition: '2014', id: 'school-of-evocation', classId: 'wizard', name: { en: 'Synthetic School', fr: 'École synthétique' }, book: 'phb-2014' },
        ],
        digests: [],
      },
    );
    expect(swapped.indexSubclasses.size).toBe(2);
    expect(subclassAliasRef(swapped, 'srd:2014:school-of-evocation')).toBeNull();
    expect(subclassAliasRef(swapped, 'srd:2024:evoker')).toBeNull();
    const keys = subclassChoiceKeys(makeLookup(swapped, []), 'srd:2014:school-of-evocation', 'wizard');
    expect([...keys].sort()).toEqual([nameKey('École synthétique'), nameKey('Synthetic School')].sort());
  });
});

describe('the user\'s options under an index entry', () => {
  it('are listed under their index species and grouped in "my options", the species named from the index', () => {
    const groups = customOriginGroups(lookup, 'fr', '');
    const group = groups.species.find((g) => g.ref === 'srd:2024:zorblat');
    expect(group).toMatchObject({ label: 'Zorblate', edition: '2024', origin: null });
    expect(group?.options.map((o) => o.ref)).toEqual(['custom:1']);
    expect(customOriginGroups(lookup, 'fr', 'zorblat').species.map((g) => g.ref)).toEqual(['srd:2024:zorblat']);
    expect(customOriginGroups(lookup, 'fr', 'zorblate perso').species[0].options).toHaveLength(1);
  });

  it('stay when the entry disappears: the group has no label, the option still resolves with the stored text', () => {
    const group = customOriginGroups(withoutIndex, 'fr', '').species[0];
    expect(group).toMatchObject({ ref: 'srd:2024:zorblat', label: '', edition: null });
    expect(group.options.map((o) => o.ref)).toEqual(['custom:1']);
    const fields = { species: 'Zorblate (Zorblate perso)', speciesRef: 'srd:2024:zorblat', speciesOptionRef: 'custom:1' };
    expect(resolveSpecies(withoutIndex, fields, 'fr')).toMatchObject({ source: 'text', label: 'Zorblate (Zorblate perso)', ref: null });
  });
});

describe('digest card', () => {
  const point = { en: 'Synthetic', fr: 'Synthétique' };
  const shown = (kind: Parameters<typeof digestPoints>[0]['kind']) => {
    const { pros, cons } = digestPoints({ kind, edition: '2024', id: 'zorb', idea: point, pros: [point], cons: [point] });
    return [pros.length, cons.length];
  };

  it('shows both lists for a class or subclass, strengths only for a species, neither for a background', () => {
    expect(shown('class')).toEqual([1, 1]);
    expect(shown('subclass')).toEqual([1, 1]);
    expect(shown('species')).toEqual([1, 0]);
    expect(shown('species_option')).toEqual([1, 0]);
    expect(shown('background')).toEqual([0, 0]);
  });
});

describe('what an index entry never says', () => {
  it('has no licence or attribution wording in the texts of the index (only "not in the SRD")', () => {
    for (const catalogText of [en.origins.official, fr.origins.official]) {
      const { filter, ...texts } = catalogText;
      for (const text of [...Object.values(texts), ...Object.values(filter)]) {
        expect(text).not.toMatch(/CC\s?BY|Creative Commons|licen[cs]e|attribution|5\.2|5\.1|Wizards/i);
      }
    }
  });

  it('shows the SRD footer on SRD pages only: the index detail does not import it', () => {
    const read = (file: string) => readFileSync(join(__dirname, '..', '..', '..', file), 'utf8');
    expect(read('components/origins/IndexEntryDetail.tsx')).not.toMatch(/SrdFooter|sourceSrd/);
    const species = read('app/origins/species.tsx');
    const index = species.slice(species.indexOf('function IndexSpecies'), species.indexOf('function CustomSpecies'));
    expect(index.length).toBeGreaterThan(500);
    expect(index).not.toMatch(/SrdFooter|sourceSrd/);
    // The SRD pages keep it.
    for (const file of ['species', 'background', 'subclass']) expect(read(`app/origins/${file}.tsx`)).toMatch(/<SrdFooter/);
  });
});
