import { loadSrdOrigins } from '../../../data/origins';
import type { CustomOrigin } from '../../../db/customOrigins';
import {
  backgroundEntries,
  backgroundGrants,
  backgroundIncreaseOptions,
  closePickRequest,
  countOtherEdition,
  customOriginGroups,
  deliverPick,
  excerpt,
  filterOriginEntries,
  findSpeciesOption,
  buildOriginCatalog,
  hasEntryNamed,
  grantedSpellSlug,
  hasPickRequest,
  localized,
  makeLookup,
  mergeAbilityBonuses,
  openPickRequest,
  resolveBackground,
  resolveSpecies,
  resolveSubclass,
  speciesEntries,
  speciesGrants,
  speciesWithOption,
  spellsUnlockedAt,
  subclassEntries,
  subclassFeaturesAt,
  subclassFeaturesByLevel,
  usesFallback,
  type PickResult,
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

// Synthetic user options (never SRD content).
const folk = custom({ id: 1, kind: 'species', name: { fr: 'Peuple test', en: 'Test folk' }, edition: '2024' });
const testLineage = custom({ id: 2, kind: 'species_option', parentRef: 'srd:2014:elf', name: { fr: 'Elfe test', en: '' } });
const customBackground = custom({ id: 3, kind: 'background', name: { fr: '', en: 'Custom background' }, description: { fr: '', en: '\nA first line.' } });
const rangerPath = custom({ id: 4, kind: 'subclass', classId: 'ranger', name: { fr: 'Voie test', en: 'Test path' }, edition: '2014' });
const lookup = makeLookup(catalog, [folk, testLineage, customBackground, rangerPath]);

describe('catalog', () => {
  it('indexes every entry by ref, ids being unique per edition', () => {
    expect(catalog.species.get('srd:2024:dwarf')?.edition).toBe('2024');
    expect(catalog.species.get('srd:2014:dwarf')?.edition).toBe('2014');
    expect(catalog.backgrounds.size).toBe(5);
    expect(catalog.subclasses.size).toBe(24);
    expect(findSpeciesOption(catalog, 'srd:2024:elf/drow')?.option.name.en).toBe('Drow');
    expect(findSpeciesOption(catalog, 'srd:2024:elf/nope')).toBeNull();
    expect(findSpeciesOption(catalog, 'srd:2024:elf')).toBeNull();
  });

  it('reads text in the current language, else in the other one', () => {
    expect(localized({ en: 'Elf', fr: 'Elfe' }, 'fr')).toBe('Elfe');
    expect(localized({ en: 'Elf', fr: ' ' }, 'fr')).toBe('Elf');
    expect(usesFallback({ en: 'Elf', fr: '' }, 'fr')).toBe(true);
    expect(usesFallback({ en: 'Elf', fr: 'Elfe' }, 'fr')).toBe(false);
    expect(localized(null, 'en')).toBe('');
  });
});

describe('labels from refs', () => {
  it('resolves an SRD species and option in the current language', () => {
    const fields = { species: 'Elfe (Drow)', speciesRef: 'srd:2024:elf', speciesOptionRef: 'srd:2024:elf/drow' };
    expect(resolveSpecies(lookup, fields, 'en')).toMatchObject({
      label: 'Elf (Drow)',
      source: 'srd',
      edition: '2024',
      speciesLabel: 'Elf',
      optionLabel: 'Drow',
      optionRef: 'srd:2024:elf/drow',
    });
    expect(resolveSpecies(lookup, fields, 'fr').label).toBe('Elfe (Drow)');
    // A 2014 subrace already names its race.
    expect(
      resolveSpecies(lookup, { species: '', speciesRef: 'srd:2014:dwarf', speciesOptionRef: 'srd:2014:dwarf/hill-dwarf' }, 'fr').label,
    ).toBe('Nain des collines');
  });

  it('resolves custom options, with the other language as fallback', () => {
    expect(resolveSpecies(lookup, { species: 'x', speciesRef: 'custom:1', speciesOptionRef: null }, 'en')).toMatchObject({
      label: 'Test folk',
      source: 'custom',
      edition: '2024',
    });
    // A custom lineage under the SRD 2014 elf, named in French only.
    expect(
      resolveSpecies(lookup, { species: '', speciesRef: 'srd:2014:elf', speciesOptionRef: 'custom:2' }, 'en').label,
    ).toBe('Elf (Elfe test)');
    expect(resolveBackground(lookup, { background: '', backgroundRef: 'custom:3' }, 'fr')).toMatchObject({ label: 'Custom background', source: 'custom' });
    expect(resolveSubclass(lookup, { subclass: null, subclassRef: 'custom:4', classId: 'ranger' }, 'fr')).toMatchObject({ label: 'Voie test', edition: '2014' });
  });

  it('falls back to the free text: imported sheets, unknown or mismatched refs', () => {
    expect(resolveSpecies(lookup, { species: ' Elfe test ', speciesRef: null, speciesOptionRef: null }, 'fr')).toMatchObject({
      label: 'Elfe test',
      source: 'text',
      ref: null,
    });
    expect(resolveSpecies(lookup, { species: 'Vieux', speciesRef: 'srd:2024:unknown', speciesOptionRef: null }, 'fr').label).toBe('Vieux');
    expect(resolveSpecies(lookup, { species: '', speciesRef: null, speciesOptionRef: null }, 'fr').source).toBe('none');
    // An option of another species is ignored, the species stays.
    expect(
      resolveSpecies(lookup, { species: '', speciesRef: 'srd:2024:dwarf', speciesOptionRef: 'srd:2024:elf/drow' }, 'en'),
    ).toMatchObject({ label: 'Dwarf', optionLabel: null, optionRef: null });
    expect(resolveBackground(lookup, { background: 'Historique test', backgroundRef: null }, 'fr')).toMatchObject({ label: 'Historique test', source: 'text' });
    expect(resolveBackground(lookup, { background: 'Sage', backgroundRef: 'srd:2024:sage' }, 'en')).toMatchObject({ source: 'srd' });
    // A custom subclass ref in the background slot does not resolve.
    expect(resolveBackground(lookup, { background: 'B', backgroundRef: 'custom:4' }, 'fr')).toMatchObject({ label: 'B', source: 'text' });
    expect(resolveSubclass(lookup, { subclass: 'Chasseur', subclassRef: null, classId: 'ranger' }, 'fr').source).toBe('text');
    expect(resolveSubclass(lookup, { subclass: null, subclassRef: 'srd:2014:champion', classId: 'fighter' }, 'fr').label).toBe('Champion');
    // A subclass of another class is not shown.
    expect(resolveSubclass(lookup, { subclass: 'Texte', subclassRef: 'srd:2014:champion', classId: 'wizard' }, 'fr')).toMatchObject({
      label: 'Texte',
      source: 'text',
    });
    expect(resolveSubclass(lookup, { subclass: null, subclassRef: 'custom:4', classId: 'wizard' }, 'fr').source).toBe('none');
    // A custom background in the species slot does not resolve.
    expect(resolveSpecies(lookup, { species: 'S', speciesRef: 'custom:3', speciesOptionRef: null }, 'fr').source).toBe('text');
  });

  it('shows the stored text when the option no longer resolves, rather than the species alone', () => {
    const gone = { species: ' Elfe (Ancienne lignée) ', speciesRef: 'srd:2024:elf', speciesOptionRef: 'srd:2024:elf/gone' };
    expect(resolveSpecies(lookup, gone, 'fr')).toMatchObject({
      label: 'Elfe (Ancienne lignée)',
      source: 'srd',
      ref: 'srd:2024:elf',
      speciesLabel: 'Elfe',
      optionLabel: null,
      optionRef: null,
    });
    expect(resolveSpecies(lookup, { ...gone, speciesOptionRef: 'custom:99' }, 'fr').label).toBe('Elfe (Ancienne lignée)');
    expect(resolveSpecies(lookup, { ...gone, species: ' ' }, 'fr').label).toBe('Elfe');
    // No option at all: the species, in the current language.
    expect(resolveSpecies(lookup, { ...gone, speciesOptionRef: null }, 'en').label).toBe('Elf');
  });

  it('joins a species and its option without repeating the species', () => {
    expect(speciesWithOption('Elf', null)).toBe('Elf');
    expect(speciesWithOption('Elf', 'Drow')).toBe('Elf (Drow)');
    expect(speciesWithOption('Elfe', 'Haut-elfe')).toBe('Haut-elfe');
    expect(speciesWithOption('Halfelin', 'Pied-léger')).toBe('Halfelin (Pied-léger)');
    // Whole words only: "Elf" is not in "Elfe test".
    expect(speciesWithOption('Elf', 'Elfe test')).toBe('Elf (Elfe test)');
    expect(speciesWithOption('Nain', 'Nain des collines')).toBe('Nain des collines');
  });
});

describe('picker lists', () => {
  const species = speciesEntries(lookup, 'fr');

  it('lists species of the character edition, custom ones for both editions included', () => {
    const own = filterOriginEntries(species, { edition: '2024', includeOtherEdition: false, query: '' });
    expect(own.filter((e) => e.tier === 'srd')).toHaveLength(9);
    expect(own.every((e) => e.edition === '2024' || e.edition === null)).toBe(true);
    expect(own.map((e) => e.ref)).toContain('custom:1');
    const races = filterOriginEntries(species, { edition: '2014', includeOtherEdition: false, query: '' });
    expect(races.filter((e) => e.tier === 'srd')).toHaveLength(9);
    expect(races.map((e) => e.ref)).not.toContain('custom:1'); // a 2024 custom species
    // The other edition comes after.
    const both = filterOriginEntries(species, { edition: '2014', includeOtherEdition: true, query: '' });
    expect(both).toHaveLength(9 + 9 + 1);
    expect(both.slice(0, races.length)).toEqual(races);
    expect(countOtherEdition(species, { edition: '2014', query: '' })).toBe(10);
  });

  it('sorts by name in the current language and summarises each entry', () => {
    const own = filterOriginEntries(species, { edition: '2024', includeOtherEdition: false, query: '' });
    const srdNames = own.filter((e) => e.tier === 'srd').map((e) => e.name);
    expect(srdNames[0]).toBe('Drakéide');
    expect(srdNames).toContain('Tieffelin');
    const elf = own.find((e) => e.ref === 'srd:2024:elf');
    expect(elf).toMatchObject({ name: 'Elfe', otherName: 'Elf' });
    expect(elf?.summary).toMatchObject({ kind: 'species', sizes: ['medium'], speedFt: 30, optionCount: 3, optionKind: 'lineage' });
    const dwarf2014 = species.find((e) => e.ref === 'srd:2014:dwarf');
    // No "Age", "Alignment"… in the summary of a 2014 race.
    expect(dwarf2014?.summary.kind === 'species' && dwarf2014.summary.traits).toEqual([
      'Vision dans le noir',
      expect.any(String),
      expect.any(String),
    ]);
  });

  it('searches without accents, case or language', () => {
    const find = (query: string) => filterOriginEntries(species, { edition: '2024', includeOtherEdition: true, query }).map((e) => e.ref);
    expect(find('drakeide')).toEqual(['srd:2024:dragonborn', 'srd:2014:dragonborn']);
    expect(find('DRAGONBORN')).toEqual(['srd:2024:dragonborn', 'srd:2014:dragonborn']);
    expect(find('tieff')).toEqual(['srd:2024:tiefling', 'srd:2014:tiefling']);
    expect(find('test folk')).toEqual(['custom:1']);
    expect(find('demi elfe')).toEqual(['srd:2014:half-elf']);
    expect(find('zzz')).toEqual([]);
  });

  it('finds a species by its options, SRD or custom, alone or with the species', () => {
    const find = (query: string) => filterOriginEntries(species, { edition: '2024', includeOtherEdition: true, query }).map((e) => e.ref);
    expect(find('Haut-elfe')).toEqual(['srd:2024:elf', 'srd:2014:elf']);
    expect(find('high elf')).toEqual(['srd:2024:elf', 'srd:2014:elf']);
    expect(find('Nain des collines')).toEqual(['srd:2014:dwarf']);
    for (const query of ['Drow', 'elfe drow', 'Drow Elf', 'Elfe (Drow)']) expect([query, find(query)]).toEqual([query, ['srd:2024:elf']]);
    for (const query of ['Elfe test', 'elf test']) expect([query, find(query)]).toEqual([query, ['srd:2014:elf']]);
    expect(find('collines drow')).toEqual([]);
  });

  it('does not offer to create what a list already has', () => {
    for (const text of ['Haut-elfe', 'High Elf', 'Nain des collines', 'Drow', 'Elfe (Drow)', 'elfe drow', 'Drow, Elf', 'Elfe test', 'Elfe', 'PEUPLE TEST']) {
      expect([text, hasEntryNamed(species, text)]).toEqual([text, true]);
    }
    for (const text of ['Elfe des tests', 'Peuple', 'El', '', '()']) expect([text, hasEntryNamed(species, text)]).toEqual([text, false]);
  });

  it('lists backgrounds with their abilities, feat and skills, and subclasses of one class', () => {
    const bg = backgroundEntries(lookup, 'fr');
    const sage = bg.find((e) => e.ref === 'srd:2024:sage');
    expect(sage?.summary).toEqual({
      kind: 'background',
      abilities: ['constitution', 'intelligence', 'wisdom'],
      feat: 'Initié à la magie',
      skills: ['arcana', 'history'],
    });
    expect(bg.find((e) => e.ref === 'custom:3')?.summary).toEqual({ kind: 'custom', excerpt: 'A first line.' });

    const rangers = subclassEntries(lookup, 'ranger', 'en');
    // Same name in both editions: the catalog order (2024 first).
    expect(rangers.map((e) => e.ref)).toEqual(['srd:2024:hunter', 'srd:2014:hunter', 'custom:4']);
    expect(rangers[0].summary).toEqual({ kind: 'subclass', category: 'Ranger Subclass', firstLevel: 3 });
    expect(rangers[1].summary).toEqual({ kind: 'subclass', category: 'Ranger Archetype', firstLevel: 3 });
    expect(subclassEntries(lookup, 'wizard', 'en').map((e) => e.ref)).toEqual(['srd:2024:evoker', 'srd:2014:school-of-evocation']);
    const rangers2014 = filterOriginEntries(rangers, { edition: '2014', includeOtherEdition: false, query: '' });
    expect(rangers2014.map((e) => e.ref)).toEqual(['srd:2014:hunter', 'custom:4']);
  });

  it('shortens a description to its first line', () => {
    expect(excerpt('\n• First point\nSecond')).toBe('First point');
    expect(excerpt('a'.repeat(100), 10)).toBe(`${'a'.repeat(9)}…`);
    expect(excerpt('')).toBe('');
    // Text typed by the user: only the list mark is markup.
    expect(excerpt('| Not a table')).toBe('| Not a table');
    expect(excerpt('> Not a block')).toBe('> Not a block');
  });
});

describe('my options', () => {
  const own = custom({ id: 5, kind: 'species_option', parentRef: 'custom:1', name: { fr: 'Âme test', en: 'Soul' } });
  const wizardPath = custom({ id: 6, kind: 'subclass', classId: 'wizard', name: { fr: 'École perso', en: '' } });
  const orphan = custom({ id: 7, kind: 'species_option', parentRef: 'srd:2024:gone', name: { fr: 'Orpheline', en: '' } });
  const full = makeLookup(catalog, [folk, testLineage, customBackground, rangerPath, own, wizardPath, orphan]);
  const refs = (list: readonly CustomOrigin[]) => list.map((o) => o.ref);

  it('groups options under their species (SRD ones too) and subclasses by class', () => {
    const groups = customOriginGroups(full, 'fr', '');
    expect(groups.count).toBe(7);
    expect(groups.species.map((g) => [g.ref, g.label, g.edition, g.origin?.ref ?? null, refs(g.options)])).toEqual([
      ['srd:2024:gone', '', null, null, ['custom:7']],
      ['srd:2014:elf', 'Elfe', '2014', null, ['custom:2']],
      ['custom:1', 'Peuple test', '2024', 'custom:1', ['custom:5']],
    ]);
    expect(refs(groups.backgrounds)).toEqual(['custom:3']);
    expect(groups.subclasses.map((g) => [g.classId, refs(g.items)])).toEqual([
      ['ranger', ['custom:4']],
      ['wizard', ['custom:6']],
    ]);
  });

  it('searches without accents in both languages, a species keeping its options', () => {
    const bySpecies = customOriginGroups(full, 'fr', 'peuple');
    expect(bySpecies.species.map((g) => [g.ref, refs(g.options)])).toEqual([['custom:1', ['custom:5']]]);
    expect(bySpecies.count).toBe(2);
    // An option alone keeps its species as a header.
    const byOption = customOriginGroups(full, 'fr', 'ame');
    expect(byOption.species.map((g) => [g.ref, refs(g.options)])).toEqual([['custom:1', ['custom:5']]]);
    expect(customOriginGroups(full, 'fr', 'soul').species).toHaveLength(1);
    expect(customOriginGroups(full, 'en', 'ecole').subclasses.map((g) => g.classId)).toEqual(['wizard']);
    expect(customOriginGroups(full, 'fr', 'zzz')).toEqual({ species: [], backgrounds: [], subclasses: [], count: 0 });
    expect(customOriginGroups(makeLookup(catalog, []), 'fr', '').count).toBe(0);
  });
});

describe('structured extraction', () => {
  it('extracts a 2024 species with its lineage spells, slugs of the spell base', () => {
    const elf = catalog.species.get('srd:2024:elf')!;
    const drow = elf.options.find((o) => o.id === 'drow')!;
    const grants = speciesGrants(elf, drow);
    expect(grants).toMatchObject({ edition: '2024', option: { id: 'drow', kind: 'lineage' }, speedFt: 30, abilityBonuses: null });
    expect(grants.spells.map((s) => [s.level, s.spellSlug])).toEqual([
      [1, 'dancing-lights'],
      [3, 'faerie-fire'],
      [5, 'darkness'],
    ]);
    expect(spellsUnlockedAt(grants.spells, 4).map((s) => s.slug)).toEqual(['dancing-lights', 'faerie-fire']);
    expect(grants.traitIds).toContain('elven-lineage');
  });

  it('extracts a 2014 race: increases of race and subrace together, srd51- spell slugs', () => {
    const dwarf = catalog.species.get('srd:2014:dwarf')!;
    expect(speciesGrants(dwarf, dwarf.options[0]).abilityBonuses).toEqual({ fixed: { constitution: 2, wisdom: 1 }, choices: [] });
    expect(speciesGrants(dwarf).speedFt).toBe(25);
    const tiefling = catalog.species.get('srd:2014:tiefling')!;
    expect(speciesGrants(tiefling).spells.map((s) => s.spellSlug)).toEqual([
      'srd51-thaumaturgy',
      'srd51-hellish-rebuke',
      'srd51-darkness',
    ]);
    const halfElf = catalog.species.get('srd:2014:half-elf')!;
    expect(speciesGrants(halfElf).abilityBonuses).toEqual({
      fixed: { charisma: 2 },
      choices: [{ count: 2, amount: 1, except: ['charisma'] }],
    });
    const red = catalog.species.get('srd:2014:dragonborn')!.options.find((o) => o.id === 'red-dragon')!;
    expect(speciesGrants(catalog.species.get('srd:2014:dragonborn')!, red).damageType).toBe('fire');
  });

  it('merges ability bonuses and maps granted spell slugs', () => {
    expect(mergeAbilityBonuses(null, undefined)).toBeNull();
    expect(mergeAbilityBonuses({ fixed: { strength: 1 }, choices: [] }, { fixed: { strength: 1 }, choices: [] })).toEqual({
      fixed: { strength: 2 },
      choices: [],
    });
    // Never the objects of the catalog: what the caller does with them must not change it.
    const before = JSON.stringify(catalog.file);
    const halfElf = speciesGrants(catalog.species.get('srd:2014:half-elf')!);
    halfElf.abilityBonuses!.choices[0].except.push('wisdom');
    halfElf.abilityBonuses!.fixed.charisma = 9;
    halfElf.sizes.push('small');
    expect(JSON.stringify(catalog.file)).toBe(before);
    expect(grantedSpellSlug('2014', 'srd51-light')).toBe('srd51-light');
    expect(grantedSpellSlug('2024', 'light')).toBe('light');
  });

  it('extracts a 2024 background and its increase options', () => {
    const sage = backgroundGrants(catalog.backgrounds.get('srd:2024:sage')!);
    expect(sage).toMatchObject({
      abilityOptions: ['constitution', 'intelligence', 'wisdom'],
      feat: { id: 'magic-initiate', variant: 'wizard' },
      skills: ['arcana', 'history'],
      goldPackage: 8,
      goldAlternative: 50,
    });
    const options = backgroundIncreaseOptions(sage.abilityOptions);
    expect(options).toHaveLength(7);
    expect(options).toContainEqual({ constitution: 2, wisdom: 1 });
    expect(options[6]).toEqual({ constitution: 1, intelligence: 1, wisdom: 1 });
    expect(backgroundIncreaseOptions([])).toEqual([]);
    expect(backgroundGrants(catalog.backgrounds.get('srd:2014:acolyte')!)).toMatchObject({ languageChoices: 2, feat: null });
  });

  it('groups subclass features by level and splits gained ones', () => {
    const lifeDomain2014 = catalog.subclasses.get('srd:2014:life-domain')!;
    const groups = subclassFeaturesByLevel(lifeDomain2014);
    expect(groups.map((g) => g.level)).toEqual([1, 2, 6, 8, 17]);
    expect(groups[0].features).toHaveLength(3);
    const at2 = subclassFeaturesAt(lifeDomain2014, 2);
    expect(at2.gained).toHaveLength(4);
    expect(at2.upcoming).toHaveLength(3);
  });
});

describe('pick channel', () => {
  it('delivers a choice once to the screen that asked for it', () => {
    const received: PickResult[] = [];
    const id = openPickRequest((r) => received.push(r));
    const other = openPickRequest(() => {
      throw new Error('wrong request');
    });
    expect(hasPickRequest(id)).toBe(true);
    expect(deliverPick(id, { kind: 'background', ref: 'srd:2024:sage', label: 'Sage' })).toBe(true);
    expect(deliverPick(id, { kind: 'background', ref: 'srd:2024:sage', label: 'Sage' })).toBe(false);
    expect(received).toEqual([{ kind: 'background', ref: 'srd:2024:sage', label: 'Sage' }]);
    closePickRequest(other);
    expect(deliverPick(other, { kind: 'subclass', ref: 'srd:2024:champion', label: 'Champion' })).toBe(false);
    expect(deliverPick(undefined, { kind: 'subclass', ref: 'srd:2024:champion', label: 'Champion' })).toBe(false);
  });
});
