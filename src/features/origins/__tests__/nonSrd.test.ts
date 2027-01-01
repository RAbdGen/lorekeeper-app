import { getOriginCatalog, makeLookup } from '../catalog';
import { backgroundEntries, filterOriginEntries, speciesEntries, subclassEntries } from '../entries';
import { hasNonSrd, readNonSrd, saveNonSrd, withoutNonSrd } from '../nonSrd';

const lookup = makeLookup(getOriginCatalog(), []);
const lists = [speciesEntries(lookup, 'fr'), backgroundEntries(lookup, 'fr'), subclassEntries(lookup, 'cleric', 'fr')];

it('leaves out what is outside the SRD, except the current choice', () => {
  for (const all of lists) {
    expect(hasNonSrd(all)).toBe(true);
    const index = all.find((e) => e.tier === 'index')!;
    const kept = withoutNonSrd(all, [null]);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((e) => e.tier === 'srd')).toBe(true);
    expect(withoutNonSrd(all, [index.ref]).filter((e) => e.tier === 'index').map((e) => e.ref)).toEqual([index.ref]);
  }
});

it('keeps an option to choose wherever the species had some, and something in each edition', () => {
  const [species] = lists;
  const kept = withoutNonSrd(species, []);
  for (const entry of kept) expect(entry.options.length > 0).toBe(species.find((e) => e.ref === entry.ref)!.options.length > 0);
  for (const all of lists) {
    for (const edition of ['2024', '2014'] as const) {
      expect(filterOriginEntries(withoutNonSrd(all, []), { edition, includeOtherEdition: false, query: '' }).length).toBeGreaterThan(0);
    }
  }
  const option = species.flatMap((e) => (e.tier === 'srd' ? e.options : [])).find((o) => o.tier === 'index')!;
  expect(withoutNonSrd(species, [option.ref]).flatMap((e) => e.options).some((o) => o.ref === option.ref)).toBe(true);
});

it('remembers the choice, and shows everything by default or when the storage fails', async () => {
  const values = new Map<string, string>();
  const storage = { getItemSync: (k: string) => values.get(k) ?? null, setItem: async (k: string, v: string) => void values.set(k, v) };
  expect(readNonSrd(storage)).toBe('shown');
  await saveNonSrd(storage, 'hidden');
  expect(readNonSrd(storage)).toBe('hidden');
  const broken = { getItemSync: () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); } };
  expect(readNonSrd(broken)).toBe('shown');
  await expect(saveNonSrd(broken, 'hidden')).resolves.toBeUndefined();
});
