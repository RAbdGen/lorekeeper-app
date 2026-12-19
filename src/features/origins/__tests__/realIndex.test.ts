import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { OFFICIAL_BOOKS } from '../../../data/officialBooks';
import { indexKey, loadOfficialIndex } from '../../../data/officialIndex';
import { checkOfficialIndex } from '../../../data/officialIndexCheck';
import { loadSrdOrigins } from '../../../data/origins';
import { CLASS_IDS } from '../../../rules/classes';
import { aliasList, aliasesOf, SRD_NAME_ALIASES } from '../aliases';
import {
  backgroundEntries,
  countTiers,
  filterOriginEntries,
  speciesEntries,
  subclassEntries,
  tierFilterChoices,
  TIER_FILTER_ABOVE,
} from '../entries';
import { emptyClassDraft, emptyDraft, offeredOriginals, setDraftSpecies, setDraftSubclass } from '../../characters/form';
import { recognizeBackground, recognizeSpecies, recognizeSubclass, suggestOrigin } from '../match';
import {
  describeBackground,
  describeSpecies,
  describeSpeciesOption,
  describeSubclass,
  findDigest,
  getOriginCatalog,
  makeLookup,
  resolveBackground,
  resolveSpecies,
  resolveSubclass,
} from '..';

/**
 * The index the app ships (`src/data/official-index.json`), checked against the SRD and the catalog. Nothing of
 * its content is written here: every test iterates over the data.
 */
const ROOT = join(__dirname, '..', '..', '..', '..');
const srd = loadSrdOrigins();
const index = loadOfficialIndex();
const catalog = getOriginCatalog();
const lookup = makeLookup(catalog, []);
const refOf = (e: { edition: string; id: string; parentId?: string }) => `srd:${e.edition}:${e.parentId ? `${e.parentId}/` : ''}${e.id}`;

describe('the embedded official index', () => {
  it('passes the same check as `npm run check:index`, with no error and no warning', () => {
    const raw = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'official-index.json'), 'utf8'));
    const result = checkOfficialIndex(raw, { srd, classIds: CLASS_IDS, knownBooks: Object.keys(OFFICIAL_BOOKS) });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.counts.entries).toBe(index.entries.length);
    expect(result.counts.entries).toBeGreaterThan(0);
  });

  it('gives every entry a digest', () => {
    const keys = new Set(index.digests.map(indexKey));
    const missing = index.entries.filter((e) => !keys.has(indexKey(e))).map(indexKey);
    expect(missing).toEqual([]);
  });

  it('resolves every entry by its ref, as an index entry, in both languages', () => {
    for (const e of index.entries) {
      const ref = refOf(e);
      switch (e.kind) {
        case 'species':
          expect(describeSpecies(catalog, ref)).toMatchObject({ tier: 'index', edition: e.edition });
          for (const locale of ['en', 'fr'] as const) {
            expect(resolveSpecies(lookup, { species: '', speciesRef: ref, speciesOptionRef: null }, locale)).toMatchObject({ source: 'index', ref, label: e.name[locale] });
          }
          break;
        case 'species_option': {
          expect(describeSpeciesOption(catalog, ref)).toMatchObject({ tier: 'index', speciesRef: `srd:${e.edition}:${e.parentId}` });
          const resolved = resolveSpecies(lookup, { species: '', speciesRef: `srd:${e.edition}:${e.parentId}`, speciesOptionRef: ref }, 'en');
          expect(resolved.optionRef).toBe(ref);
          expect(resolved.label).toContain(e.name.en);
          break;
        }
        case 'background':
          expect(describeBackground(catalog, ref)).toMatchObject({ tier: 'index', edition: e.edition });
          expect(resolveBackground(lookup, { background: '', backgroundRef: ref }, 'fr')).toMatchObject({ source: 'index', ref, label: e.name.fr });
          break;
        case 'subclass':
          expect(describeSubclass(catalog, ref)).toMatchObject({ tier: 'index', classId: e.classId });
          expect(resolveSubclass(lookup, { subclass: null, subclassRef: ref, classId: e.classId as never }, 'en')).toMatchObject({ source: 'index', ref, label: e.name.en });
          break;
        case 'class':
          expect(catalog.indexClasses.get(`${e.edition}:${e.id}`)).toBe(e);
          break;
      }
      // The digest is found by the same ref.
      if (e.kind !== 'class') expect(findDigest(catalog, e.kind, ref)).not.toBeNull();
    }
  });

  it('gives a digest to every species, background, subclass and class of the SRD', () => {
    const keys = new Set(index.digests.map(indexKey));
    for (const s of srd.species) expect(keys.has(indexKey({ kind: 'species', edition: s.edition, id: s.id }))).toBe(true);
    for (const b of srd.backgrounds) expect(keys.has(indexKey({ kind: 'background', edition: b.edition, id: b.id }))).toBe(true);
    for (const s of srd.subclasses) expect(keys.has(indexKey({ kind: 'subclass', edition: s.edition, id: s.id }))).toBe(true);
    for (const edition of ['2014', '2024'] as const) {
      for (const id of CLASS_IDS) expect(keys.has(indexKey({ kind: 'class', edition, id }))).toBe(true);
    }
  });

  it('has as many subclasses as the two editions have, the SRD ones and the index\'s together', () => {
    const count = (edition: '2014' | '2024') =>
      catalog.file.subclasses.filter((s) => s.edition === edition).length + [...catalog.indexSubclasses.values()].filter((s) => s.edition === edition).length;
    expect([count('2014'), count('2024')]).toEqual([40, 48]);
  });

  it('puts the subclasses of every class under one of the twelve classes of the app', () => {
    for (const e of index.entries.filter((x) => x.kind === 'subclass')) expect(CLASS_IDS).toContain(e.classId);
  });
});

describe('the lists a picker shows, with the real index', () => {
  const lookupEn = (kind: 'species' | 'background') => (kind === 'species' ? speciesEntries(lookup, 'en') : backgroundEntries(lookup, 'en'));
  const rows = (entries: ReturnType<typeof lookupEn>, edition: '2014' | '2024', other: boolean) =>
    filterOriginEntries(entries, { edition, includeOtherEdition: other, query: '' });

  it('has no subclass list long enough to need the tier filter, whichever class and edition (even with the other one shown)', () => {
    for (const classId of CLASS_IDS) {
      for (const edition of ['2014', '2024'] as const) {
        const entries = subclassEntries(lookup, classId, 'en');
        const shown = rows(entries, edition, true);
        const total = Object.values(countTiers(shown)).reduce((a, b) => a + b, 0);
        expect([classId, edition, total <= TIER_FILTER_ABOVE]).toEqual([classId, edition, true]);
        expect(tierFilterChoices(shown)).toEqual([]);
      }
    }
  });

  it('offers the tier filter on backgrounds, on the rows of the character\'s edition (the filter is decided after the edition filter)', () => {
    const entries = lookupEn('background');
    for (const edition of ['2014', '2024'] as const) {
      const own = rows(entries, edition, false);
      expect(own.every((e) => e.edition === edition)).toBe(true);
      expect(Object.values(countTiers(own)).reduce((a, b) => a + b, 0)).toBeGreaterThan(TIER_FILTER_ABOVE);
      expect(tierFilterChoices(own)).toEqual(['all', 'srd', 'index']);
    }
    // Both editions at once would be longer still, so the decision cannot depend on the other edition's rows being there.
    expect(entries.length).toBeGreaterThan(rows(entries, '2024', false).length);
  });
});

describe('aliases of the embedded index', () => {
  const ed = '2014';

  it('only keeps aliases that the index and the SRD table can all name back: every alias recognises its own entry', () => {
    const failures: string[] = [];
    const check = (label: string, found: unknown, expected: unknown, alias: string) => {
      if (JSON.stringify(found) !== JSON.stringify(expected)) failures.push(`${label} "${alias}": ${JSON.stringify(found)}`);
    };
    for (const e of index.entries) {
      const ref = refOf(e);
      for (const alias of aliasList(e.aliases)) {
        if (e.kind === 'species') check(ref, recognizeSpecies(catalog, alias, e.edition), { speciesRef: ref, optionRef: null }, alias);
        if (e.kind === 'species_option') {
          check(ref, recognizeSpecies(catalog, alias, e.edition), { speciesRef: `srd:${e.edition}:${e.parentId}`, optionRef: ref }, alias);
        }
        if (e.kind === 'background') check(ref, recognizeBackground(catalog, alias, e.edition), ref, alias);
        if (e.kind === 'subclass') check(ref, recognizeSubclass(catalog, alias, e.edition, e.classId as never), ref, alias);
      }
    }
    for (const key of Object.keys(SRD_NAME_ALIASES)) {
      const [kind, ref] = key.split(' ') as [string, string];
      const parsed = /^srd:(2014|2024):([^/]+)(?:\/(.+))?$/.exec(ref)!;
      const edition = parsed[1] as '2014' | '2024';
      for (const alias of aliasList(SRD_NAME_ALIASES[key])) {
        if (kind === 'subclass') {
          const sub = srd.subclasses.find((s) => s.edition === edition && s.id === parsed[2])!;
          check(ref, recognizeSubclass(catalog, alias, edition, sub.classId as never), ref, alias);
        } else if (kind === 'species_option') {
          check(ref, recognizeSpecies(catalog, alias, edition), { speciesRef: `srd:${edition}:${parsed[2]}`, optionRef: ref }, alias);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('recognises the usual ways to write what a sheet of the other edition or language says', () => {
    expect(recognizeSpecies(catalog, 'Elfe des bois', ed)).toEqual({ speciesRef: 'srd:2014:elf', optionRef: 'srd:2014:elf/wood-elf' });
    expect(recognizeSpecies(catalog, 'Drow', ed)).toEqual({ speciesRef: 'srd:2014:elf', optionRef: 'srd:2014:elf/drow' });
    expect(recognizeSpecies(catalog, 'Elfe noir', ed)).toEqual({ speciesRef: 'srd:2014:elf', optionRef: 'srd:2014:elf/drow' });
    expect(recognizeSpecies(catalog, 'Robuste', ed)).toEqual({ speciesRef: 'srd:2014:halfling', optionRef: 'srd:2014:halfling/stout' });
    expect(recognizeSpecies(catalog, 'Halfelin robuste', ed)).toEqual({ speciesRef: 'srd:2014:halfling', optionRef: 'srd:2014:halfling/stout' });
    expect(recognizeSubclass(catalog, 'École d’illusion', ed, 'wizard')).toBe('srd:2014:school-of-illusion');
    expect(recognizeSubclass(catalog, "Ecole d'illusion", ed, 'wizard')).toBe('srd:2014:school-of-illusion');
    expect(recognizeSubclass(catalog, 'Illusionniste', ed, 'wizard')).toBe('srd:2014:school-of-illusion');
    expect(suggestOrigin(catalog, 'subclass', 'illusionniste', ed, 'wizard')).toEqual({ ref: 'srd:2014:school-of-illusion', optionRef: null });
    // The same name in the other edition's list is not the 2014 school: the 2024 Illusionist is its own subclass.
    expect(recognizeSubclass(catalog, 'Illusionniste', '2024', 'wizard')).toBe('srd:2024:illusionist');
  });

  it('recognises the SRD School of Evocation with and without its article, and by its practitioner', () => {
    const ref = 'srd:2014:school-of-evocation';
    for (const text of ['École de l’Évocation', 'École de l\'évocation', 'École d’évocation', 'Ecole d\'Evocation', 'Évocation', 'Evocation', 'School of Evocation', 'Évocateur', 'Evoker']) {
      expect([text, recognizeSubclass(catalog, text, ed, 'wizard')]).toEqual([text, ref]);
    }
    // The 2024 Evoker (the same subclass renamed) still answers by its name in 2024.
    expect(recognizeSubclass(catalog, 'Évocateur', '2024', 'wizard')).toBe('srd:2024:evoker');
  });

  it('leaves the SRD file as it is: aliases come from the table and the index', () => {
    expect(JSON.stringify(srd)).not.toContain('"aliases"');
    expect(aliasesOf(catalog, 'subclass', 'srd:2014:school-of-evocation')).toBe(SRD_NAME_ALIASES['subclass srd:2014:school-of-evocation']);
  });

  it('does not offer a sheet text back when it is an alias of the chosen entry', () => {
    const base = emptyDraft('ft');
    const draft = {
      ...base,
      edition: '2014' as const,
      species: 'Elfe des bois',
      originals: { species: 'Elfe des bois', background: null, subclasses: {} },
      classes: [{ ...emptyClassDraft('wizard'), subclass: 'École d’évocation', original: 'École d’évocation' }],
    };
    const key = draft.classes[0].key;
    expect(offeredOriginals(draft, lookup).species).toBe('Elfe des bois');
    const withSpecies = setDraftSpecies(draft, 'srd:2014:elf', 'srd:2014:elf/wood-elf', 'Elf (Wood Elf)');
    expect(offeredOriginals(withSpecies, lookup).species).toBeNull();
    const withSubclass = setDraftSubclass(draft, key, 'srd:2014:school-of-evocation', 'École de l’Évocation');
    expect(offeredOriginals(withSubclass, lookup).subclasses[key]).toBeNull();
    // Another subclass keeps the text on offer.
    expect(offeredOriginals(setDraftSubclass(draft, key, 'srd:2014:school-of-illusion', 'x'), lookup).subclasses[key]).toBe('École d’évocation');
  });
});
