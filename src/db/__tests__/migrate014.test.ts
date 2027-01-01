import { emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import { getCharacter } from '../characters';
import { listCustomClasses } from '../customClasses';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

it('keeps every class and character, with the slots of the progression', async () => {
  const db = await emptyBackupDb(13);
  try {
    const { other } = await fillBackupDb(db);
    const before = [await listCustomClasses(db), await getCharacter(db, other)];
    await migrateDatabase(db, MIGRATIONS.slice(0, 14));
    expect(await getSchemaVersion(db)).toBe(14);
    expect([await listCustomClasses(db), await getCharacter(db, other)]).toEqual(before);
    expect((await listCustomClasses(db))[0].spellcasting.slots).toBeNull();
  } finally {
    db.close();
  }
});
