import Constants from 'expo-constants';
import { File } from 'expo-file-system';
import {
  EncodingType,
  StorageAccessFramework as Saf,
  deleteAsync,
  documentDirectory,
  getFreeDiskStorageAsync,
  getInfoAsync,
  makeDirectoryAsync,
  moveAsync,
  readAsStringAsync,
  readDirectoryAsync,
  writeAsStringAsync,
} from 'expo-file-system/legacy';
import { defaultDatabaseDirectory } from 'expo-sqlite';

import { DATABASE_NAME } from '../../db';
import { BackupError } from './format';
import { rescueDate, rescueName, sortRescues, stamp } from './names';
import { readSettings } from './settings';
import type { BackupMeta, RescueStore } from './run';

export function backupMeta(): BackupMeta {
  return { now: new Date().toISOString(), appVersion: Constants.expoConfig?.version ?? '', settings: readSettings() };
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The system folder picker; null when the user cancels. */
export async function pickFolder(): Promise<string | null> {
  const result = await Saf.requestDirectoryPermissionsAsync();
  return result.granted ? result.directoryUri : null;
}

async function outOfSpace(error: unknown, size: number): Promise<boolean> {
  if (/ENOSPC|no space left/i.test(message(error))) return true;
  const free = await getFreeDiskStorageAsync().catch(() => null);
  return free !== null && free < size;
}

/** Writes a file, reads it back, and leaves nothing behind when either fails. */
async function writeChecked(uri: string, content: string, encoding: EncodingType): Promise<void> {
  try {
    await writeAsStringAsync(uri, content, { encoding });
    const back = await readAsStringAsync(uri, { encoding });
    if (back !== content) throw new Error('The file read back is different');
  } catch (e) {
    // Before the deletion, which gives the space back.
    const code = (await outOfSpace(e, content.length)) ? 'diskFull' : 'writeFailed';
    await deleteAsync(uri, { idempotent: true }).catch(() => undefined);
    throw new BackupError(code, message(e));
  }
}

/** A new file of a folder chosen by the user. The extension stays in the name: older Androids know no JSON type. */
async function writeToFolder(folder: string, name: string, type: string, content: string, encoding: EncodingType): Promise<void> {
  let uri: string;
  try {
    uri = await Saf.createFileAsync(folder, name, type);
  } catch (e) {
    throw new BackupError((await outOfSpace(e, content.length)) ? 'diskFull' : 'folderRefused', message(e));
  }
  await writeChecked(uri, content, encoding);
}

/** Writes the backup in the folder and returns the name of the file. */
export async function saveBackup(folder: string, text: string, exportedAt: string): Promise<string> {
  const name = `lorekeeper-${stamp(exportedAt)}.json`;
  await writeToFolder(folder, name, 'application/json', text, EncodingType.UTF8);
  return name;
}

// ---------------------------------------------------------------------------
// Safety copies, in the private storage of the app

const rescueFolder = `${documentDirectory}backups/`;

async function rescueNames(): Promise<string[]> {
  const info = await getInfoAsync(rescueFolder);
  return info.exists ? sortRescues(await readDirectoryAsync(rescueFolder)) : [];
}

export const rescueStore: RescueStore = {
  async write(text, exportedAt) {
    await makeDirectoryAsync(rescueFolder, { intermediates: true });
    const name = rescueName(exportedAt);
    const draft = `${rescueFolder}writing.tmp`;
    await writeChecked(draft, text, EncodingType.UTF8);
    // The final name only ever names a complete file.
    await moveAsync({ from: draft, to: rescueFolder + name });
    return name;
  },
  list: rescueNames,
  remove: (name) => deleteAsync(rescueFolder + name, { idempotent: true }),
};

export interface Rescue {
  name: string;
  uri: string;
  date: string;
}

/** Most recent first. */
export async function listRescues(): Promise<Rescue[]> {
  const names = await rescueNames();
  return names.reverse().map((name) => ({ name, uri: rescueFolder + name, date: rescueDate(name) }));
}

// ---------------------------------------------------------------------------
// Raw database files, when the database cannot be opened

function databaseFiles(): File[] {
  const path = `${String(defaultDatabaseDirectory).replace(/\/*$/, '')}/${DATABASE_NAME}`;
  const base = path.startsWith('file://') ? path : `file://${path}`;
  // The write-ahead log holds the last changes: without it the copy would be incomplete.
  return ['', '-wal', '-shm'].map((suffix) => new File(base + suffix)).filter((file) => file.exists && file.size > 0);
}

export function canExportDatabase(): boolean {
  try {
    return databaseFiles().some((file) => file.name === DATABASE_NAME);
  } catch {
    return false;
  }
}

/** Copies the files of the database as they are; they are only read. */
export async function exportDatabase(folder: string): Promise<void> {
  const prefix = `lorekeeper-${stamp(new Date().toISOString())}`;
  for (const file of databaseFiles()) {
    let content: string;
    try {
      content = await file.base64();
    } catch (e) {
      throw new BackupError('writeFailed', message(e));
    }
    await writeToFolder(folder, `${prefix}-${file.name}`, 'application/octet-stream', content, EncodingType.Base64);
  }
}
