import * as legacy from 'expo-file-system/legacy';

import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { isDatabaseOpen, isSchemaTooNew, openDatabase } from '../databaseOpen';
import { listRescues, pickFolder, rescueStore, saveBackup } from '../files';

jest.mock('expo-sqlite', () => ({ defaultDatabaseDirectory: '/data/SQLite' }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItem: async () => undefined }));
// In-memory files; each test breaks one call.
jest.mock('expo-file-system/legacy', () => {
  const files = new Map<string, string>();
  return {
    files,
    documentDirectory: 'file:///doc/',
    EncodingType: { UTF8: 'utf8', Base64: 'base64' },
    StorageAccessFramework: {
      requestDirectoryPermissionsAsync: jest.fn(),
      createFileAsync: jest.fn(async (folder: string, name: string) => `${folder}/${name}`),
    },
    writeAsStringAsync: jest.fn(async (uri: string, text: string) => void files.set(uri, text)),
    readAsStringAsync: jest.fn(async (uri: string) => files.get(uri)),
    deleteAsync: jest.fn(async (uri: string) => void files.delete(uri)),
    moveAsync: jest.fn(async ({ from, to }: { from: string; to: string }) => {
      files.set(to, files.get(from)!);
      files.delete(from);
    }),
    makeDirectoryAsync: jest.fn(async () => undefined),
    getInfoAsync: jest.fn(async () => ({ exists: files.size > 0 })),
    readDirectoryAsync: jest.fn(async (folder: string) => [...files.keys()].map((k) => k.replace(folder, ''))),
    getFreeDiskStorageAsync: jest.fn(async () => 1e9),
  };
});

const { files } = legacy as unknown as { files: Map<string, string> };
const write = legacy.writeAsStringAsync as jest.Mock;
const at = '2026-01-02T03:04:05.678Z';
const uri = 'content://folder/lorekeeper-2026-01-02-030405.json';

beforeEach(() => files.clear());

describe('files of the backup', () => {
  it('a cancelled folder choice is not an error', async () => {
    (legacy.StorageAccessFramework.requestDirectoryPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    expect(await pickFolder()).toBeNull();
  });

  it('writes the file and checks it', async () => {
    expect(await saveBackup('content://folder', '{"a":1}', at)).toBe('lorekeeper-2026-01-02-030405.json');
    expect(files.get(uri)).toBe('{"a":1}');
  });

  it.each([
    ['ENOSPC', 'write failed: ENOSPC (No space left on device)', 1e9, 'diskFull'],
    ['a file larger than the free space', 'I/O error', 3, 'diskFull'],
    ['another failure', 'I/O error', 1e9, 'writeFailed'],
  ])('reports %s and leaves no partial file', async (_name, message, free, code) => {
    (legacy.getFreeDiskStorageAsync as jest.Mock).mockResolvedValue(free);
    write.mockImplementationOnce(async (to: string) => {
      files.set(to, '{"a"');
      throw new Error(message);
    });
    await expect(saveBackup('content://folder', '{"a":1}', at)).rejects.toMatchObject({ code });
    expect(files.size).toBe(0);
  });

  it('refuses a file that does not read back the same', async () => {
    write.mockImplementationOnce(async (to: string) => void files.set(to, '{"a"'));
    await expect(saveBackup('content://folder', '{"a":1}', at)).rejects.toMatchObject({ code: 'writeFailed' });
    expect(files.size).toBe(0);
  });

  it('says when the folder cannot be written', async () => {
    (legacy.StorageAccessFramework.createFileAsync as jest.Mock).mockRejectedValueOnce(new Error("isn't writable"));
    await expect(saveBackup('content://folder', '{}', at)).rejects.toMatchObject({ code: 'folderRefused' });
  });

  it('a safety copy gets its name only once complete', async () => {
    write.mockImplementationOnce(async (to: string) => void files.set(to, 'cut'));
    await expect(rescueStore.write('{"a":1}', at)).rejects.toMatchObject({ code: 'writeFailed' });
    expect(files.size).toBe(0);
    await rescueStore.write('{"a":1}', at);
    await rescueStore.write('{"a":2}', '2026-01-03T00:00:00.000Z');
    expect((await listRescues()).map((r) => [r.date, files.get(r.uri)])).toEqual([
      ['2026-01-03T00:00:00.000Z', '{"a":2}'],
      [at, '{"a":1}'],
    ]);
  });
});

describe('opening the database', () => {
  it('tells a database of a newer app, untouched, from any other error', async () => {
    const db = new NodeSqliteDatabase();
    await db.execAsync('CREATE TABLE future (id); PRAGMA user_version = 999');
    const error = await openDatabase(db).catch((e: unknown) => e);
    expect(isSchemaTooNew(error)).toBe(true);
    expect(isSchemaTooNew(new Error('x'))).toBe(false);
    expect(isDatabaseOpen()).toBe(false);
    expect(await db.getAllAsync("SELECT name FROM sqlite_schema WHERE type = 'table'", [])).toEqual([{ name: 'future' }]);
    db.close();
  });
});
