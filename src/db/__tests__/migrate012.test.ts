import { emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import { duplicateCharacter, getCharacter, updateCharacter } from '../characters';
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

    await updateCharacter(db, hero, { metamagic: ['twinned-spell'] });
    expect((await getCharacter(db, hero))!.metamagic).toEqual(['twinned-spell']);
    expect((await duplicateCharacter(db, hero, { name: 'Copy', locale: 'en' })).metamagic).toEqual(['twinned-spell']);
    await updateCharacter(db, hero, { notes: 'Other edit' });
    expect((await getCharacter(db, hero))!.metamagic).toEqual(['twinned-spell']);
    await expect(updateCharacter(db, hero, { metamagic: ['Not an id'] })).rejects.toMatchObject({ code: 'invalid_input' });
  } finally {
    db.close();
  }
});
