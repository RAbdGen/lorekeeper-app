import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { loadSrd51Spells, SRD51_SPELL_COUNT, SRD51_SPELLS_VERSION } from '../../data/srd51Spells';
import { loadSrdSpells, SRD_SPELL_COUNT, SRD_SPELLS_VERSION } from '../../data/srdSpells';
import { getAppMeta, META_KEYS } from '../appMeta';
import { addCharacterSpell } from '../characterSpells';
import { createCharacter } from '../characters';
import { initDatabase, migrateDatabase } from '../migrate';
import { EMBEDDED_SRD51_SOURCE, seedEmbeddedSrdSpells, seedSrdSpells, type SrdSeedSource } from '../seedSrdSpells';
import { createCustomSpell, createImportedSpell, findSrdCounterpart, getSpellBySlug, listSpells, type SrdSpellInput } from '../spells';

// Placeholder data, not SRD text: the real data is exercised through the embedded source below.
function spell(slug: string, extra: Partial<SrdSpellInput> = {}, name = slug): SrdSpellInput {
  return {
    slug,
    level: 1,
    school: 'evocation',
    ritual: false,
    concentration: false,
    components: { verbal: true, somatic: true, material: false },
    classes: ['wizard'],
    translations: {
      en: { name, castingTime: 'Action', range: '30 feet', material: null, duration: 'Instantaneous', description: `${name} en`, higherLevels: null },
      fr: { name: `${name} (fr)`, castingTime: 'Action', range: '9 m', material: null, duration: 'Instantanée', description: `${name} fr`, higherLevels: null },
    },
    ...extra,
  };
}

function source(version: string, spells: SrdSpellInput[]): SrdSeedSource & { load: jest.Mock } {
  return { version, load: jest.fn(() => spells) };
}

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});

afterEach(() => {
  db.close();
});

const count = async (table: string, where = '1'): Promise<number> =>
  (await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, []))?.n ?? -1;

describe('seedSrdSpells (stub data)', () => {
  it('seeds on the first start and records the data version', async () => {
    const src = source('v1', [spell('alpha'), spell('beta')]);
    expect(await getAppMeta(db, META_KEYS.srdSpellsVersion)).toBeNull();

    const result = await seedSrdSpells(db, src);

    expect(result).toEqual({ status: 'seeded', version: 'v1', inserted: 2, updated: 0 });
    expect(await count('spells', "source = 'srd'")).toBe(2);
    expect(await count('spell_translations')).toBe(4);
    expect(await getAppMeta(db, META_KEYS.srdSpellsVersion)).toBe('v1');
  });

  it('does nothing on a restart with the same version: data is neither loaded nor written', async () => {
    const src = source('v1', [spell('alpha')]);
    await seedSrdSpells(db, src);
    await db.runAsync("UPDATE spells SET updated_at = '2000-01-01T00:00:00.000Z' WHERE slug = 'alpha'", []);
    src.load.mockClear();

    const again = await seedSrdSpells(db, src);

    expect(again).toEqual({ status: 'up-to-date', version: 'v1', inserted: 0, updated: 0 });
    expect(src.load).not.toHaveBeenCalled();
    const row = await db.getFirstAsync<{ updated_at: string }>("SELECT updated_at FROM spells WHERE slug = 'alpha'", []);
    expect(row?.updated_at).toBe('2000-01-01T00:00:00.000Z');
  });

  it('applies a new data version in place, keeping ids, user spells and character spells', async () => {
    await seedSrdSpells(db, source('v1', [spell('alpha'), spell('beta')]));
    const alphaBefore = await getSpellBySlug(db, 'alpha', 'en');
    const hero = await createCharacter(db, { name: 'Hero', classes: [{ classId: 'wizard', level: 3 }] });
    await addCharacterSpell(db, hero.id, { spellId: alphaBefore!.id, status: 'known', sourceClass: 'wizard' });
    const customId = await createCustomSpell(db, {
      level: 2,
      school: 'illusion',
      ritual: false,
      concentration: false,
      components: { verbal: true, somatic: false, material: false },
      classes: ['bard'],
      translations: { fr: { name: 'Sort maison', castingTime: 'Action', range: '9 m', material: null, duration: 'Instantanée', description: 'À moi.', higherLevels: null } },
    });
    const importedId = await createImportedSpell(db, {
      level: 3,
      school: 'necromancy',
      ritual: false,
      concentration: false,
      components: { verbal: true, somatic: true, material: false },
      classes: ['cleric'],
      edition: '2014',
      sourceUrl: 'https://example.org/spell',
      translations: { en: { name: 'Imported', castingTime: 'Action', range: '30 feet', material: null, duration: 'Instantaneous', description: 'From elsewhere.', higherLevels: null } },
    });
    const userRowsBefore = await db.getAllAsync('SELECT * FROM spells WHERE source <> ? ORDER BY id', ['srd']);
    const userTextBefore = await db.getAllAsync(
      'SELECT * FROM spell_translations WHERE spell_id IN (?, ?) ORDER BY spell_id, locale',
      [customId, importedId],
    );

    const v2 = source('v2', [
      spell('alpha', { level: 2, classes: ['wizard', 'sorcerer'] }, 'Alpha corrected'),
      spell('beta'),
      spell('gamma'),
    ]);
    const result = await seedSrdSpells(db, v2);

    expect(result).toEqual({ status: 'seeded', version: 'v2', inserted: 1, updated: 2 });
    expect(await getAppMeta(db, META_KEYS.srdSpellsVersion)).toBe('v2');
    const alphaAfter = await getSpellBySlug(db, 'alpha', 'en');
    expect(alphaAfter).toMatchObject({ id: alphaBefore!.id, level: 2, name: 'Alpha corrected', classes: ['sorcerer', 'wizard'] });
    expect(await count('spells', "source = 'srd'")).toBe(3);
    expect(await count('character_spells', `spell_id = ${alphaBefore!.id}`)).toBe(1);
    expect(await db.getAllAsync('SELECT * FROM spells WHERE source <> ? ORDER BY id', ['srd'])).toEqual(userRowsBefore);
    expect(
      await db.getAllAsync('SELECT * FROM spell_translations WHERE spell_id IN (?, ?) ORDER BY spell_id, locale', [customId, importedId]),
    ).toEqual(userTextBefore);
    expect(await listSpells(db, { locale: 'fr', source: 'custom' })).toHaveLength(1);
  });

  it('records the version only after the data was written, so a failed seed is retried', async () => {
    await seedSrdSpells(db, source('v1', [spell('alpha')]));
    const broken = source('v2', [spell('Not A Slug')]);

    await expect(seedSrdSpells(db, broken)).rejects.toThrow(/Invalid slug/);

    expect(await getAppMeta(db, META_KEYS.srdSpellsVersion)).toBe('v1');
    expect(await count('spells')).toBe(1);
    expect(await seedSrdSpells(db, source('v2', [spell('alpha')]))).toMatchObject({ status: 'seeded', version: 'v2' });
  });
});


describe('seedSrdSpells (embedded SRD data)', () => {
  it('inserts the 339 spells of 2024 and the 319 of 2014 in both languages through initDatabase, then leaves them alone', async () => {
    const fresh = new NodeSqliteDatabase();
    try {
      await initDatabase(fresh);
      const y2024 = await listSpells(fresh, { locale: 'en', source: 'srd', edition: '2024' });
      const y2014 = await listSpells(fresh, { locale: 'en', source: 'srd', edition: '2014' });
      expect(y2024).toHaveLength(SRD_SPELL_COUNT);
      expect(y2014).toHaveLength(SRD51_SPELL_COUNT);
      expect([SRD_SPELL_COUNT, SRD51_SPELL_COUNT]).toEqual([339, 319]);
      expect(y2014.every((s) => s.slug.startsWith('srd51-'))).toBe(true);
      expect(y2024.some((s) => s.slug.startsWith('srd51-'))).toBe(false);
      const translations = await fresh.getFirstAsync<{ en: number; fr: number }>(
        "SELECT SUM(locale = 'en') AS en, SUM(locale = 'fr') AS fr FROM spell_translations",
        [],
      );
      expect(translations).toEqual({ en: 658, fr: 658 });
      expect(await getAppMeta(fresh, META_KEYS.srdSpellsVersion)).toBe(SRD_SPELLS_VERSION);
      expect(await getAppMeta(fresh, META_KEYS.srd51SpellsVersion)).toBe(SRD51_SPELLS_VERSION);

      const fr = await getSpellBySlug(fresh, 'magic-missile', 'fr');
      expect(fr).toMatchObject({ name: 'Projectile magique', level: 1, school: 'evocation', locale: 'fr', edition: '2024' });
      const en = await getSpellBySlug(fresh, 'magic-missile', 'en');
      expect(en).toMatchObject({ name: 'Magic Missile', classes: ['sorcerer', 'wizard'] });
      const old = await getSpellBySlug(fresh, 'srd51-magic-missile', 'fr');
      expect(old).toMatchObject({ name: 'Projectile magique', level: 1, edition: '2014', source: 'srd', locale: 'fr' });
      // Same spell, own text: the 2014 one is not a copy of the 2024 one.
      expect((await getSpellBySlug(fresh, 'srd51-magic-missile', 'en'))?.castingTime).toBe('1 action');
      expect(en?.castingTime).toBe('Action');

      expect(await seedEmbeddedSrdSpells(fresh)).toMatchObject({
        srd: { status: 'up-to-date' },
        srd51: { status: 'up-to-date' },
      });
    } finally {
      fresh.close();
    }
  });

  it('is accepted by the SRD repository validation (schools, classes, slugs, editions)', async () => {
    const all = loadSrdSpells();
    expect(all).toHaveLength(339);
    const result = await seedSrdSpells(db, { version: 'check', load: () => all });
    expect(result).toMatchObject({ status: 'seeded', inserted: 339, updated: 0 });
    const all51 = loadSrd51Spells();
    expect(all51).toHaveLength(319);
    expect(all51.every((s) => s.edition === '2014')).toBe(true);
    const result51 = await seedSrdSpells(db, { version: 'check51', key: 'check51_key', load: () => all51 });
    expect(result51).toMatchObject({ status: 'seeded', inserted: 319, updated: 0 });
    expect(await getAppMeta(db, 'check51_key')).toBe('check51');
  });

  it('links the editions of a spell by its slug, in both directions, and finds no link where there is none', async () => {
    await seedSrdSpells(db, { version: 'a', load: () => loadSrdSpells() });
    await seedSrdSpells(db, EMBEDDED_SRD51_SOURCE);
    const fireball = await getSpellBySlug(db, 'fireball', 'en');
    const old = await getSpellBySlug(db, 'srd51-fireball', 'en');
    expect(await findSrdCounterpart(db, 'fireball')).toEqual({ id: old!.id, slug: 'srd51-fireball', edition: '2014' });
    expect(await findSrdCounterpart(db, 'srd51-fireball')).toEqual({ id: fireball!.id, slug: 'fireball', edition: '2024' });
    // 2014 only (Branding Smite, Feeblemind) and 2024 only (22 spells, e.g. Starry Wisp).
    expect(await findSrdCounterpart(db, 'srd51-feeblemind')).toBeNull();
    expect(await findSrdCounterpart(db, 'srd51-branding-smite')).toBeNull();
    expect(await findSrdCounterpart(db, 'starry-wisp')).toBeNull();
    expect(await findSrdCounterpart(db, 'imported-2014-fireball')).toBeNull();
    const rows = await db.getFirstAsync<{ both: number; only2014: number; only2024: number }>(
      `SELECT
         SUM(edition = '2014' AND EXISTS (SELECT 1 FROM spells o WHERE o.slug = substr(s.slug, 7))) AS both,
         SUM(edition = '2014' AND NOT EXISTS (SELECT 1 FROM spells o WHERE o.slug = substr(s.slug, 7))) AS only2014,
         SUM(edition = '2024' AND NOT EXISTS (SELECT 1 FROM spells o WHERE o.slug = 'srd51-' || s.slug)) AS only2024
       FROM spells s WHERE source = 'srd'`,
      [],
    );
    expect(rows).toEqual({ both: 317, only2014: 2, only2024: 22 });
  });
});

describe('seedSrdSpells (2014 source with its own version key)', () => {
  const edition2014 = (slug: string, extra: Partial<SrdSpellInput> = {}, name = slug) =>
    spell(`srd51-${slug}`, { edition: '2014', ...extra }, name);
  const source51 = (version: string, spells: SrdSpellInput[]): SrdSeedSource & { load: jest.Mock } => ({
    version,
    key: META_KEYS.srd51SpellsVersion,
    load: jest.fn(() => spells),
  });

  it('takes the edition from the data, on the first start, and records its own key', async () => {
    const src = source51('p1', [edition2014('alpha'), edition2014('beta')]);
    expect(await getAppMeta(db, META_KEYS.srd51SpellsVersion)).toBeNull();
    expect(await seedSrdSpells(db, src)).toEqual({ status: 'seeded', version: 'p1', inserted: 2, updated: 0 });
    expect(await count('spells', "source = 'srd' AND edition = '2014'")).toBe(2);
    expect(await getAppMeta(db, META_KEYS.srd51SpellsVersion)).toBe('p1');
    expect(await getAppMeta(db, META_KEYS.srdSpellsVersion)).toBeNull();
  });

  it('does nothing on a restart with the same version and never loads the data', async () => {
    const src = source51('p1', [edition2014('alpha')]);
    await seedSrdSpells(db, src);
    src.load.mockClear();
    expect(await seedSrdSpells(db, src)).toEqual({ status: 'up-to-date', version: 'p1', inserted: 0, updated: 0 });
    expect(src.load).not.toHaveBeenCalled();
  });

  it('applies a new version in place without touching the 2024 spells, whose version it does not read', async () => {
    const s2024 = source('v1', [spell('alpha', {}, 'Alpha 2024')]);
    await seedSrdSpells(db, s2024);
    await seedSrdSpells(db, source51('p1', [edition2014('alpha', {}, 'Alpha 2014')]));
    const before2024 = await getSpellBySlug(db, 'alpha', 'en');
    const before2014 = await getSpellBySlug(db, 'srd51-alpha', 'en');
    s2024.load.mockClear();

    const result = await seedSrdSpells(
      db,
      source51('p2', [edition2014('alpha', { level: 3 }, 'Alpha 2014 corrected'), edition2014('beta')]),
    );

    expect(result).toEqual({ status: 'seeded', version: 'p2', inserted: 1, updated: 1 });
    expect(await getSpellBySlug(db, 'srd51-alpha', 'en')).toMatchObject({
      id: before2014!.id,
      level: 3,
      name: 'Alpha 2014 corrected',
      edition: '2014',
    });
    expect(await getSpellBySlug(db, 'alpha', 'en')).toEqual(before2024);
    expect(await getAppMeta(db, META_KEYS.srdSpellsVersion)).toBe('v1');
    // A 2024 data version change leaves the 2014 spells alone as well.
    expect(await seedSrdSpells(db, source('v2', [spell('alpha', {}, 'Alpha 2024 b')]))).toMatchObject({ status: 'seeded' });
    expect(await getSpellBySlug(db, 'srd51-alpha', 'en')).toMatchObject({ name: 'Alpha 2014 corrected' });
    expect(await getAppMeta(db, META_KEYS.srd51SpellsVersion)).toBe('p2');
  });

  it('lives next to custom and imported spells, characters and their spells, without touching them', async () => {
    await seedSrdSpells(db, source('v1', [spell('fireball')]));
    const fireball = await getSpellBySlug(db, 'fireball', 'en');
    const hero = await createCharacter(db, { name: 'Hero', classes: [{ classId: 'wizard', level: 5 }] });
    await addCharacterSpell(db, hero.id, { spellId: fireball!.id, status: 'prepared', sourceClass: 'wizard' });
    const text = (name: string) => ({
      name,
      castingTime: '1 action',
      range: '150 feet',
      material: null,
      duration: 'Instantaneous',
      description: 'Elsewhere.',
      higherLevels: null,
    });
    const customId = await createCustomSpell(db, {
      level: 3,
      school: 'evocation',
      ritual: false,
      concentration: false,
      components: { verbal: true, somatic: true, material: false },
      classes: ['wizard'],
      translations: { en: text('My Fireball') },
    });
    const importedId = await createImportedSpell(db, {
      level: 3,
      school: 'evocation',
      ritual: false,
      concentration: false,
      components: { verbal: true, somatic: true, material: false },
      classes: ['wizard'],
      edition: '2014',
      sourceUrl: 'https://example.org/fireball',
      translations: { en: text('Fireball (imported)') },
    });
    const userRows = await db.getAllAsync('SELECT * FROM spells WHERE source <> ? ORDER BY id', ['srd']);
    const userText = await db.getAllAsync(
      'SELECT * FROM spell_translations WHERE spell_id IN (?, ?) ORDER BY spell_id, locale',
      [customId, importedId],
    );
    const sheet = await db.getAllAsync('SELECT * FROM character_spells', []);

    await seedSrdSpells(db, source51('p1', [edition2014('fireball', { level: 3 }, 'Fireball 2014')]));
    await seedSrdSpells(db, source51('p2', [edition2014('fireball', { level: 3 }, 'Fireball 2014 b')]));

    expect(await db.getAllAsync('SELECT * FROM spells WHERE source <> ? ORDER BY id', ['srd'])).toEqual(userRows);
    expect(
      await db.getAllAsync('SELECT * FROM spell_translations WHERE spell_id IN (?, ?) ORDER BY spell_id, locale', [customId, importedId]),
    ).toEqual(userText);
    expect(await db.getAllAsync('SELECT * FROM character_spells', [])).toEqual(sheet);
    expect(await count('spells', "source = 'srd'")).toBe(2);
    expect(await listSpells(db, { locale: 'en', edition: '2014' })).toHaveLength(2);
  });

  it('refuses an edition that does not fit the slug, and keeps the previous version recorded', async () => {
    await seedSrdSpells(db, source51('p1', [edition2014('alpha')]));
    await expect(seedSrdSpells(db, source51('p2', [spell('srd51-alpha', {})]))).rejects.toThrow(/does not fit edition 2024/);
    await expect(seedSrdSpells(db, source51('p2', [spell('alpha', { edition: '2014' })]))).rejects.toThrow(
      /does not fit edition 2014/,
    );
    await expect(seedSrdSpells(db, source51('p2', [spell('alpha', { edition: '2010' as never })]))).rejects.toThrow(
      /Invalid edition/,
    );
    expect(await getAppMeta(db, META_KEYS.srd51SpellsVersion)).toBe('p1');
    expect(await count('spells')).toBe(1);
  });

  it('lets the app start when the 2014 seed fails, logs it, and retries at the next start', async () => {
    const src2024 = source('s1', [spell('alpha')]);
    const src2024Meta = { ...src2024, key: META_KEYS.srdSpellsVersion };
    const bad = source51('p1', [spell('alpha', { edition: '2014' })]); // slug without srd51- prefix: refused
    const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const result = await seedEmbeddedSrdSpells(db, { srd: src2024Meta, srd51: bad });
      expect(result.srd).toMatchObject({ status: 'seeded' });
      expect(result.srd51).toMatchObject({ status: 'failed' });
      expect(logged).toHaveBeenCalledTimes(1);
      // The 2024 data is in, the 2014 version is not recorded.
      expect(await count('spells', "edition = '2024'")).toBe(1);
      expect(await getAppMeta(db, META_KEYS.srd51SpellsVersion)).toBeNull();

      const good = source51('p1', [edition2014('alpha')]);
      const retry = await seedEmbeddedSrdSpells(db, { srd: src2024Meta, srd51: good });
      expect(retry.srd).toMatchObject({ status: 'up-to-date' });
      expect(retry.srd51).toMatchObject({ status: 'seeded', inserted: 1 });
      expect(await getAppMeta(db, META_KEYS.srd51SpellsVersion)).toBe('p1');
    } finally {
      logged.mockRestore();
    }
  });
});
