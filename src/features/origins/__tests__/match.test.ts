import { loadSrdOrigins } from '../../../data/origins';
import type { CustomOrigin } from '../../../db/customOrigins';
import {
  SUBCLASS_ALIASES,
  backgroundChoiceKeys,
  filterOriginEntries,
  buildOriginCatalog,
  makeLookup,
  nameKey,
  recognizeBackground,
  recognizeSpecies,
  recognizeSubclass,
  speciesChoiceKeys,
  subclassAliasRef,
  subclassChoiceKeys,
  subclassEntries,
  suggestOrigin,
  textIsOneOf,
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

// The user's own "Évocateur" subclass, which must stay a separate, untouched option.
const ownEvoker = custom({ id: 1, kind: 'subclass', classId: 'wizard', name: { fr: 'Évocateur', en: 'Evoker' } });
const ownLineage = custom({ id: 2, kind: 'species_option', parentRef: 'srd:2014:dwarf', name: { fr: 'Nain test', en: 'Test dwarf' } });
const lookup = makeLookup(catalog, [ownEvoker, ownLineage]);
const empty = makeLookup(catalog, []);

describe('subclass aliases', () => {
  it('only pair the same subclass of the same class, both present in the catalog', () => {
    for (const alias of SUBCLASS_ALIASES) {
      const old = catalog.subclasses.get(`srd:2014:${alias.ids['2014']}`);
      const recent = catalog.subclasses.get(`srd:2024:${alias.ids['2024']}`);
      expect(old?.classId).toBe(alias.classId);
      expect(recent?.classId).toBe(alias.classId);
    }
  });

  it('lists every subclass whose id differs between the editions, and none that kept its id', () => {
    const renamed = catalog.file.subclasses
      .filter((s) => s.edition === '2014' && !catalog.subclasses.has(`srd:2024:${s.id}`))
      .map((s) => s.id)
      .sort();
    expect(SUBCLASS_ALIASES.map((a) => a.ids['2014']).sort()).toEqual(renamed);
    for (const alias of SUBCLASS_ALIASES) expect(alias.ids['2014']).not.toBe(alias.ids['2024']);
  });

  it('goes both ways and ignores the rest', () => {
    expect(subclassAliasRef(catalog, 'srd:2014:school-of-evocation')).toBe('srd:2024:evoker');
    expect(subclassAliasRef(catalog, 'srd:2024:evoker')).toBe('srd:2014:school-of-evocation');
    expect(subclassAliasRef(catalog, 'srd:2024:champion')).toBeNull();
    expect(subclassAliasRef(catalog, 'custom:3')).toBeNull();
    expect(subclassAliasRef(catalog, null)).toBeNull();
  });
});

describe('subclass search through aliases', () => {
  const entries = subclassEntries(empty, 'wizard', 'fr');
  const find = (query: string, edition: '2014' | '2024') =>
    filterOriginEntries(entries, { edition, includeOtherEdition: false, query }).map((e) => e.ref);

  it('finds the 2014 subclass by the name of the 2024 one, and the reverse', () => {
    expect(find('évocateur', '2014')).toEqual(['srd:2014:school-of-evocation']);
    expect(find('school of evocation', '2024')).toEqual(['srd:2024:evoker']);
    expect(find('évocation', '2024')).toEqual(['srd:2024:evoker']);
  });
});

describe('what a text says about a choice', () => {
  it('a subclass chosen in the catalog is the original "Évocateur", through the alias', () => {
    const keys = subclassChoiceKeys(empty, 'srd:2014:school-of-evocation', 'wizard');
    expect(textIsOneOf(keys, 'Évocateur')).toBe(true);
    expect(textIsOneOf(keys, 'evoker')).toBe(true);
    expect(textIsOneOf(keys, 'École de l’Évocation')).toBe(true);
    expect(textIsOneOf(keys, 'Champion')).toBe(false);
  });

  it('a subclass of another class is never the choice', () => {
    expect(subclassChoiceKeys(empty, 'srd:2014:school-of-evocation', 'cleric').size).toBe(0);
  });

  it("the user's own option is the original with the same name, in either language", () => {
    expect(textIsOneOf(subclassChoiceKeys(lookup, 'custom:1', 'wizard'), 'évocateur')).toBe(true);
    expect(textIsOneOf(subclassChoiceKeys(lookup, 'custom:1', 'wizard'), 'Evoker')).toBe(true);
    expect(textIsOneOf(subclassChoiceKeys(lookup, 'custom:1', 'wizard'), 'Champion')).toBe(false);
  });

  it('a background by its name in either language', () => {
    expect(textIsOneOf(backgroundChoiceKeys(empty, 'srd:2024:criminal'), 'criminel')).toBe(true);
    expect(textIsOneOf(backgroundChoiceKeys(empty, 'srd:2024:criminal'), 'Sage')).toBe(false);
  });

  it('a species and its option are different from the species alone', () => {
    const dwarf = speciesChoiceKeys(empty, 'srd:2014:dwarf', null);
    const hill = speciesChoiceKeys(empty, 'srd:2014:dwarf', 'srd:2014:dwarf/hill-dwarf');
    expect(textIsOneOf(dwarf, 'Nain')).toBe(true);
    expect(textIsOneOf(dwarf, 'Nain des collines')).toBe(false);
    expect(textIsOneOf(hill, 'Nain des collines')).toBe(true);
    expect(textIsOneOf(hill, 'Hill Dwarf')).toBe(true);
    expect(textIsOneOf(hill, 'Nain')).toBe(false);
  });

  it('writes an option with its species in any order, accents and case ignored', () => {
    const drow = speciesChoiceKeys(empty, 'srd:2024:elf', 'srd:2024:elf/drow');
    expect(textIsOneOf(drow, 'Elfe (Drow)')).toBe(true);
    expect(textIsOneOf(drow, 'drow elfe')).toBe(true);
    expect(textIsOneOf(drow, 'ELF (drow)')).toBe(true);
    expect(textIsOneOf(drow, 'Elfe')).toBe(false);
  });

  it("a custom option of a species is told apart from the species and from the others", () => {
    const own = speciesChoiceKeys(lookup, 'srd:2014:dwarf', 'custom:2');
    expect(textIsOneOf(own, 'Nain test')).toBe(true);
    expect(textIsOneOf(own, 'Nain')).toBe(false);
    // An option of another species does not belong to this one.
    expect(speciesChoiceKeys(lookup, 'srd:2014:elf', 'custom:2').size).toBe(0);
  });

  it('nameKey ignores order, punctuation and accents', () => {
    expect(nameKey('Haut-elfe')).toBe(nameKey('elfe HAUT'));
    expect(nameKey('')).toBe('');
  });
});

describe('recognising a free text as an SRD entry of the edition', () => {
  it('finds a subclass by its name, or by the alias, of the right class and edition', () => {
    expect(recognizeSubclass(catalog, 'Évocateur', '2014', 'wizard')).toBe('srd:2014:school-of-evocation');
    expect(recognizeSubclass(catalog, 'Évocateur', '2024', 'wizard')).toBe('srd:2024:evoker');
    expect(recognizeSubclass(catalog, 'École de l’Évocation', '2024', 'wizard')).toBe('srd:2024:evoker');
    expect(recognizeSubclass(catalog, 'champion', '2014', 'fighter')).toBe('srd:2014:champion');
  });

  it('refuses a subclass of another class or an unknown name', () => {
    expect(recognizeSubclass(catalog, 'Évocateur', '2014', 'fighter')).toBeNull();
    expect(recognizeSubclass(catalog, 'Maître des tempêtes', '2014', 'wizard')).toBeNull();
    expect(recognizeSubclass(catalog, '', '2014', 'wizard')).toBeNull();
  });

  it('finds a species and its option, never more than the text says', () => {
    expect(recognizeSpecies(catalog, 'Nain', '2014')).toEqual({ speciesRef: 'srd:2014:dwarf', optionRef: null });
    expect(recognizeSpecies(catalog, 'Nain des collines', '2014')).toEqual({
      speciesRef: 'srd:2014:dwarf',
      optionRef: 'srd:2014:dwarf/hill-dwarf',
    });
    expect(recognizeSpecies(catalog, 'Elfe (Drow)', '2024')).toEqual({ speciesRef: 'srd:2024:elf', optionRef: 'srd:2024:elf/drow' });
    expect(recognizeSpecies(catalog, 'Nain des collines', '2024')).toBeNull();
  });

  it('leaves a free text that names nothing or something else', () => {
    expect(recognizeSpecies(catalog, 'Nain zz-synthétique', '2014')).toBeNull();
    expect(recognizeSpecies(catalog, 'Elfe zz-synthétique', '2014')).toBeNull();
    for (const edition of ['2014', '2024'] as const) {
      expect(recognizeSpecies(catalog, 'Noir', edition)).toBeNull();
      expect(recognizeSpecies(catalog, 'Black', edition)).toBeNull();
    }
    expect(recognizeSpecies(catalog, 'Drakéide (Noir)', '2014')).toEqual({
      speciesRef: 'srd:2014:dragonborn',
      optionRef: 'srd:2014:dragonborn/black-dragon',
    });
    expect(recognizeSpecies(catalog, 'Drow', '2024')).toEqual({ speciesRef: 'srd:2024:elf', optionRef: 'srd:2024:elf/drow' });
    expect(recognizeSpecies(catalog, '   ', '2014')).toBeNull();
  });

  it('finds a background of the edition only', () => {
    expect(recognizeBackground(catalog, 'Acolyte', '2014')).toBe('srd:2014:acolyte');
    expect(recognizeBackground(catalog, 'criminel', '2024')).toBe('srd:2024:criminal');
    expect(recognizeBackground(catalog, 'criminel', '2014')).toBeNull();
    expect(recognizeBackground(catalog, 'Noble', '2024')).toBeNull();
  });
});

describe('what a picker suggests for the free text of a field', () => {
  it('names the SRD entry of the edition, with its option for a species', () => {
    expect(suggestOrigin(catalog, 'subclass', 'Évocateur', '2014', 'wizard')).toEqual({ ref: 'srd:2014:school-of-evocation', optionRef: null });
    expect(suggestOrigin(catalog, 'species', 'Nain des collines', '2014')).toEqual({
      ref: 'srd:2014:dwarf',
      optionRef: 'srd:2014:dwarf/hill-dwarf',
    });
    expect(suggestOrigin(catalog, 'background', 'Criminel', '2024')).toEqual({ ref: 'srd:2024:criminal', optionRef: null });
  });

  it('suggests nothing for an empty or unknown text, another edition, or a subclass without its class', () => {
    expect(suggestOrigin(catalog, 'species', '  ', '2014')).toBeNull();
    expect(suggestOrigin(catalog, 'species', null, '2014')).toBeNull();
    expect(suggestOrigin(catalog, 'species', 'Nain des collines', '2024')).toBeNull();
    expect(suggestOrigin(catalog, 'subclass', 'Évocateur', '2014', null)).toBeNull();
    expect(suggestOrigin(catalog, 'subclass', 'Évocateur', '2014', 'cleric')).toBeNull();
  });
});
