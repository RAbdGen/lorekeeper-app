import { dump, emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import type { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { getCharacter, listCharacters } from '../characters';
import { createCharacterDraft } from '../characterDrafts';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = await emptyBackupDb(6);
});

afterEach(() => db.close());

const rows = (sql: string) => db.getAllAsync<Record<string, unknown>>(sql, []);
const schema = () =>
  rows("SELECT type, name, sql FROM sqlite_schema WHERE name NOT LIKE '%character_drafts%' ORDER BY type, name");

/** Every row of every table, the new one and SQLite's own excepted. */
const content = async () => {
  const all = JSON.parse(await dump(db)) as unknown[];
  const at = all.indexOf('character_drafts');
  return at === -1 ? all : [...all.slice(0, at), ...all.slice(at + 2)];
};

describe('migration v7 (character drafts)', () => {
  it('keeps every row and every object of a populated v6 database', async () => {
    const { hero, other } = await fillBackupDb(db);
    expect(await getSchemaVersion(db)).toBe(6);
    const before = { content: await content(), schema: await schema(), list: await listCharacters(db), hero: await getCharacter(db, hero) };
    // The fixture fills every table of the user's data.
    expect((await rows('SELECT COUNT(*) AS n FROM character_original_texts'))[0].n).toBeGreaterThan(0);

    expect(await migrateDatabase(db, MIGRATIONS.slice(0, 7))).toBe(7);

    expect(await getSchemaVersion(db)).toBe(7);
    expect(await content()).toEqual(before.content);
    expect(await schema()).toEqual(before.schema);
    expect(await listCharacters(db)).toEqual(before.list);
    expect(await getCharacter(db, hero)).toEqual(before.hero);
    expect((await getCharacter(db, other))?.speciesOptionRef).toBe('srd:2014:elf/high-elf');
    expect(await rows('SELECT * FROM character_drafts')).toEqual([]);
    expect(await rows('PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    expect(await rows('PRAGMA foreign_key_check')).toEqual([]);
  });

  it('checks the columns, and leaves the JSON alone', async () => {
    await migrateDatabase(db);
    const insert = (mode: string, edition: string, step: string, version: number, json: string | null) =>
      db.runAsync('INSERT INTO character_drafts (mode, edition, step, draft_version, json) VALUES (?, ?, ?, ?, ?)', [
        mode,
        edition,
        step,
        version,
        json,
      ]);
    await insert('guided', '2024', 'species', 1, '{"half');
    await expect(insert('other', '2024', 'species', 1, '{}')).rejects.toThrow(/CHECK/);
    await expect(insert('guided', '2020', 'species', 1, '{}')).rejects.toThrow(/CHECK/);
    await expect(insert('guided', '2024', '', 1, '{}')).rejects.toThrow(/CHECK/);
    await expect(insert('guided', '2024', 'species', 0, '{}')).rejects.toThrow(/CHECK/);
    await expect(insert('guided', '2024', 'species', 1, null)).rejects.toThrow(/NOT NULL/);
    expect(await rows('SELECT json FROM character_drafts')).toEqual([{ json: '{"half' }]);
  });

  it('never gives the id of a deleted draft to another one', async () => {
    await migrateDatabase(db);
    const draft = { mode: 'guided', edition: '2024', step: 'species', draftVersion: 1, json: '{}' } as const;
    const first = await createCharacterDraft(db, draft);
    await db.runAsync('DELETE FROM character_drafts', []);
    expect(await createCharacterDraft(db, draft)).toBeGreaterThan(first);
  });
});
