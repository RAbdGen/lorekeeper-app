import { emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { getOriginCatalog, makeLookup } from '../../features/origins/catalog';
import { attackTarget, sheetAttackBonuses } from '../../features/characters';
import { DEFAULT_BONUS } from '../../rules/featureBonus';
import { formatFormula } from '../../rules/dice';
import { createCharacter, duplicateCharacter, getCharacter, updateCharacter } from '../characters';
import { createCustomOrigin, listCustomOrigins } from '../customOrigins';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

it('migration 17 keeps every feature, without a bonus', async () => {
  const db = await emptyBackupDb(16);
  try {
    const { other } = await fillBackupDb(db);
    const before = await getCharacter(db, other);
    expect(before!.features.length).toBeGreaterThan(0);
    await migrateDatabase(db, MIGRATIONS.slice(0, 17));
    expect(await getSchemaVersion(db)).toBe(17);
    expect(await getCharacter(db, other)).toEqual(before);
    expect(before!.features.every((f) => f.bonus === null)).toBe(true);
  } finally {
    db.close();
  }
});

it('a bonus of the sheet and one of a subclass reach the attack, at the level of each', async () => {
  const db = new NodeSqliteDatabase();
  await migrateDatabase(db);
  try {
    const grows = { ...DEFAULT_BONUS, every: 2, type: 'fire' as const };
    const sub = await createCustomOrigin(db, {
      kind: 'subclass', classId: 'fighter', name: { fr: 'Voie test', en: '' },
      features: [{ id: 'f1', level: 3, name: { fr: 'Lame test', en: '' }, description: { fr: '', en: '' }, bonus: grows }],
    });
    const { id } = await createCharacter(db, {
      name: 'Tamsin', hpMax: 20, classes: [{ classId: 'fighter', level: 7, subclassRef: sub.ref }],
      features: [{ name: 'Visée test', bonus: { ...DEFAULT_BONUS, target: 'attack', count: 0, flat: 1, weapons: 'ranged', always: true } }],
      attacks: [{ name: 'Arc', attackBonus: 5, damage: '1d8+3' }],
    });
    const lookup = makeLookup(getOriginCatalog(), await listCustomOrigins(db));
    const read = async (who: number) => {
      const c = (await getCharacter(db, who))!;
      return sheetAttackBonuses(c, [], {}, attackTarget(c.attacks[0], c.edition), lookup, 'fr').bonuses.slice(0, 2)
        .map((b) => [b.name.fr, formatFormula(b.attack ?? b.damage!), b.type, b.mode]);
    };
    const expected = [['Visée test', '1', undefined, 'always'], ['Lame test', '3d6', 'fire', 'lasting']];
    expect(await read(id)).toEqual(expected);
    expect(await read((await duplicateCharacter(db, id, { name: 'Copie' } as never)).id)).toEqual(expected);
    const [feature] = (await getCharacter(db, id))!.features;
    await updateCharacter(db, id, { features: [{ id: feature.id, name: feature.name }] });
    expect((await getCharacter(db, id))!.features[0].bonus).toEqual(feature.bonus);
    await expect(updateCharacter(db, id, { features: [{ name: 'x', bonus: { ...DEFAULT_BONUS, sides: 7 as never } }] })).rejects.toMatchObject({ code: 'invalid_input' });
  } finally {
    db.close();
  }
});
