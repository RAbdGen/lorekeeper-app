import { emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import { DEFAULT_ATTACK_BUILD } from '../../rules/attacks';
import { duplicateCharacter, getCharacter, updateCharacter } from '../characters';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

it('keeps the attacks typed by hand, then stores, copies and clears a build', async () => {
  const db = await emptyBackupDb(10);
  try {
    const { hero } = await fillBackupDb(db);
    const before = await getCharacter(db, hero);
    await migrateDatabase(db, MIGRATIONS.slice(0, 11));
    expect(await getSchemaVersion(db)).toBe(11);
    expect(await getCharacter(db, hero)).toEqual(before);

    await migrateDatabase(db);
    const [attack] = before!.attacks;
    expect(attack).toMatchObject({ name: 'Staff', attackBonus: 2, damage: '1d6', build: null });
    const computed = await updateCharacter(db, hero, { attacks: [{ id: attack.id, name: 'Staff', build: DEFAULT_ATTACK_BUILD }] });
    expect(computed.attacks).toEqual([{ id: attack.id, name: 'Staff', attackBonus: null, damage: '', damageType: '', notes: '', build: DEFAULT_ATTACK_BUILD }]);
    expect((await duplicateCharacter(db, hero, { name: 'Copy', locale: 'en' })).attacks[0].build).toEqual(DEFAULT_ATTACK_BUILD);
    const typed = await updateCharacter(db, hero, { attacks: [{ id: attack.id, name: 'Staff', attackBonus: 3 }] });
    expect(typed.attacks[0]).toMatchObject({ attackBonus: 3, build: null });
    await expect(
      updateCharacter(db, hero, { attacks: [{ name: 'X', build: { ...DEFAULT_ATTACK_BUILD, attackBonus: 100 } }] }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  } finally {
    db.close();
  }
});
