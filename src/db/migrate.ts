import { loadCustomClasses } from './customClasses';
import { loadCustomSubclasses } from './customOrigins';
import { DataError } from './errors';
import { MIGRATIONS, type Migration } from './migrations';
import { seedEmbeddedSrdSpells } from './seedSrdSpells';
import { transaction, type SqlDatabase } from './types';

/**
 * Schema migrations, tracked with `PRAGMA user_version` as in the expo-sqlite
 * v58 docs (https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/).
 *
 * Rules for every future migration (data must never be lost):
 * - append a new entry to `MIGRATIONS`, never edit a released one;
 * - prefer additive changes (new table, new nullable / defaulted column);
 * - to rebuild a table (change a constraint, drop a column), set
 *   `disableForeignKeys: true` and follow https://www.sqlite.org/lang_altertable.html#otheralter
 *   (create new table, copy rows, drop old, rename). Foreign keys are switched
 *   off outside the transaction, `PRAGMA foreign_key_check` runs before commit.
 *   Triggers are part of that procedure: dropping a table drops its own triggers, and the rename fails
 *   while a trigger of another table reads the dropped one. Since v6, `characters`, `character_classes`
 *   and `custom_origins` carry triggers that read each other (origin refs): save every trigger whose
 *   `sqlite_schema.sql` names the rebuilt table, drop them first, recreate them last (see the rebuild
 *   test in `__tests__/migrate.test.ts`). Rebuilding `custom_origins` must also carry its `sqlite_sequence`
 *   value over (AUTOINCREMENT): copying the rows only restores the highest id still present (done by migration 010).
 *   Since v10 the same goes for `custom_classes`, read by triggers of `character_classes`, `character_spells`,
 *   `spell_classes` and `custom_origins`.
 *
 * Each migration and its `user_version` bump run in one transaction, so a
 * failing migration leaves the database exactly as it was.
 */
export async function getSchemaVersion(db: SqlDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  return row?.user_version ?? 0;
}

export function latestSchemaVersion(migrations: readonly Migration[] = MIGRATIONS): number {
  return migrations.length === 0 ? 0 : migrations[migrations.length - 1].version;
}

function assertMigrationList(migrations: readonly Migration[]): void {
  migrations.forEach((m, index) => {
    if (m.version !== index + 1) {
      throw new DataError(
        'migration_failed',
        `Migrations must be numbered 1, 2, 3…; got ${m.version} at position ${index + 1}`,
      );
    }
  });
}

/** Connection settings. Must run outside any transaction (PRAGMA foreign_keys is a no-op inside one). */
export async function configureConnection(db: SqlDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL');
  await db.execAsync('PRAGMA foreign_keys = ON');
}

/** Applies pending migrations and returns the resulting schema version. */
export async function migrateDatabase(
  db: SqlDatabase,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<number> {
  assertMigrationList(migrations);
  await configureConnection(db);

  const latest = latestSchemaVersion(migrations);
  let current = await getSchemaVersion(db);
  if (current > latest) {
    // Written by a newer build of the app: do not touch it.
    throw new DataError('schema_too_new', `Database schema v${current} is newer than this app (v${latest})`);
  }

  for (const migration of migrations) {
    if (migration.version <= current) continue;
    if (migration.disableForeignKeys) await db.execAsync('PRAGMA foreign_keys = OFF');
    try {
      await transaction(db, async () => {
        await migration.up(db);
        if (migration.disableForeignKeys) {
          const violations = await db.getAllAsync('PRAGMA foreign_key_check', []);
          if (violations.length > 0) {
            throw new DataError(
              'migration_failed',
              `Migration ${migration.version} (${migration.name}) broke ${violations.length} foreign key(s)`,
            );
          }
        }
        // Integer from our own constant list, safe to interpolate (PRAGMA takes no bound params).
        await db.execAsync(`PRAGMA user_version = ${migration.version}`);
      });
    } finally {
      if (migration.disableForeignKeys) await db.execAsync('PRAGMA foreign_keys = ON');
    }
    current = migration.version;
  }
  return current;
}

/** `onInit` callback for `<SQLiteProvider>`: migrations, the user's classes and subclasses in memory, then the embedded SRD spells, 2024 and 2014 (each once per data version). */
export async function initDatabase(db: SqlDatabase): Promise<void> {
  await migrateDatabase(db);
  await loadCustomClasses(db);
  await loadCustomSubclasses(db);
  await seedEmbeddedSrdSpells(db);
}
