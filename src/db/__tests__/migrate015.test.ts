import { emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import { getCharacter } from '../characters';
import { listCustomOrigins } from '../customOrigins';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

it('keeps every option and character, without spells nor spellcasting, and the triggers', async () => {
  const db = await emptyBackupDb(14);
  const triggers = () => db.getAllAsync("SELECT name, sql FROM sqlite_schema WHERE type = 'trigger' ORDER BY name", []);
  try {
    const { hero, other } = await fillBackupDb(db);
    const read = async () => [await listCustomOrigins(db), await getCharacter(db, hero), await getCharacter(db, other), await triggers()];
    const before = await read();
    await migrateDatabase(db, MIGRATIONS.slice(0, 15));
    expect(await getSchemaVersion(db)).toBe(15);
    expect(await read()).toEqual(before);
    expect((await listCustomOrigins(db)).every((o) => o.spells.length === 0 && o.spellcasting === null)).toBe(true);
  } finally {
    db.close();
  }
});
