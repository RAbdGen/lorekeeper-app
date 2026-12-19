import { DatabaseSync } from 'node:sqlite';

import type { SqlDatabase, SqlRunResult, SqlValue } from '../db/types';

/**
 * In-memory SQLite database implementing `SqlDatabase` on top of Node's
 * built-in `node:sqlite`, so migrations and repositories run against a real
 * SQLite engine in Jest. Transactions mirror expo-sqlite's
 * `withTransactionAsync`: BEGIN, run the task, COMMIT or ROLLBACK.
 */
export class NodeSqliteDatabase implements SqlDatabase {
  readonly raw: DatabaseSync;

  constructor(path = ':memory:') {
    this.raw = new DatabaseSync(path);
  }

  async execAsync(source: string): Promise<void> {
    this.raw.exec(source);
  }

  async runAsync(source: string, params: SqlValue[]): Promise<SqlRunResult> {
    const result = this.raw.prepare(source).run(...params);
    return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
  }

  async getFirstAsync<T>(source: string, params: SqlValue[]): Promise<T | null> {
    return (this.raw.prepare(source).get(...params) as T | undefined) ?? null;
  }

  async getAllAsync<T>(source: string, params: SqlValue[]): Promise<T[]> {
    return this.raw.prepare(source).all(...params) as T[];
  }

  async withTransactionAsync(task: () => Promise<void>): Promise<void> {
    // BEGIN inside the try, like expo-sqlite: an overlapping call rolls back the first transaction.
    try {
      this.raw.exec('BEGIN');
      await task();
      this.raw.exec('COMMIT');
    } catch (error) {
      this.raw.exec('ROLLBACK');
      throw error;
    }
  }

  close(): void {
    this.raw.close();
  }
}
