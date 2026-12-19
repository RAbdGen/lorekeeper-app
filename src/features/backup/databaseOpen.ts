import { DataError, initDatabase, type SqlDatabase } from '../../db';

let opened = false;

/** `onInit` of the SQLite provider; notes the success so that a later error is not taken for a database one. */
export async function openDatabase(db: SqlDatabase): Promise<void> {
  await initDatabase(db);
  opened = true;
}

export const isDatabaseOpen = (): boolean => opened;

export const isSchemaTooNew = (error: unknown): boolean => error instanceof DataError && error.code === 'schema_too_new';
