import { customClassInput, emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import type { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { createCustomClass } from '../customClasses';
import { createCustomOrigin, deleteCustomOrigin, listCustomOrigins } from '../customOrigins';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

let db: NodeSqliteDatabase;
beforeEach(async () => {
  db = await emptyBackupDb(9);
});
afterEach(() => db.close());

const rows = (sql: string) => db.getAllAsync<Record<string, unknown>>(sql, []);

/** Every row of every table. */
async function content(tables: string[]): Promise<Record<string, unknown>> {
  return Object.fromEntries(await Promise.all(tables.map(async (name) => [name, await rows(`SELECT * FROM ${name}`)] as const)));
}

it('keeps every row, trigger, index and the next id of a populated v9 database', async () => {
  await fillBackupDb(db);
  // A deleted option: its id must never come back.
  const gone = await createCustomOrigin(db, { kind: 'background', name: { en: 'Gone' } });
  await deleteCustomOrigin(db, gone.id);
  const tables = (await rows("SELECT name FROM sqlite_schema WHERE type = 'table' AND name <> 'sqlite_sequence'")).map((r) => String(r.name));
  const objects = "SELECT type, name, tbl_name, sql FROM sqlite_schema WHERE type IN ('trigger', 'index') ORDER BY name";
  const before = { content: await content(tables), objects: await rows(objects), sequence: await rows('SELECT * FROM sqlite_sequence ORDER BY name') };

  await migrateDatabase(db, MIGRATIONS.slice(0, 10));

  expect(await getSchemaVersion(db)).toBe(10);
  expect(await content(tables)).toEqual(before.content);
  const after = await rows(objects);
  expect(after).toEqual(expect.arrayContaining(before.objects));
  expect(after.filter((o) => !before.objects.some((b) => b.name === o.name)).every((o) => String(o.name).includes('custom_class'))).toBe(true);
  expect(await rows("SELECT * FROM sqlite_sequence WHERE name <> 'custom_classes' ORDER BY name")).toEqual(before.sequence);
  expect(await rows('PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }]);
  expect(await rows('PRAGMA foreign_key_check')).toEqual([]);
  expect(await rows('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
  expect((await createCustomOrigin(db, { kind: 'background', name: { en: 'Next' } })).id).toBe(gone.id + 1);
});

it('never reuses an id, even when no option is left', async () => {
  const gone = await createCustomOrigin(db, { kind: 'background', name: { en: 'Gone' } });
  await deleteCustomOrigin(db, gone.id);
  await migrateDatabase(db);
  expect(await listCustomOrigins(db)).toEqual([]);
  expect((await createCustomOrigin(db, { kind: 'background', name: { en: 'Next' } })).id).toBe(gone.id + 1);
});

it('leaves a v9 database as it was when it fails', async () => {
  await fillBackupDb(db);
  const before = await rows('SELECT * FROM custom_origins');
  const [last] = MIGRATIONS.slice(9, 10);
  const broken = { ...last, up: async (d: typeof db) => { await last.up(d); throw new Error('boom'); } } as typeof last;
  await expect(migrateDatabase(db, [...MIGRATIONS.slice(0, 9), broken])).rejects.toThrow('boom');
  expect(await getSchemaVersion(db)).toBe(9);
  expect(await rows('SELECT * FROM custom_origins')).toEqual(before);
  expect(await rows("SELECT 1 FROM sqlite_schema WHERE name = 'custom_classes'")).toEqual([]);
});

it('lets a subclass belong to an existing class of the user, and to nothing else', async () => {
  await migrateDatabase(db);
  const cls = await createCustomClass(db, customClassInput());
  const insert = (classId: string) => db.runAsync("INSERT INTO custom_origins (kind, class_id, name_en) VALUES ('subclass', ?, 'X')", [classId]);
  await insert(cls.classId);
  await insert('monk');
  for (const bad of ['artificer', 'custom-', 'custom-0', 'custom-1x', 'custom-999']) await expect(insert(bad)).rejects.toThrow();
  await expect(db.runAsync('UPDATE custom_classes SET id = 50', [])).rejects.toThrow('immutable');
  await expect(db.runAsync("INSERT OR REPLACE INTO custom_classes (id, name_en, hit_die) VALUES (?, 'X', 8)", [cls.id])).rejects.toThrow('already exists');
});
