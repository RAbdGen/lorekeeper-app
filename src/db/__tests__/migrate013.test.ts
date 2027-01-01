import { emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import { getCharacter } from '../characters';
import { listCustomClasses } from '../customClasses';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

it('keeps every class and character, with neither defense nor resource', async () => {
  const db = await emptyBackupDb(12);
  try {
    const { other } = await fillBackupDb(db);
    const before = [await listCustomClasses(db), await getCharacter(db, other)];
    await migrateDatabase(db, MIGRATIONS.slice(0, 13));
    expect(await getSchemaVersion(db)).toBe(13);
    expect([await listCustomClasses(db), await getCharacter(db, other)]).toEqual(before);
    expect((await listCustomClasses(db))[0]).toMatchObject({ unarmoredDefense: null, resource: null });
  } finally {
    db.close();
  }
});
