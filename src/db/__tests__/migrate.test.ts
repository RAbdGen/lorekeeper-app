import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { DataError } from '../errors';
import { getSchemaVersion, latestSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS, type Migration } from '../migrations';

let db: NodeSqliteDatabase;

beforeEach(() => {
  db = new NodeSqliteDatabase();
});

afterEach(() => {
  db.close();
});

async function tableNames(): Promise<string[]> {
  const rows = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    [],
  );
  return rows.map((r) => r.name);
}

describe('migrateDatabase', () => {
  it('upgrades a v1 database to v2 without touching its data', async () => {
    await migrateDatabase(db, MIGRATIONS.slice(0, 1));
    expect(await getSchemaVersion(db)).toBe(1);
    const c = await db.runAsync("INSERT INTO characters (name) VALUES ('Old hero')", []);
    await db.runAsync("INSERT INTO spells (slug, level, school, source, edition) VALUES ('old-spell', 1, 'evocation', 'srd', '2024')", []);
    const s = await db.getFirstAsync<{ id: number }>("SELECT id FROM spells WHERE slug = 'old-spell'", []);
    await db.runAsync("INSERT INTO character_spells (character_id, spell_id, status) VALUES (?, ?, 'known')", [
      c.lastInsertRowId,
      s!.id,
    ]);

    expect(await migrateDatabase(db)).toBe(latestSchemaVersion());
    expect(await tableNames()).toContain('app_meta');
    const hero = await db.getFirstAsync<{ name: string }>('SELECT name FROM characters', []);
    expect(hero?.name).toBe('Old hero');
    const known = await db.getAllAsync('SELECT * FROM character_spells', []);
    expect(known).toHaveLength(1);
  });

  it('creates the latest schema on an empty database', async () => {
    expect(await getSchemaVersion(db)).toBe(0);
    expect(await migrateDatabase(db)).toBe(latestSchemaVersion());
    expect(await getSchemaVersion(db)).toBe(12);
    expect(await tableNames()).toEqual([
      'app_meta',
      'character_attacks',
      'character_classes',
      'character_drafts',
      'character_features',
      'character_original_texts',
      'character_proficiencies',
      'character_resources',
      'character_saving_throws',
      'character_skills',
      'character_spell_slot_overrides',
      'character_spell_slots',
      'character_spells',
      'characters',
      'custom_classes',
      'custom_origins',
      'spell_classes',
      'spell_translations',
      'spells',
    ]);
  });

  it('is idempotent', async () => {
    await migrateDatabase(db);
    await db.runAsync("INSERT INTO characters (name) VALUES ('Kept')", []);
    expect(await migrateDatabase(db)).toBe(latestSchemaVersion());
    const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM characters', []);
    expect(row?.n).toBe(1);
  });

  it('enables foreign keys on the connection', async () => {
    await migrateDatabase(db);
    const row = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys', []);
    expect(row?.foreign_keys).toBe(1);
    await expect(
      db.runAsync('INSERT INTO character_classes (character_id, class, level) VALUES (999, ?, 1)', [
        'wizard',
      ]),
    ).rejects.toThrow(/FOREIGN KEY/);
  });

  it('refuses a database written by a newer app version', async () => {
    await db.execAsync('PRAGMA user_version = 99');
    await expect(migrateDatabase(db)).rejects.toMatchObject({ code: 'schema_too_new' });
    expect(await getSchemaVersion(db)).toBe(99);
  });

  it('rolls back a failing migration, keeping data and version', async () => {
    await migrateDatabase(db);
    await db.runAsync("INSERT INTO characters (name) VALUES ('Survivor')", []);
    const before = latestSchemaVersion();
    const broken: Migration = {
      version: before + 1,
      name: 'broken',
      async up(d) {
        await d.execAsync('ALTER TABLE characters ADD COLUMN broken_column INTEGER NOT NULL DEFAULT 0');
        await d.execAsync('DROP TABLE characters');
        throw new Error('boom');
      },
    };
    await expect(migrateDatabase(db, [...MIGRATIONS, broken])).rejects.toThrow('boom');
    expect(await getSchemaVersion(db)).toBe(before);
    const rows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM characters', []);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('Survivor');
    expect(rows[0]).not.toHaveProperty('broken_column');
  });

  it('supports table rebuilds with foreign keys disabled, then re-enables them', async () => {
    await migrateDatabase(db);
    const run = await db.runAsync("INSERT INTO characters (name, notes) VALUES ('Rebuilt', 'n')", []);
    await db.runAsync('INSERT INTO character_classes (character_id, class, level) VALUES (?, ?, 3)', [
      run.lastInsertRowId,
      'cleric',
    ]);
    const rebuild: Migration = {
      version: latestSchemaVersion() + 1,
      name: 'rebuild characters',
      disableForeignKeys: true,
      async up(d) {
        // Copy of v1 `characters` + one column, as the SQLite 12-step procedure, including its triggers
        // step: the triggers on `characters` and those that read it (v6) are saved, dropped and recreated.
        const ddl = await d.getFirstAsync<{ sql: string }>(
          "SELECT sql FROM sqlite_schema WHERE name = 'characters'",
          [],
        );
        const triggers = await d.getAllAsync<{ name: string; sql: string }>(
          "SELECT name, sql FROM sqlite_schema WHERE type = 'trigger' AND (tbl_name = 'characters' OR sql LIKE '%characters%')",
          [],
        );
        for (const trigger of triggers) await d.execAsync(`DROP TRIGGER ${trigger.name}`);
        await d.execAsync(
          `${ddl!.sql
            .replace('CREATE TABLE characters', 'CREATE TABLE characters_new')
            .replace(/\)\s*$/, ', rebuilt_column INTEGER NOT NULL DEFAULT 0)')};
           INSERT INTO characters_new SELECT *, 0 FROM characters;
           DROP TABLE characters;
           ALTER TABLE characters_new RENAME TO characters;`,
        );
        for (const trigger of triggers) await d.execAsync(trigger.sql);
      },
    };
    const triggersBefore = await db.getAllAsync("SELECT name, tbl_name, sql FROM sqlite_schema WHERE type = 'trigger' ORDER BY name", []);
    expect(await migrateDatabase(db, [...MIGRATIONS, rebuild])).toBe(latestSchemaVersion() + 1);
    expect(await db.getAllAsync("SELECT name, tbl_name, sql FROM sqlite_schema WHERE type = 'trigger' ORDER BY name", [])).toEqual(
      triggersBefore,
    );
    const classes = await db.getAllAsync('SELECT * FROM character_classes', []);
    expect(classes).toHaveLength(1);
    const fk = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys', []);
    expect(fk?.foreign_keys).toBe(1);
  });

  it('rejects a misnumbered migration list', async () => {
    const gap: Migration = { version: latestSchemaVersion() + 2, name: 'gap', up: async () => {} };
    await expect(migrateDatabase(db, [...MIGRATIONS, gap])).rejects.toBeInstanceOf(DataError);
    expect(await getSchemaVersion(db)).toBe(0);
  });
});
