/**
 * Subset of expo-sqlite's `SQLiteDatabase` used by the data layer.
 *
 * Repositories depend on this interface instead of the concrete class so that
 * they can run in Jest against Node's built-in SQLite (see
 * `src/test-utils/nodeSqlite.ts`). `SQLiteDatabase` from expo-sqlite satisfies
 * it structurally: params are always passed as a positional array.
 */
export type SqlValue = string | number | null;

export interface SqlRunResult {
  lastInsertRowId: number;
  changes: number;
}

export interface SqlDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SqlValue[]): Promise<SqlRunResult>;
  getFirstAsync<T>(source: string, params: SqlValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params: SqlValue[]): Promise<T[]>;
  /**
   * Non-exclusive transaction. Use this one, not `withExclusiveTransactionAsync`:
   * the exclusive variant opens a new connection on which `PRAGMA foreign_keys`
   * is off (expo-sqlite v58 docs). Transactions cannot be nested: repository
   * functions open their own, so do not call them from inside another one.
   */
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

// One shared connection: two overlapping BEGINs make the second fail and its ROLLBACK cancel the first
// transaction (expo-sqlite), so every write goes through this per-connection queue, one at a time.
const queues = new WeakMap<SqlDatabase, Promise<unknown>>();

/**
 * The only way to open a transaction. Never nest: a transaction started from inside another one waits for
 * it to finish, and it never does (deadlock). Repository functions open their own, so never call one from
 * inside a `transaction` task.
 */
export function transaction(db: SqlDatabase, task: () => Promise<void>): Promise<void> {
  const run = (queues.get(db) ?? Promise.resolve()).then(() => db.withTransactionAsync(task));
  queues.set(db, run.catch(() => {}));
  return run;
}

export function toSqlBool(value: boolean): number {
  return value ? 1 : 0;
}

export function fromSqlBool(value: number): boolean {
  return value !== 0;
}
