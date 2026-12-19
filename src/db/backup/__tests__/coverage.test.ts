import { MIGRATIONS, type Migration } from '../../migrations';
import { migrateDatabase } from '../../migrate';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { dump, emptyBackupDb, fillBackupDb } from '../../../test-utils/backupFixture';
import { readBackupData } from '../read';
import { BACKUP_TABLES, EXCLUDED_COLUMNS, EXCLUDED_TABLES } from '../schema';

/** Tables and columns of the real schema that the backup neither copies nor excludes, and the reverse. */
async function gaps(db: NodeSqliteDatabase): Promise<string[]> {
  const found: string[] = [];
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'",
    [],
  );
  const names = tables.map((t) => t.name);
  for (const name of [...Object.keys(BACKUP_TABLES), ...Object.keys(EXCLUDED_TABLES)]) {
    if (!names.includes(name)) found.push(`no such table: ${name}`);
  }
  for (const name of names) {
    if (Object.hasOwn(EXCLUDED_TABLES, name)) continue;
    const spec = BACKUP_TABLES[name];
    if (!spec) {
      found.push(`table not backed up: ${name}`);
      continue;
    }
    const columns = (await db.getAllAsync<{ name: string }>(`PRAGMA table_xinfo(${name})`, [])).map((c) => c.name);
    const excluded = Object.keys(EXCLUDED_COLUMNS)
      .filter((key) => key.startsWith(`${name}.`))
      .map((key) => key.slice(name.length + 1));
    const covered = [...Object.keys(spec.columns), ...spec.links, ...excluded];
    for (const c of columns) if (!covered.includes(c)) found.push(`column not backed up: ${name}.${c}`);
    for (const c of covered) if (!columns.includes(c)) found.push(`no such column: ${name}.${c}`);
    if (new Set(covered).size !== covered.length) found.push(`listed twice in ${name}`);
  }
  return found;
}

describe('backup coverage', () => {
  let db: NodeSqliteDatabase;
  beforeEach(() => {
    db = new NodeSqliteDatabase();
  });
  afterEach(() => db.close());

  it('covers every table and column of the schema, or excludes it with a reason', async () => {
    await migrateDatabase(db);
    expect(await gaps(db)).toEqual([]);
    for (const reason of [...Object.values(EXCLUDED_TABLES), ...Object.values(EXCLUDED_COLUMNS)]) {
      expect(reason.length).toBeGreaterThan(20);
    }
  });

  it('would notice a table or a column added by a future migration', async () => {
    const future: Migration = {
      version: MIGRATIONS.length + 1,
      name: 'future',
      async up(d) {
        await d.execAsync('CREATE TABLE character_items (id INTEGER PRIMARY KEY, character_id INTEGER, name TEXT)');
        await d.execAsync("ALTER TABLE characters ADD COLUMN theme TEXT NOT NULL DEFAULT ''");
        await d.execAsync("ALTER TABLE spell_translations ADD COLUMN dice TEXT");
      },
    };
    await migrateDatabase(db, [...MIGRATIONS, future]);
    expect((await gaps(db)).sort()).toEqual([
      'column not backed up: characters.theme',
      'column not backed up: spell_translations.dice',
      'table not backed up: character_items',
    ]);
  });

  it('has a fixture with rows in every covered table, and reading changes nothing', async () => {
    const full = await emptyBackupDb();
    await fillBackupDb(full);
    for (const table of Object.keys(BACKUP_TABLES)) {
      expect([table, (await full.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`, []))!.n > 0]).toEqual([table, true]);
    }
    const before = await dump(full);
    await readBackupData(full);
    expect(await dump(full)).toBe(before);
    full.close();
  });
});
