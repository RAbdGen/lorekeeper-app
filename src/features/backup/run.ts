import { applyBackup, countUserData, readBackupData, type ImportResult } from '../../db/backup';
import { getSchemaVersion } from '../../db/migrate';
import type { SqlDatabase } from '../../db/types';
import { BackupError, countsOf, makeBackup, parseBackup, type Backup, type BackupSettings } from './format';

/** Safety copies kept in the private storage of the app. */
export const MAX_RESCUES = 3;

/** Where the safety copies go (a fake in tests). */
export interface RescueStore {
  /** Writes a copy, checks it by reading it again, and returns its name. Throws when it cannot be trusted. */
  write(text: string, exportedAt: string): Promise<string>;
  /** Names, oldest first. */
  list(): Promise<string[]>;
  remove(name: string): Promise<void>;
}

export interface BackupMeta {
  /** ISO date. */
  now: string;
  appVersion: string;
  settings: BackupSettings;
}

export interface MadeBackup {
  backup: Backup;
  text: string;
  /** False: the text would not be accepted back as it is. */
  verified: boolean;
}

/** The backup of the whole database, read back as the import would read it. */
export async function createBackup(db: SqlDatabase, meta: BackupMeta): Promise<MadeBackup> {
  const data = await readBackupData(db);
  const backup = makeBackup(data, {
    exportedAt: meta.now,
    appVersion: meta.appVersion,
    schemaVersion: await getSchemaVersion(db),
    settings: meta.settings,
  });
  const text = JSON.stringify(backup);
  let verified = JSON.stringify(await countUserData(db)) === JSON.stringify(countsOf(data));
  try {
    verified = verified && JSON.stringify(parseBackup(text).data) === JSON.stringify(data);
  } catch (e) {
    console.error('[backup] the export would be refused', e);
    verified = false;
  }
  return { backup, text, verified };
}

/**
 * Replaces everything by the backup. A safety copy of what is there is written and checked first: without
 * it, nothing is touched. The copy is removed if the import fails and the database is unchanged.
 */
export async function replaceAll(
  db: SqlDatabase,
  backup: Backup,
  rescues: RescueStore,
  meta: BackupMeta,
): Promise<ImportResult> {
  let name: string | null = null;
  const { backup: before, text, verified } = await createBackup(db, meta);
  const { counts } = before;
  if (!verified) throw new BackupError('rescueFailed', 'The safety copy would be refused');
  // Nothing to lose: an empty copy would only push a useful one out.
  if (counts.characters + counts.customClasses + counts.customOrigins + counts.spells > 0) {
    try {
      name = await rescues.write(text, meta.now);
    } catch (e) {
      throw new BackupError('rescueFailed', e instanceof Error ? e.message : String(e));
    }
  }
  let result: ImportResult;
  try {
    result = await applyBackup(db, backup.data, { kind: 'replace', expected: before.data });
  } catch (e) {
    // Only when the database is proven unchanged: transactions are not exclusive, the copy may be all that is left.
    if (name !== null && (await isUnchanged(db, before))) await rescues.remove(name).catch(() => undefined);
    throw e;
  }
  try {
    const names = await rescues.list();
    for (const old of names.slice(0, Math.max(0, names.length - MAX_RESCUES))) await rescues.remove(old);
  } catch (e) {
    console.warn('[backup] old safety copies could not be removed', e);
  }
  return result;
}

async function isUnchanged(db: SqlDatabase, before: Backup): Promise<boolean> {
  try {
    return JSON.stringify(await readBackupData(db)) === JSON.stringify(before.data);
  } catch {
    return false;
  }
}
