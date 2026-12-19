import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CLASS_IDS } from '../../rules/classes';
import { bookName, OFFICIAL_BOOKS } from '../officialBooks';
import { INDEX_KINDS, indexKey, loadOfficialIndex, OFFICIAL_INDEX_VERSION } from '../officialIndex';
import { checkOfficialIndex, INDEX_CHECK_LIMITS } from '../officialIndexCheck';
import { loadSrdOrigins } from '../origins';

const ROOT = join(__dirname, '..', '..', '..');
const srd = loadSrdOrigins();
const context = { srd, classIds: CLASS_IDS, knownBooks: Object.keys(OFFICIAL_BOOKS) };

// Everything below is synthetic: no name of the official catalog.
const text = (en: string, fr = `${en} (fr)`) => ({ en, fr });
const entry = (partial: Record<string, unknown>) => ({
  kind: 'species',
  edition: '2024',
  id: 'zorblat',
  name: text('Zorblat'),
  book: 'phb-2024',
  ...partial,
});
const digest = (partial: Record<string, unknown> = {}) => ({
  kind: 'species',
  edition: '2024',
  id: 'zorblat',
  idea: text('A synthetic idea.'),
  pros: [text('A pro')],
  cons: [text('A con')],
  ...partial,
});
const file = (entries: unknown[] = [], digests: unknown[] = []) => ({ version: 1, entries, digests });
const errorsOf = (raw: unknown) => checkOfficialIndex(raw, context).errors;

describe('the embedded index', () => {
  it('is valid (empty until the content is written)', () => {
    const raw = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'official-index.json'), 'utf8'));
    const result = checkOfficialIndex(raw, context);
    expect(result.errors).toEqual([]);
    expect(result.index).not.toBeNull();
  });

  it('loads with the expected version', () => {
    expect(loadOfficialIndex().version).toBe(OFFICIAL_INDEX_VERSION);
  });

  it('has the same kinds in the types and in the validator', () => {
    for (const kind of INDEX_KINDS) {
      expect(errorsOf(file([entry({ kind: kind === 'species_option' ? 'species' : kind, id: 'x-1' })])).join()).not.toMatch(/kind must be/);
    }
    expect(errorsOf(file([entry({ kind: 'feat' })])).join()).toMatch(/kind must be one of species, species_option, background, subclass, class/);
  });

  it('is checked by `npm run check:index` (exit code 0)', () => {
    if (!process.features.typescript) return;
    const out = execFileSync(process.execPath, ['scripts/index/check.ts'], { cwd: ROOT, encoding: 'utf8' });
    expect(out).toMatch(/official-index\.json: \d+ entries/);
  });
});

describe('official index validation', () => {
  it('accepts a complete synthetic index of every kind', () => {
    const raw = file(
      [
        entry({}),
        entry({ kind: 'species_option', id: 'zorblat-red', parentId: 'zorblat', name: text('Red Zorblat') }),
        entry({ kind: 'species_option', id: 'extra', parentId: 'elf', name: text('Synthetic Elf Kind') }),
        entry({ kind: 'background', id: 'wanderer-of-nowhere', name: text('Wanderer of Nowhere') }),
        entry({ kind: 'subclass', id: 'path-of-zorb', classId: 'barbarian', name: text('Path of Zorb') }),
        entry({ kind: 'class', id: 'zorbmancer', name: text('Zorbmancer') }),
        entry({ kind: 'subclass', id: 'zorb-college', classId: 'zorbmancer', name: text('Zorb College') }),
        entry({ edition: '2014', id: 'zorblat', name: text('Zorblat'), book: 'phb-2014' }),
      ],
      [digest(), digest({ kind: 'species', edition: '2024', id: 'dwarf' }), digest({ kind: 'species_option', id: 'drow', parentId: 'elf' })],
    );
    const result = checkOfficialIndex(raw, context);
    expect(result.errors).toEqual([]);
    expect(result.index).toBe(raw);
    expect(result.counts).toEqual({ entries: 8, digests: 3, indexDigests: 1, srdDigests: 2 });
  });

  it('refuses what is not the right shape', () => {
    expect(errorsOf(null)).toHaveLength(1);
    expect(errorsOf({ version: 2, entries: [], digests: [] })[0]).toMatch(/version/);
    expect(errorsOf({ version: 1, entries: {}, digests: [] })[0]).toMatch(/entries/);
    expect(errorsOf({ ...file(), extra: 1 })[0]).toMatch(/unknown field "extra"/);
    expect(errorsOf(file([entry({ colour: 'red' })]))[0]).toMatch(/unknown field "colour"/);
    expect(errorsOf(file([entry({ edition: '2020' })]))[0]).toMatch(/edition/);
    expect(errorsOf(file([entry({ id: 'Not A Slug' })]))[0]).toMatch(/slug/);
    expect(errorsOf(file([entry({ book: 'PHB 2024' })]))[0]).toMatch(/book/);
    expect(errorsOf(file(['x']))[0]).toMatch(/must be an object/);
  });

  it('wants French and English everywhere, on one line', () => {
    expect(errorsOf(file([entry({ name: { en: 'Zorblat' } })])).join()).toMatch(/name\.fr: missing or empty/);
    expect(errorsOf(file([entry({ name: { en: 'Zorblat', fr: '  ' } })])).join()).toMatch(/name\.fr: missing or empty/);
    expect(errorsOf(file([entry({ name: { en: 'Zorblat', fr: 'a\nb' } })])).join()).toMatch(/single line/);
    expect(errorsOf(file([entry({ name: { en: 'Zorblat', fr: 'Zorblat', de: 'x' } })])).join()).toMatch(/unknown field "de"/);
    expect(errorsOf(file([entry({})], [digest({ idea: { en: 'Only English' } })])).join()).toMatch(/idea\.fr/);
    expect(errorsOf(file([entry({})], [digest({ pros: [{ en: 'x', fr: '' }] })])).join()).toMatch(/pros\[0\]\.fr/);
  });

  it('keeps ids unique per kind, edition and species', () => {
    expect(errorsOf(file([entry({}), entry({ name: text('Other') })])).join()).toMatch(/duplicate of entries\[0\]/);
    // The same id in the other edition, or as another kind, is another entry.
    expect(errorsOf(file([entry({}), entry({ edition: '2014', book: 'phb-2014' })]))).toEqual([]);
    expect(errorsOf(file([entry({}), entry({ kind: 'background', name: text('Other') })]))).toEqual([]);
    // An option id is unique within its species only.
    const options = [
      entry({}),
      entry({ id: 'zorblat-too', name: text('Second') }),
      entry({ kind: 'species_option', id: 'same', parentId: 'zorblat', name: text('One') }),
      entry({ kind: 'species_option', id: 'same', parentId: 'zorblat-too', name: text('Two') }),
    ];
    expect(errorsOf(file(options))).toEqual([]);
    expect(errorsOf(file([...options, entry({ kind: 'species_option', id: 'same', parentId: 'zorblat', name: text('Three') })])).join()).toMatch(
      /duplicate/,
    );
  });

  it('wants parents and classes that exist, in the same edition', () => {
    expect(errorsOf(file([entry({ kind: 'species_option', id: 'o', parentId: 'nobody', name: text('O') })])).join()).toMatch(/parentId "nobody"/);
    expect(errorsOf(file([entry({ kind: 'species_option', id: 'o', parentId: 'elf' })])).join()).toBe('');
    // A 2014 option under a species that exists in 2024 only.
    expect(errorsOf(file([entry({ edition: '2014', book: 'phb-2014', id: 'late', name: text('Late') }), entry({ kind: 'species_option', id: 'o', parentId: 'late', name: text('O') })])).join()).toMatch(/parentId "late"/);
    expect(errorsOf(file([entry({ kind: 'species_option', id: 'o', name: text('O') })])).join()).toMatch(/needs a parentId/);
    expect(errorsOf(file([entry({ parentId: 'elf' })])).join()).toMatch(/only a species option has a parentId/);
    expect(errorsOf(file([entry({ kind: 'subclass', id: 'sub', name: text('Sub') })])).join()).toMatch(/needs a classId/);
    expect(errorsOf(file([entry({ kind: 'subclass', id: 'sub', classId: 'nothing', name: text('Sub') })])).join()).toMatch(/classId "nothing"/);
    expect(errorsOf(file([entry({ classId: 'wizard' })])).join()).toMatch(/only a subclass has a classId/);
    // An index class of the other edition does not count.
    const other = [entry({ kind: 'class', id: 'zorbmancer', edition: '2014', book: 'phb-2014', name: text('Zorbmancer') })];
    expect(errorsOf(file([...other, entry({ kind: 'subclass', id: 'sub', classId: 'zorbmancer', name: text('Sub') })])).join()).toMatch(/classId "zorbmancer"/);
  });

  it('does not collide with the SRD, by id or by name', () => {
    expect(errorsOf(file([entry({ id: 'dwarf', name: text('Something else') })])).join()).toMatch(/already in the SRD/);
    expect(errorsOf(file([entry({ id: 'dwarf', edition: '2014', book: 'phb-2014', name: text('Something else') })])).join()).toMatch(/already in the SRD/);
    expect(errorsOf(file([entry({ kind: 'species_option', id: 'drow', parentId: 'elf', name: text('Something else') })])).join()).toMatch(/already in the SRD/);
    expect(errorsOf(file([entry({ kind: 'background', id: 'acolyte', name: text('Something else') })])).join()).toMatch(/already in the SRD/);
    const sub = srd.subclasses.find((s) => s.edition === '2024')!;
    expect(errorsOf(file([entry({ kind: 'subclass', id: sub.id, classId: 'wizard', name: text('Something else') })])).join()).toMatch(/already in the SRD/);
    expect(errorsOf(file([entry({ kind: 'class', id: 'wizard', name: text('Something else') })])).join()).toMatch(/already in the SRD/);
    // Same name under another id: the same entry written twice.
    const dwarf = srd.species.find((s) => s.id === 'dwarf' && s.edition === '2024')!;
    expect(errorsOf(file([entry({ name: { en: dwarf.name.en.toUpperCase(), fr: 'Autre' } })])).join()).toMatch(/name\.en .* SRD entry/);
    expect(errorsOf(file([entry({ name: { en: 'Other', fr: dwarf.name.fr } })])).join()).toMatch(/name\.fr .* SRD entry/);
    // The same id in another kind is no collision.
    expect(errorsOf(file([entry({ kind: 'background', id: 'dwarf', name: text('Dwarfish') })]))).toEqual([]);
  });

  it('refuses two index entries with the same name in the same place', () => {
    expect(errorsOf(file([entry({}), entry({ id: 'other-id' })])).join()).toMatch(/name\.en "Zorblat" is already used by entries\[0\]/);
    expect(errorsOf(file([entry({}), entry({ id: 'other-id', edition: '2014', book: 'phb-2014' })]))).toEqual([]);
  });

  it('validates aliases and keeps them out of the names of the same place', () => {
    const withAliases = (aliases: unknown, extra: Record<string, unknown> = {}) => file([entry({ aliases, ...extra })]);
    expect(errorsOf(withAliases({ en: ['Zorb'], fr: ['Le Zorblat', 'Zorbi'] }))).toEqual([]);
    expect(errorsOf(withAliases({ en: [] })).join()).toMatch(/non-empty array/);
    expect(errorsOf(withAliases({ de: ['Zorb'] })).join()).toMatch(/unknown field "de"/);
    expect(errorsOf(withAliases(['Zorb'])).join()).toMatch(/aliases/);
    expect(errorsOf(withAliases({ en: [' '] })).join()).toMatch(/missing or empty/);
    expect(errorsOf(withAliases({ en: ['Zorb\nlat'] })).join()).toMatch(/single line/);
    expect(errorsOf(withAliases({ en: ['Zorb', 'ZORB'] })).join()).toMatch(/listed twice/);
    // The name of the entry itself, in any case or word order, is not another name.
    expect(errorsOf(withAliases({ en: ['zorblat'] })).join()).toMatch(/name of the entry itself/);
    expect(errorsOf(withAliases({ en: ['x'.repeat(81)] })).join()).toMatch(/more than 80/);
  });

  it('refuses an alias that is a name or an alias of another entry of the same place, not of another place', () => {
    const other = (partial: Record<string, unknown>) => entry({ id: 'quux', name: text('Quux'), ...partial });
    const a = { en: ['Zorb'] };
    expect(errorsOf(file([entry({ aliases: a }), other({ aliases: a })])).join()).toMatch(/already a name or an alias of/);
    expect(errorsOf(file([entry({ aliases: { en: ['Quux'] } }), other({})])).join()).toMatch(/already (a name or an alias of|used by)/);
    // Another edition or another kind is another place.
    expect(errorsOf(file([entry({ aliases: a }), other({ edition: '2014', book: 'phb-2014', aliases: a })]))).toEqual([]);
    expect(errorsOf(file([entry({ aliases: a }), other({ kind: 'background', aliases: a })]))).toEqual([]);
    // An SRD name is taken too (an SRD alias is checked by the catalog test).
    expect(errorsOf(file([entry({ aliases: { en: ['Dwarf'] } })])).join()).toMatch(/already a name or an alias of/);
  });

  it('checks the digests against the entries of the index and of the SRD', () => {
    expect(errorsOf(file([entry({})], [digest(), digest()])).join()).toMatch(/duplicate of digests\[0\]/);
    expect(errorsOf(file([], [digest()])).join()).toMatch(/no entry of the SRD or of the index/);
    expect(errorsOf(file([], [digest({ id: 'dwarf' })]))).toEqual([]);
    expect(errorsOf(file([], [digest({ id: 'dwarf', edition: '2014' })]))).toEqual([]);
    expect(errorsOf(file([], [digest({ kind: 'species_option', id: 'drow', parentId: 'elf' })]))).toEqual([]);
    expect(errorsOf(file([], [digest({ kind: 'species_option', id: 'drow' })])).join()).toMatch(/needs a parentId/);
    expect(errorsOf(file([], [digest({ kind: 'species_option', id: 'drow', parentId: 'dwarf' })])).join()).toMatch(/no entry/);
    expect(errorsOf(file([], [digest({ kind: 'class', id: 'wizard' })]))).toEqual([]);
    const sub = srd.subclasses.find((s) => s.edition === '2024' && s.classId === 'wizard')!;
    expect(errorsOf(file([], [digest({ kind: 'subclass', id: sub.id })]))).toEqual([]);
    expect(errorsOf(file([], [digest({ kind: 'subclass', id: sub.id, classId: 'wizard' })]))).toEqual([]);
    expect(errorsOf(file([], [digest({ kind: 'subclass', id: sub.id, classId: 'bard' })])).join()).toMatch(/differs from the entry's "wizard"/);
    expect(errorsOf(file([], [digest({ edition: '2020' })])).join()).toMatch(/edition/);
  });

  it('applies the length limits of a digest', () => {
    const entries = [entry({})];
    const long = (n: number) => 'x'.repeat(n);
    const limits = INDEX_CHECK_LIMITS;
    expect(limits.idea).toBe(220);
    expect(limits.point).toBe(120);
    expect(errorsOf(file(entries, [digest({ idea: text(long(220), long(220)) })]))).toEqual([]);
    expect(errorsOf(file(entries, [digest({ idea: text(long(221), 'ok') })])).join()).toMatch(/idea\.en: 221 characters, at most 220/);
    expect(errorsOf(file(entries, [digest({ idea: text('ok', long(221)) })])).join()).toMatch(/idea\.fr/);
    expect(errorsOf(file(entries, [digest({ pros: [text(long(120), long(120))] })]))).toEqual([]);
    expect(errorsOf(file(entries, [digest({ pros: [text(long(121), 'ok')] })])).join()).toMatch(/pros\[0\]\.en/);
    expect(errorsOf(file(entries, [digest({ cons: [text('ok', long(121))] })])).join()).toMatch(/cons\[0\]\.fr/);
    // Counted in characters, not in UTF-16 units.
    expect(errorsOf(file(entries, [digest({ pros: [text('🐉'.repeat(120), 'ok')] })]))).toEqual([]);
  });

  it('wants one to three pros and one to two cons', () => {
    const entries = [entry({})];
    const some = (n: number) => Array.from({ length: n }, (_, i) => text(`Point ${i}`));
    for (const n of [1, 2, 3]) expect(errorsOf(file(entries, [digest({ pros: some(n) })]))).toEqual([]);
    expect(errorsOf(file(entries, [digest({ pros: some(0) })])).join()).toMatch(/pros: 0 item\(s\), expected 1 to 3/);
    expect(errorsOf(file(entries, [digest({ pros: some(4) })])).join()).toMatch(/pros: 4 item\(s\)/);
    for (const n of [1, 2]) expect(errorsOf(file(entries, [digest({ cons: some(n) })]))).toEqual([]);
    expect(errorsOf(file(entries, [digest({ cons: some(0) })])).join()).toMatch(/cons: 0 item\(s\), expected 1 to 2/);
    expect(errorsOf(file(entries, [digest({ cons: some(3) })])).join()).toMatch(/cons: 3 item\(s\)/);
    expect(errorsOf(file(entries, [digest({ pros: undefined })])).join()).toMatch(/pros: must be an array/);
  });

  it('only warns about a missing digest or an unknown book', () => {
    const result = checkOfficialIndex(file([entry({ book: 'xyz-1' })]), context);
    expect(result.errors).toEqual([]);
    expect(result.warnings.join()).toMatch(/no digest/);
    expect(result.warnings.join()).toMatch(/no name for book "xyz-1"/);
  });

  it('names the books, and falls back to the slug', () => {
    expect(bookName('phb-2024', 'fr')).toBe('Manuel des joueurs (2024)');
    expect(bookName('phb-2014', 'en')).toBe("Player's Handbook (2014)");
    expect(bookName('unknown-book', 'en')).toBe('unknown-book');
  });

  it('gives each entry and digest the same key', () => {
    expect(indexKey({ kind: 'species', edition: '2024', id: 'a' })).toBe('species:2024:a');
    expect(indexKey({ kind: 'species_option', edition: '2014', id: 'o', parentId: 'a' })).toBe('species_option:2014:a/o');
    expect(indexKey({ kind: 'subclass', edition: '2014', id: 's', classId: 'wizard' } as never)).toBe('subclass:2014:s');
  });
});
