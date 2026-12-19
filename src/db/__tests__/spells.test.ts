import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { migrateDatabase } from '../migrate';
import {
  copySpellAsCustom,
  createCustomSpell,
  createImportedSpell,
  deleteUserSpell,
  getSpell,
  getSpellBySlug,
  listSpells,
  removeUserSpellTranslation,
  setUserSpellTranslation,
  slugify,
  updateUserSpell,
  upsertSrdSpells,
  type SpellText,
  type SrdSpellInput,
} from '../spells';

// Placeholder data, not SRD text: the real import is a separate task.
function text(name: string, extra: Partial<SpellText> = {}): SpellText {
  return {
    name,
    castingTime: 'Action',
    range: '60 feet',
    material: null,
    duration: 'Instantaneous',
    description: `${name} description`,
    higherLevels: null,
    ...extra,
  };
}

const ALPHA: SrdSpellInput = {
  slug: 'alpha-bolt',
  level: 1,
  school: 'evocation',
  ritual: false,
  concentration: false,
  components: { verbal: true, somatic: true, material: false },
  classes: ['wizard', 'sorcerer'],
  translations: { en: text('Alpha Bolt') },
};

const BETA: SrdSpellInput = {
  slug: 'beta-ward',
  level: 0,
  school: 'abjuration',
  ritual: true,
  concentration: true,
  components: { verbal: true, somatic: false, material: true },
  classes: ['cleric'],
  translations: { en: text('Beta Ward', { material: 'a bead' }), fr: text('Garde bêta') },
};

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});

afterEach(() => db.close());

describe('upsertSrdSpells', () => {
  it('inserts spells with classes and translations', async () => {
    expect(await upsertSrdSpells(db, [ALPHA, BETA])).toEqual({ inserted: 2, updated: 0 });
    const beta = await getSpellBySlug(db, 'beta-ward', 'en');
    expect(beta).toMatchObject({
      slug: 'beta-ward',
      level: 0,
      school: 'abjuration',
      ritual: true,
      concentration: true,
      components: { verbal: true, somatic: false, material: true },
      classes: ['cleric'],
      source: 'srd',
      edition: '2024',
      baseSpellId: null,
      locale: 'en',
      availableLocales: ['en', 'fr'],
      name: 'Beta Ward',
      material: 'a bead',
    });
  });

  it('is idempotent by slug', async () => {
    await upsertSrdSpells(db, [ALPHA, BETA]);
    expect(await upsertSrdSpells(db, [ALPHA, BETA])).toEqual({ inserted: 0, updated: 2 });
    const count = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM spells', []);
    expect(count?.n).toBe(2);
    const t = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM spell_translations', []);
    expect(t?.n).toBe(3);
  });

  it('refreshes core data and replaces classes, keeping other locales', async () => {
    await upsertSrdSpells(db, [BETA]);
    await upsertSrdSpells(db, [
      { ...BETA, level: 1, classes: ['druid'], translations: { en: text('Beta Ward v2') } },
    ]);
    const fr = await getSpellBySlug(db, 'beta-ward', 'fr');
    expect(fr).toMatchObject({
      level: 1,
      classes: ['druid'],
      name: 'Garde bêta',
      availableLocales: ['en', 'fr'],
    });
    expect((await getSpellBySlug(db, 'beta-ward', 'en'))?.name).toBe('Beta Ward v2');
  });

  it('validates input before writing anything', async () => {
    await expect(upsertSrdSpells(db, [ALPHA, { ...BETA, level: 10 }])).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(upsertSrdSpells(db, [{ ...ALPHA, slug: 'Bad Slug' }])).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(upsertSrdSpells(db, [{ ...ALPHA, slug: 'custom-x' }])).rejects.toMatchObject({
      code: 'invalid_input',
    });
    expect(await listSpells(db, { locale: 'en' })).toEqual([]);
  });

  it('rolls back the whole batch on a database error', async () => {
    await expect(
      upsertSrdSpells(db, [
        ALPHA,
        { ...BETA, translations: { en: text('X', { castingTime: null as unknown as string }) } },
      ]),
    ).rejects.toThrow();
    expect(await listSpells(db, { locale: 'en' })).toEqual([]);
  });
});

describe('reading with locale fallback', () => {
  beforeEach(async () => {
    await upsertSrdSpells(db, [ALPHA, BETA]);
  });

  it('uses the requested locale when present, else the other one', async () => {
    const fr = await listSpells(db, { locale: 'fr' });
    expect(fr.map((s) => [s.slug, s.locale, s.name])).toEqual([
      ['beta-ward', 'fr', 'Garde bêta'],
      ['alpha-bolt', 'en', 'Alpha Bolt'],
    ]);
  });

  it('filters by level, school, class, source and name in any locale', async () => {
    expect((await listSpells(db, { locale: 'en', level: 1 })).map((s) => s.slug)).toEqual(['alpha-bolt']);
    expect((await listSpells(db, { locale: 'en', school: 'abjuration' })).map((s) => s.slug)).toEqual([
      'beta-ward',
    ]);
    expect((await listSpells(db, { locale: 'en', classId: 'sorcerer' })).map((s) => s.slug)).toEqual([
      'alpha-bolt',
    ]);
    expect(await listSpells(db, { locale: 'en', source: 'custom' })).toEqual([]);
    expect((await listSpells(db, { locale: 'en', search: 'garde' })).map((s) => s.slug)).toEqual([
      'beta-ward',
    ]);
    expect(await listSpells(db, { locale: 'en', search: '%' })).toEqual([]);
  });

  it('list summaries omit the long text', async () => {
    const [first] = await listSpells(db, { locale: 'en' });
    expect(first).not.toHaveProperty('description');
    expect(first).toHaveProperty('castingTime');
  });
});

describe('custom spells', () => {
  beforeEach(async () => {
    await upsertSrdSpells(db, [ALPHA, BETA]);
  });

  it('creates a single-locale homebrew spell', async () => {
    const id = await createCustomSpell(db, {
      level: 2,
      school: 'illusion',
      ritual: false,
      concentration: true,
      components: { verbal: false, somatic: true, material: false },
      classes: ['bard'],
      translations: { fr: text('Mirage épicé') },
    });
    const spell = await getSpell(db, id, 'en');
    expect(spell).toMatchObject({
      slug: 'custom-mirage-epice',
      source: 'custom',
      locale: 'fr',
      availableLocales: ['fr'],
    });
    await expect(createCustomSpell(db, { ...ALPHA, translations: {} })).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  it('copies an SRD spell, links it, and leaves the original untouched', async () => {
    const srd = await getSpellBySlug(db, 'beta-ward', 'en');
    const copyId = await copySpellAsCustom(db, srd!.id);
    await updateUserSpell(db, copyId, { level: 3, classes: ['wizard'] });
    await setUserSpellTranslation(db, copyId, 'en', text('Beta Ward (house rule)'));

    const copy = await getSpell(db, copyId, 'en');
    expect(copy).toMatchObject({
      slug: 'custom-beta-ward',
      source: 'custom',
      baseSpellId: srd!.id,
      level: 3,
      classes: ['wizard'],
      name: 'Beta Ward (house rule)',
      availableLocales: ['en', 'fr'],
    });
    expect(await getSpellBySlug(db, 'beta-ward', 'en')).toEqual(srd);

    // Second copy gets a distinct slug.
    const second = await copySpellAsCustom(db, srd!.id);
    expect((await getSpell(db, second, 'en'))?.slug).toBe('custom-beta-ward-2');
  });

  it('refuses to modify or delete SRD spells', async () => {
    const srd = await getSpellBySlug(db, 'alpha-bolt', 'en');
    await expect(updateUserSpell(db, srd!.id, { level: 9 })).rejects.toMatchObject({ code: 'srd_read_only' });
    await expect(setUserSpellTranslation(db, srd!.id, 'fr', text('X'))).rejects.toMatchObject({
      code: 'srd_read_only',
    });
    await expect(deleteUserSpell(db, srd!.id)).rejects.toMatchObject({ code: 'srd_read_only' });
    await expect(db.runAsync("UPDATE spells SET source = 'custom' WHERE id = ?", [srd!.id])).rejects.toThrow(
      /immutable/,
    );
  });

  it('never overwrites a custom spell from an SRD import', async () => {
    const srd = await getSpellBySlug(db, 'alpha-bolt', 'en');
    const copyId = await copySpellAsCustom(db, srd!.id);
    const copySlug = (await getSpell(db, copyId, 'en'))!.slug;
    await expect(upsertSrdSpells(db, [{ ...ALPHA, slug: copySlug }])).rejects.toMatchObject({
      code: 'invalid_input',
    });
    // The schema itself forbids a user spell without its prefix, or an SRD spell with one.
    await expect(
      db.runAsync(
        "INSERT INTO spells (slug, level, school, source, edition) VALUES ('gamma', 1, 'divination', 'custom', '2024')",
        [],
      ),
    ).rejects.toThrow(/CHECK/);
    await expect(
      db.runAsync(
        "INSERT INTO spells (slug, level, school, source, edition) VALUES ('imported-x', 1, 'divination', 'srd', '2024')",
        [],
      ),
    ).rejects.toThrow(/CHECK/);
    await expect(
      db.runAsync(
        "INSERT INTO spells (slug, level, school, source, edition) VALUES ('delta', 1, 'divination', 'srd', '2014')",
        [],
      ),
    ).rejects.toThrow(/CHECK/);
  });

  it('stores imported spells with their origin, editable like custom ones', async () => {
    const srd = await getSpellBySlug(db, 'alpha-bolt', 'en');
    const id = await createImportedSpell(db, {
      level: 1,
      school: 'evocation',
      ritual: false,
      concentration: false,
      components: { verbal: true, somatic: true, material: false },
      classes: ['wizard'],
      translations: { fr: text('Trait alpha') },
      sourceUrl: 'https://example.org/sorts/trait-alpha',
      slugBase: 'alpha-bolt',
      baseSpellId: srd!.id,
      edition: '2024',
    });
    const imported = await getSpell(db, id, 'en');
    expect(imported).toMatchObject({
      slug: 'imported-2024-alpha-bolt',
      source: 'imported',
      edition: '2024',
      sourceUrl: 'https://example.org/sorts/trait-alpha',
      baseSpellId: srd!.id,
      locale: 'fr',
    });
    expect(imported!.importedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    // Same spell from the 2014 page: a distinct row and slug.
    const again = await createImportedSpell(db, {
      ...imported!,
      translations: { fr: text('Trait alpha (2014)') },
      sourceUrl: 'https://example.org/sorts-2014/trait-alpha',
      slugBase: 'alpha-bolt',
      edition: '2014',
    });
    expect(await getSpell(db, again, 'en')).toMatchObject({
      slug: 'imported-2014-alpha-bolt',
      edition: '2014',
    });
    // Same page imported twice: still a distinct slug.
    const twice = await createImportedSpell(db, {
      ...imported!,
      translations: { en: text('Alpha') },
      sourceUrl: null,
      slugBase: 'alpha-bolt',
      edition: '2014',
    });
    expect((await getSpell(db, twice, 'en'))?.slug).toBe('imported-2014-alpha-bolt-2');
    expect(
      (await listSpells(db, { locale: 'fr', edition: '2014' })).map((s) => s.id).sort((a, b) => a - b),
    ).toEqual([again, twice]);
    expect((await getSpellBySlug(db, 'alpha-bolt', 'en'))?.source).toBe('srd');

    await updateUserSpell(db, id, { level: 2 });
    await setUserSpellTranslation(db, id, 'en', text('Alpha Bolt (imported)'));
    expect(await getSpell(db, id, 'en')).toMatchObject({
      level: 2,
      name: 'Alpha Bolt (imported)',
      source: 'imported',
    });
    const importedIds = (await listSpells(db, { locale: 'en', source: 'imported' })).map((s) => s.id);
    expect(importedIds.sort((a, b) => a - b)).toEqual([id, again, twice]);

    // A copy of an imported spell is custom and inherits its SRD link.
    const copyId = await copySpellAsCustom(db, id);
    expect(await getSpell(db, copyId, 'en')).toMatchObject({
      slug: 'custom-alpha-bolt',
      source: 'custom',
      edition: '2024',
      baseSpellId: srd!.id,
      sourceUrl: null,
      importedAt: null,
    });
    await deleteUserSpell(db, id);
    expect(await getSpell(db, id, 'en')).toBeNull();
  });

  it('keeps at least one translation', async () => {
    const srd = await getSpellBySlug(db, 'beta-ward', 'en');
    const copyId = await copySpellAsCustom(db, srd!.id);
    await removeUserSpellTranslation(db, copyId, 'en');
    expect((await getSpell(db, copyId, 'en'))?.locale).toBe('fr');
    await expect(removeUserSpellTranslation(db, copyId, 'fr')).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  it('deleting the SRD original is not possible, deleting a copy is', async () => {
    const srd = await getSpellBySlug(db, 'beta-ward', 'en');
    const copyId = await copySpellAsCustom(db, srd!.id);
    await deleteUserSpell(db, copyId);
    expect(await getSpell(db, copyId, 'en')).toBeNull();
    const rows = await db.getAllAsync('SELECT * FROM spell_translations WHERE spell_id = ?', [copyId]);
    expect(rows).toEqual([]);
  });
});

describe('slugify', () => {
  it('strips accents and punctuation', () => {
    expect(slugify("Flèche acide de Melf's")).toBe('fleche-acide-de-melf-s');
    expect(slugify('  ')).toBe('');
  });
});
