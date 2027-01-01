import { dump, emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import type { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { getCharacter, listCharacters } from '../characters';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = await emptyBackupDb(7);
});

afterEach(() => db.close());

const rows = (sql: string) => db.getAllAsync<Record<string, unknown>>(sql, []);
const schema = () => rows("SELECT type, name, sql FROM sqlite_schema WHERE name NOT LIKE '%character_resources%' ORDER BY type, name");

/** Every row of every table, the new one excepted. */
const content = async () => {
  const all = JSON.parse(await dump(db)) as unknown[];
  const at = all.indexOf('character_resources');
  return at === -1 ? all : [...all.slice(0, at), ...all.slice(at + 2)];
};

describe('migration v8 (class resources)', () => {
  it('keeps every row and every object of a populated v7 database', async () => {
    const { hero, other } = await fillBackupDb(db);
    expect(await getSchemaVersion(db)).toBe(7);
    const before = { content: await content(), schema: await schema(), list: await listCharacters(db), hero: await getCharacter(db, hero) };

    await migrateDatabase(db, MIGRATIONS.slice(0, 8));

    expect(await getSchemaVersion(db)).toBe(8);
    expect(await content()).toEqual(before.content);
    expect(await schema()).toEqual(before.schema);
    expect(await listCharacters(db)).toEqual(before.list);
    expect(await getCharacter(db, hero)).toEqual(before.hero);
    expect((await getCharacter(db, other))?.speciesOptionRef).toBe('srd:2014:elf/high-elf');
    expect(await rows('SELECT * FROM character_resources')).toEqual([]);
    expect(await rows('PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    expect(await rows('PRAGMA foreign_key_check')).toEqual([]);
  });

  it('checks the columns and follows its character', async () => {
    await migrateDatabase(db);
    const { hero } = await fillBackupDb(db);
    await expect(db.runAsync("INSERT INTO character_resources (character_id, resource_id, used) VALUES (?, 'rage', -1)", [hero])).rejects.toThrow(/CHECK/);
    await expect(db.runAsync("INSERT INTO character_resources (character_id, resource_id, used) VALUES (?, '', 1)", [hero])).rejects.toThrow(/CHECK/);
    await expect(db.runAsync("INSERT INTO character_resources (character_id, resource_id, used) VALUES (?, 'rage', 1)", [hero])).rejects.toThrow(/UNIQUE|PRIMARY/);
    await expect(db.runAsync("INSERT INTO character_resources (character_id, resource_id, used) VALUES (9999, 'rage', 1)", [])).rejects.toThrow(/FOREIGN/);
    await db.runAsync('PRAGMA foreign_keys = ON', []);
    await db.runAsync('DELETE FROM characters WHERE id = ?', [hero]);
    expect(await rows(`SELECT * FROM character_resources WHERE character_id = ${hero}`)).toEqual([]);
  });
});
