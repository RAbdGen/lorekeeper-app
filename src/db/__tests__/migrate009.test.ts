import { emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import type { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { duplicateCharacter, getCharacter, listCharacters, setFeaturePinned, updateCharacter } from '../characters';
import { createCustomOrigin, listCustomOrigins, updateCustomOrigin, type CustomFeature } from '../customOrigins';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

let db: NodeSqliteDatabase;
afterEach(() => db.close());

const rows = (sql: string) => db.getAllAsync<Record<string, unknown>>(sql, []);
const feature = (id: string, level: number): CustomFeature => ({ id, level, name: { fr: `Capacité ${id}`, en: '' }, description: { fr: '', en: '' } });

describe('migration v9 (features)', () => {
  it('keeps every character and option of a populated v8 database', async () => {
    db = await emptyBackupDb(8);
    const { hero } = await fillBackupDb(db);
    const triggers = await rows("SELECT name, sql FROM sqlite_schema WHERE type = 'trigger' ORDER BY name");
    const before = { list: await listCharacters(db), hero: await getCharacter(db, hero), options: await listCustomOrigins(db) };

    await migrateDatabase(db, MIGRATIONS.slice(0, 9));

    expect(await getSchemaVersion(db)).toBe(9);
    expect(await listCharacters(db)).toEqual(before.list);
    expect(await getCharacter(db, hero)).toEqual(before.hero);
    expect(await listCustomOrigins(db)).toEqual(before.options);
    expect(await rows("SELECT name, sql FROM sqlite_schema WHERE type = 'trigger' ORDER BY name")).toEqual(triggers);
    expect(await rows('PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    expect(await rows('PRAGMA foreign_key_check')).toEqual([]);
  });
});

describe('features of an option', () => {
  beforeEach(async () => {
    db = await emptyBackupDb();
  });

  it('are kept by level, and replaced as a whole', async () => {
    const option = await createCustomOrigin(db, { kind: 'subclass', classId: 'monk', name: { fr: 'Voie' }, features: [feature('b', 6), feature('a', 3)] });
    expect(option.features.map((f) => [f.id, f.level])).toEqual([['a', 3], ['b', 6]]);
    expect((await updateCustomOrigin(db, option.id, { name: { fr: 'Autre' } })).features).toHaveLength(2);
    expect((await updateCustomOrigin(db, option.id, { features: [] })).features).toEqual([]);
  });

  it('refuses a bad level, a nameless one, twins, and skills outside a background', async () => {
    const make = (features: CustomFeature[]) => createCustomOrigin(db, { kind: 'species', name: { en: 'X' }, features });
    await expect(make([feature('a', 21)])).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(make([{ ...feature('a', 1), name: { fr: ' ', en: '' } }])).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(make([feature('a', 1), feature('a', 2)])).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(createCustomOrigin(db, { kind: 'species', name: { en: 'X' }, skills: ['arcana'] })).rejects.toMatchObject({ code: 'invalid_input' });
    expect(await listCustomOrigins(db)).toEqual([]);
    expect((await createCustomOrigin(db, { kind: 'background', name: { en: 'X' }, skills: ['arcana'] })).skills).toEqual(['arcana']);
  });
});

describe('pinned features and costs', () => {
  it('pins both kinds, survives an edit of the sheet and follows a copy', async () => {
    db = await emptyBackupDb();
    const { hero } = await fillBackupDb(db);
    const before = (await getCharacter(db, hero))!;
    expect(before.pinnedFeatures).toHaveLength(2);
    const [trait, plain] = before.features;
    expect(plain).toMatchObject({ pinned: true, cost: { resource: 'sorcery_points', amount: 2 } });
    await setFeaturePinned(db, hero, trait.id, true);
    await setFeaturePinned(db, hero, 'class:wizard#arcane-recovery', false);
    // The form knows nothing of the pins.
    await updateCharacter(db, hero, { features: [{ id: trait.id, name: 'Trait', maxUses: 3 }, { id: plain.id, name: 'Plain', cost: null }] });
    const after = (await getCharacter(db, hero))!;
    expect(after.features.map((f) => [f.pinned, f.cost])).toEqual([[true, null], [true, null]]);
    expect(after.pinnedFeatures).toHaveLength(1);
    const copy = await duplicateCharacter(db, hero, { name: 'Copy', levelChanges: {}, locale: 'en' });
    expect(copy.pinnedFeatures).toEqual(after.pinnedFeatures);
    expect(copy.features.every((f) => f.pinned)).toBe(true);
    await expect(setFeaturePinned(db, hero, 'nonsense', true)).rejects.toMatchObject({ code: 'invalid_input' });
  });
});
