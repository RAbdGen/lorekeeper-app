import { castingClasses, filterByClasses, filterByRuleset, inRuleset } from '../../characters/spellPicker';
import { allSrdEntries } from '../../../test-utils/srd';
import type { SpellEntry } from '../entries';
import {
  DEFAULT_GRIMOIRE_EDITION,
  editionBadgeMode,
  filterByEdition,
  GRIMOIRE_EDITION_KEY,
  otherEdition,
  otherEditionHint,
  parseGrimoireEdition,
  preferredSpellSlug,
  readGrimoireEdition,
  saveGrimoireEdition,
  spellViewEdition,
  type EditionStorage,
} from '../edition';
import { EMPTY_FILTERS, filterSpells } from '../filters';
import { buildListItems } from '../listItems';

let entries: SpellEntry[];
beforeAll(async () => {
  entries = await allSrdEntries();
});

const custom = (id: number, edition: '2024' | '2014'): SpellEntry => ({
  ...entries[0],
  id,
  slug: `custom-mine-${id}`,
  source: 'custom',
  edition,
});

describe('the SRD 5.1 spells in the app lists (real data through the repository)', () => {
  it('has 658 entries: 339 of 2024 and 319 of 2014, each its own row', () => {
    expect(entries).toHaveLength(658);
    expect(entries.filter((e) => e.edition === '2024')).toHaveLength(339);
    expect(entries.filter((e) => e.edition === '2014')).toHaveLength(319);
    expect(new Set(entries.map((e) => e.id)).size).toBe(658);
  });

  it('gives the 319 spells of 2014 in 2014 mode, the 339 of 2024 in 2024 mode, the 658 in homebrew mode', () => {
    expect(filterByRuleset(entries, '2014')).toHaveLength(319);
    expect(filterByRuleset(entries, '2024')).toHaveLength(339);
    expect(filterByRuleset(entries, 'homebrew')).toHaveLength(658);
    expect(filterByRuleset(entries, '2014').every((e) => e.edition === '2014' && e.slug.startsWith('srd51-'))).toBe(true);
  });

  it('filters the 2014 spells by class like the 2024 ones', () => {
    const wizard2014 = filterByClasses(filterByRuleset(entries, '2014'), castingClasses([{ classId: 'wizard' }]).map((c) => c.list));
    expect(wizard2014.length).toBeGreaterThan(100);
    expect(wizard2014.every((e) => e.classes.includes('wizard') && e.edition === '2014')).toBe(true);
    // Not a class of the SRD 5.1 lists: the 2014 SRD has no spell for a barbarian, fighter, monk or rogue.
    expect(filterByClasses(filterByRuleset(entries, '2014'), ['fighter'])).toEqual([]);
  });

  it('shows both versions of a spell in homebrew mode, with their own data, unmerged', () => {
    const fireballs = filterByRuleset(entries, 'homebrew').filter((e) => e.text.en.name === 'Fireball');
    expect(fireballs.map((e) => [e.slug, e.edition])).toEqual([
      ['fireball', '2024'],
      ['srd51-fireball', '2014'],
    ]);
    const [y2024, y2014] = fireballs;
    expect(y2024.text.en.castingTime).toBe('Action');
    expect(y2014.text.en.castingTime).toBe('1 action');
    expect(y2014.text.fr.name).toBe('Boule de feu');
    // A spell whose school changed between the editions keeps both.
    const splash = entries.filter((e) => e.text.en.name === 'Acid Splash');
    expect(splash.map((e) => e.school).sort()).toEqual(['conjuration', 'evocation']);
  });

  it('sorts the two versions of a spell next to each other, 2024 first, in the list', () => {
    const both = filterByEdition(entries, 'both').filter((e) => e.level === 3 && e.text.en.name.startsWith('Fire'));
    const names = buildListItems(both, 'en')
      .filter((i) => i.kind === 'spell')
      .map((i) => (i.kind === 'spell' ? `${i.entry.text.en.name} ${i.entry.edition}` : ''));
    expect(names).toEqual(['Fireball 2024', 'Fireball 2014']);
  });

  it('searches both editions at once when the search is not scoped', () => {
    const found = filterSpells(entries, { ...EMPTY_FILTERS, search: 'boule de feu' });
    expect(found.filter((e) => e.text.en.name === 'Fireball').map((e) => e.edition).sort()).toEqual(['2014', '2024']);
  });

  it('keeps the 2024-only and 2014-only spells in their edition', () => {
    const by = (slug: string) => entries.find((e) => e.slug === slug);
    expect(by('srd51-feeblemind')).toBeDefined();
    expect(by('feeblemind')).toBeUndefined();
    expect(by('srd51-starry-wisp')).toBeUndefined();
    expect(by('starry-wisp')).toBeDefined();
    expect(inRuleset(by('srd51-feeblemind')!, '2024')).toBe(false);
    expect(inRuleset(by('srd51-feeblemind')!, '2014')).toBe(true);
  });
});

describe('grimoire edition', () => {
  it('lists 2024 by default, 2014 or both on request', () => {
    expect(DEFAULT_GRIMOIRE_EDITION).toBe('2024');
    expect(filterByEdition(entries, '2024')).toHaveLength(339);
    expect(filterByEdition(entries, '2014')).toHaveLength(319);
    expect(filterByEdition(entries, 'both')).toHaveLength(658);
  });

  it('keeps custom spells in every edition: they belong to none', () => {
    const mine = [custom(9001, '2024'), custom(9002, '2014')];
    for (const edition of ['2024', '2014', 'both'] as const) {
      expect(filterByEdition([...entries, ...mine], edition).filter((e) => e.source === 'custom')).toHaveLength(2);
    }
    expect(filterByEdition([...entries, ...mine], '2024')).toHaveLength(341);
  });

  it('names the edition of every row only when both are mixed', () => {
    expect(editionBadgeMode('both')).toBe('always');
    expect(editionBadgeMode('2024')).toBe('never');
    expect(editionBadgeMode('2014')).toBe('never');
  });

  it('knows the other edition', () => {
    expect(otherEdition('2024')).toBe('2014');
    expect(otherEdition('2014')).toBe('2024');
  });

  it('falls back to 2024 on a missing or unknown stored value', () => {
    expect(parseGrimoireEdition('2014')).toBe('2014');
    expect(parseGrimoireEdition('both')).toBe('both');
    expect(parseGrimoireEdition(null)).toBe('2024');
    expect(parseGrimoireEdition(undefined)).toBe('2024');
    expect(parseGrimoireEdition('1e')).toBe('2024');
    expect(parseGrimoireEdition('')).toBe('2024');
  });
});

describe('grimoire edition memory (kv-store)', () => {
  function fakeStorage(): EditionStorage & { values: Map<string, string> } {
    const values = new Map<string, string>();
    return {
      values,
      getItemSync: (key) => values.get(key) ?? null,
      setItem: async (key, value) => void values.set(key, value),
    };
  }

  it('reads back what was saved, under its own key', async () => {
    const storage = fakeStorage();
    expect(readGrimoireEdition(storage)).toBe('2024');
    await saveGrimoireEdition(storage, '2014');
    expect(storage.values.get(GRIMOIRE_EDITION_KEY)).toBe('2014');
    expect(readGrimoireEdition(storage)).toBe('2014');
    await saveGrimoireEdition(storage, 'both');
    expect(readGrimoireEdition(storage)).toBe('both');
  });

  it('survives a storage that throws: default on read, no error on write', async () => {
    const broken: EditionStorage = {
      getItemSync: () => {
        throw new Error('no storage');
      },
      setItem: () => Promise.reject(new Error('disk full')),
    };
    expect(readGrimoireEdition(broken)).toBe('2024');
    await expect(saveGrimoireEdition(broken, 'both')).resolves.toBeUndefined();
  });
});

describe('otherEditionHint', () => {
  const search = (text: string) => ({ ...EMPTY_FILTERS, search: text });

  it('counts what the other edition shows when the chosen one shows nothing', () => {
    const expected = filterSpells(filterByEdition(entries, '2024'), search('starry wisp')).length;
    expect(expected).toBeGreaterThan(0);
    expect(otherEditionHint(entries, search('starry wisp'), '2014')).toEqual({ edition: '2024', count: expected });
    const reverse = filterSpells(filterByEdition(entries, '2014'), search('feeblemind')).length;
    expect(reverse).toBeGreaterThan(0);
  });

  it('says nothing when the chosen edition has results, with both, or when nothing matches anywhere', () => {
    expect(otherEditionHint(entries, search('fireball'), '2014')).toBeNull();
    expect(otherEditionHint(entries, search('starry wisp'), 'both')).toBeNull();
    expect(otherEditionHint(entries, search('zzzzqqq'), '2024')).toBeNull();
  });

  it('does not count custom spells, which belong to both editions', () => {
    const mine = { ...custom(9001, '2024'), searchName: { en: 'zzzzqqq', fr: 'zzzzqqq' } };
    expect(otherEditionHint([mine], search('zzzzqqq'), '2014')).toBeNull();
  });
});

describe('preferredSpellSlug (which version opens from a character)', () => {
  const attached2014 = { slug: 'srd51-fireball', source: 'srd', edition: '2014' } as const;
  const counterpart2024 = { slug: 'fireball', edition: '2024' } as const;
  const attached2024 = { slug: 'fireball', source: 'srd', edition: '2024' } as const;
  const counterpart2014 = { slug: 'srd51-fireball', edition: '2014' } as const;

  it('shows the edition of the mode when the other version exists, in both directions', () => {
    expect(preferredSpellSlug(attached2014, counterpart2024, '2024')).toBe('fireball');
    expect(preferredSpellSlug(attached2024, counterpart2014, '2014')).toBe('srd51-fireball');
  });

  it('keeps the attached version when it already is the edition of the mode', () => {
    expect(preferredSpellSlug(attached2014, counterpart2024, '2014')).toBe('srd51-fireball');
    expect(preferredSpellSlug(attached2024, counterpart2014, '2024')).toBe('fireball');
  });

  it('shows the exact version in homebrew, with no mode (grimoire) or an unknown one', () => {
    expect(preferredSpellSlug(attached2014, counterpart2024, 'homebrew')).toBe('srd51-fireball');
    expect(preferredSpellSlug(attached2014, counterpart2024, undefined)).toBe('srd51-fireball');
    expect(preferredSpellSlug(attached2014, counterpart2024, null)).toBe('srd51-fireball');
    expect(preferredSpellSlug(attached2014, counterpart2024, 'nonsense')).toBe('srd51-fireball');
  });

  it('keeps the attached version when there is no counterpart, or the spell is not from the SRD', () => {
    expect(preferredSpellSlug(attached2014, null, '2024')).toBe('srd51-fireball');
    expect(preferredSpellSlug({ slug: 'imported-2014-x', source: 'imported', edition: '2014' }, counterpart2024, '2024')).toBe(
      'imported-2014-x',
    );
    expect(preferredSpellSlug({ slug: 'custom-x', source: 'custom', edition: '2024' }, counterpart2014, '2014')).toBe('custom-x');
  });

  it('only says which edition a mode asks for', () => {
    expect(spellViewEdition('2014')).toBe('2014');
    expect(spellViewEdition('2024')).toBe('2024');
    expect(spellViewEdition('homebrew')).toBeNull();
    expect(spellViewEdition(undefined)).toBeNull();
  });
});
