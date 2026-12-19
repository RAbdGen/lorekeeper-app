import type { OfficialIndexFile } from '../../../data/officialIndex';
import { loadSrdOrigins } from '../../../data/origins';
import { buildOriginCatalog, makeLookup } from '..';
import { SRD_NAME_ALIASES, aliasesOf, type AliasKind } from '../aliases';
import { subclassEntries, speciesEntries, backgroundEntries, filterOriginEntries } from '../entries';
import {
  backgroundChoiceKeys,
  nameKey,
  recognizeBackground,
  recognizeSpecies,
  recognizeSubclass,
  speciesChoiceKeys,
  subclassChoiceKeys,
  suggestOrigin,
  textIsOneOf,
} from '../match';

const t = (en: string, fr: string) => ({ en, fr });
const srd = loadSrdOrigins();

// Invented names only. Each case below is one rule of the alias stage.
const INDEX: OfficialIndexFile = {
  version: 1,
  entries: [
    { kind: 'species', edition: '2024', id: 'zorblat', name: t('Zorblat', 'Zorblate'), aliases: { en: ['Zorbling'], fr: ['Zorblatien'] }, book: 'phb-2024' },
    // A bare name that does not say its species is too weak: only its alias makes it recognisable alone.
    { kind: 'species_option', edition: '2024', id: 'crimson', parentId: 'zorblat', name: t('Crimson', 'Cramoisi'), aliases: { en: ['Zorb'] }, book: 'phb-2024' },
    { kind: 'species_option', edition: '2024', id: 'azure', parentId: 'zorblat', name: t('Azure', 'Azuré'), book: 'phb-2024' },
    { kind: 'background', edition: '2024', id: 'wanderer', name: t('Wanderer', 'Errant'), aliases: { fr: ['Vagabondeur'], en: ['Drifter'] }, book: 'phb-2024' },
    { kind: 'background', edition: '2024', id: 'roamer', name: t('Roamer', 'Rôdeur de route'), aliases: { en: ['Drifter'] }, book: 'phb-2024' },
    { kind: 'subclass', edition: '2024', id: 'path-of-zorb', classId: 'barbarian', name: t('Path of Zorb', 'Voie de Zorb'), aliases: { en: ['Zorbist', 'Quux'] }, book: 'phb-2024' },
    { kind: 'subclass', edition: '2024', id: 'path-of-quux', classId: 'barbarian', name: t('Path of Quux', 'Voie de Quux'), aliases: { en: ['Quuxer'] }, book: 'phb-2024' },
    { kind: 'subclass', edition: '2024', id: 'path-of-flux', classId: 'barbarian', name: t('Path of Flux', 'Voie de Flux'), aliases: { en: ['Zorbist'] }, book: 'phb-2024' },
  ],
  digests: [],
};
const catalog = buildOriginCatalog(srd, INDEX);
const lookup = makeLookup(catalog, []);
const sp = (ref: string, optionRef: string | null = null) => ({ speciesRef: ref, optionRef });

describe('aliases of index entries: recognition', () => {
  it('recognises a species by an alias, in any language and case', () => {
    expect(recognizeSpecies(catalog, 'zorbling', '2024')).toEqual(sp('srd:2024:zorblat'));
    expect(recognizeSpecies(catalog, 'ZORBLATIEN', '2024')).toEqual(sp('srd:2024:zorblat'));
    expect(recognizeSpecies(catalog, 'Zorbling', '2014')).toBeNull();
  });

  it('accepts an explicit bare alias of an option, which its bare name could not be', () => {
    const option = 'srd:2024:zorblat/crimson';
    expect(recognizeSpecies(catalog, 'Crimson', '2024')).toBeNull();
    expect(recognizeSpecies(catalog, 'Zorb', '2024')).toEqual(sp('srd:2024:zorblat', option));
    expect(recognizeSpecies(catalog, 'Zorblat (Zorb)', '2024')).toEqual(sp('srd:2024:zorblat', option));
    expect(recognizeSpecies(catalog, 'Zorb Zorblat', '2024')).toEqual(sp('srd:2024:zorblat', option));
    expect(recognizeSpecies(catalog, 'Zorblat (Crimson)', '2024')).toEqual(sp('srd:2024:zorblat', option));
  });

  it('leaves the text free when two entries answer to the same alias', () => {
    expect(recognizeBackground(catalog, 'Drifter', '2024')).toBeNull();
    expect(recognizeBackground(catalog, 'Vagabondeur', '2024')).toBe('srd:2024:wanderer');
    expect(recognizeSubclass(catalog, 'Zorbist', '2024', 'barbarian')).toBeNull();
    expect(suggestOrigin(catalog, 'background', 'Drifter', '2024')).toBeNull();
  });

  it('prefers a name to an alias, and an alias to the other edition\'s name', () => {
    // "Quux" is an alias of Path of Zorb, but "Path of Quux" is not "Quux" by name: the alias is the only step.
    expect(recognizeSubclass(catalog, 'Quux', '2024', 'barbarian')).toBe('srd:2024:path-of-zorb');
    expect(recognizeSubclass(catalog, 'Quuxer', '2024', 'barbarian')).toBe('srd:2024:path-of-quux');
    expect(recognizeSubclass(catalog, 'Path of Quux', '2024', 'barbarian')).toBe('srd:2024:path-of-quux');
    // A name wins over an alias at the same text.
    const clash = buildOriginCatalog(srd, {
      ...INDEX,
      entries: [
        { kind: 'subclass', edition: '2024', id: 'a', classId: 'barbarian', name: t('Alpha', 'Alpha'), aliases: { en: ['Beta'] }, book: 'phb-2024' },
        { kind: 'subclass', edition: '2024', id: 'b', classId: 'barbarian', name: t('Beta', 'Beta'), book: 'phb-2024' },
      ],
    });
    expect(recognizeSubclass(clash, 'Beta', '2024', 'barbarian')).toBe('srd:2024:b');
  });

  it('keeps the other class and the other edition apart', () => {
    expect(recognizeSubclass(catalog, 'Quuxer', '2024', 'wizard')).toBeNull();
    expect(recognizeSubclass(catalog, 'Quuxer', '2014', 'barbarian')).toBeNull();
  });
});

describe('aliases: search and the originals a form offers back', () => {
  const find = (entries: ReturnType<typeof speciesEntries>, query: string) =>
    filterOriginEntries(entries, { edition: '2024', includeOtherEdition: false, query }).map((e) => e.ref);

  it('finds an entry or an option by an alias, and never shows the alias', () => {
    const species = speciesEntries(lookup, 'en');
    expect(find(species, 'zorbling')).toContain('srd:2024:zorblat');
    const option = species.find((e) => e.ref === 'srd:2024:zorblat')!.options.find((o) => o.ref.endsWith('/crimson'))!;
    expect(option.searchNames).toContain('zorb');
    expect(find(species, 'zorb zorblat')).toContain('srd:2024:zorblat');
    expect(find(backgroundEntries(lookup, 'fr'), 'vagabondeur')).toEqual(['srd:2024:wanderer']);
    expect(find(subclassEntries(lookup, 'barbarian', 'en'), 'quuxer')).toEqual(['srd:2024:path-of-quux']);
    // Whatever the screens show comes from `name` and `otherName`.
    const shown = [...species, ...backgroundEntries(lookup, 'en'), ...subclassEntries(lookup, 'barbarian', 'en')].flatMap((e) => [e.name, e.otherName, ...e.options.flatMap((o) => [o.name, o.otherName])]);
    for (const alias of ['Zorbling', 'Zorblatien', 'Zorb', 'Vagabondeur', 'Quuxer', 'Zorbist']) expect(shown).not.toContain(alias);
  });

  it('counts aliases among the original texts of a choice, so a sheet that says them is not offered back', () => {
    const option = 'srd:2024:zorblat/crimson';
    const keys = speciesChoiceKeys(lookup, 'srd:2024:zorblat', option);
    expect(textIsOneOf(keys, 'Zorb')).toBe(true);
    expect(textIsOneOf(keys, 'Zorblat (Zorb)')).toBe(true);
    // The species alone is not the option, aliases of the species included.
    expect(textIsOneOf(keys, 'Zorbling')).toBe(false);
    expect(textIsOneOf(speciesChoiceKeys(lookup, 'srd:2024:zorblat', null), 'Zorbling')).toBe(true);
    expect(textIsOneOf(backgroundChoiceKeys(lookup, 'srd:2024:wanderer'), 'Vagabondeur')).toBe(true);
    expect(textIsOneOf(backgroundChoiceKeys(lookup, 'srd:2024:roamer'), 'Vagabondeur')).toBe(false);
    expect(textIsOneOf(subclassChoiceKeys(lookup, 'srd:2024:path-of-quux', 'barbarian'), 'Quuxer')).toBe(true);
    expect(textIsOneOf(subclassChoiceKeys(lookup, 'srd:2024:path-of-quux', 'wizard'), 'Quuxer')).toBe(false);
  });
});

describe('the aliases of the SRD entries (src/features/origins/aliases.ts)', () => {
  const real = buildOriginCatalog(srd);

  it('names SRD entries that exist, in the right kind', () => {
    for (const key of Object.keys(SRD_NAME_ALIASES)) {
      const [kind, ref] = key.split(' ') as [AliasKind, string];
      const exists =
        kind === 'subclass' ? real.subclasses.has(ref)
        : kind === 'background' ? real.backgrounds.has(ref)
        : kind === 'species' ? real.species.has(ref)
        : [...real.species.values()].some((s) => s.options.some((o) => `srd:${s.edition}:${s.id}/${o.id}` === ref));
      expect([key, exists]).toEqual([key, true]);
      expect(aliasesOf(real, kind, ref)).toBe(SRD_NAME_ALIASES[key]);
    }
  });

  it('never gives two entries of one edition (and class) the same name or alias, in the SRD or the index', () => {
    const owners = new Map<string, string>();
    const clashes: string[] = [];
    const see = (scope: string, owner: string, names: string[]) => {
      for (const key of new Set(names.map(nameKey))) {
        const id = `${scope}|${key}`;
        const other = owners.get(id);
        if (other !== undefined && other !== owner) clashes.push(`${scope}: "${key}" is ${other} and ${owner}`);
        owners.set(id, owner);
      }
    };
    const full = buildOriginCatalog(srd, loadIndex());
    for (const [ref, s] of full.subclasses) see(`subclass ${s.edition} ${s.classId}`, ref, [s.name.en, s.name.fr, ...flat(aliasesOf(full, 'subclass', ref))]);
    for (const [ref, s] of full.indexSubclasses) see(`subclass ${s.edition} ${s.classId}`, ref, [s.name.en, s.name.fr, ...flat(aliasesOf(full, 'subclass', ref))]);
    for (const [ref, b] of full.backgrounds) see(`background ${b.edition}`, ref, [b.name.en, b.name.fr, ...flat(aliasesOf(full, 'background', ref))]);
    for (const [ref, b] of full.indexBackgrounds) see(`background ${b.edition}`, ref, [b.name.en, b.name.fr, ...flat(aliasesOf(full, 'background', ref))]);
    expect(clashes).toEqual([]);
  });
});

function flat(a: { en?: string[]; fr?: string[] } | null): string[] {
  return [...(a?.en ?? []), ...(a?.fr ?? [])];
}
function loadIndex(): OfficialIndexFile {
  return require('../../../data/official-index.json') as OfficialIndexFile;
}
