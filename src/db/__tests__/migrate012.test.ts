import { emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import { duplicateCharacter, getCharacter, setMetamagic } from '../characters';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

it('keeps every character, then stores and copies the Metamagic options', async () => {
  const db = await emptyBackupDb(11);
  try {
    const { hero } = await fillBackupDb(db);
    const before = await getCharacter(db, hero);
    await migrateDatabase(db, MIGRATIONS.slice(0, 12));
    expect(await getSchemaVersion(db)).toBe(12);
    expect(await getCharacter(db, hero)).toEqual(before);
    expect(before!.metamagic).toEqual([]);

    await setMetamagic(db, hero, ['twinned-spell']);
    expect((await getCharacter(db, hero))!.metamagic).toEqual(['twinned-spell']);
    expect((await duplicateCharacter(db, hero, { name: 'Copy', locale: 'en' })).metamagic).toEqual(['twinned-spell']);
    await expect(setMetamagic(db, hero, ['Not an id'])).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(setMetamagic(db, 999, [])).rejects.toMatchObject({ code: 'not_found' });
  } finally {
    db.close();
  }
});
