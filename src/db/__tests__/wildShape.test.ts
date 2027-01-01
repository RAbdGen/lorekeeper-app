import { emptyBackupDb, fillBackupDb } from '../../test-utils/backupFixture';
import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { createCharacter, getCharacter, type CharacterEdition } from '../characters';
import { getClassResources } from '../classResources';
import { getSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';
import { changeVitals, leaveWildShape, restorePlaySnapshot, takePlaySnapshot, takeWildShape } from '../play';
import { longRest } from '../spellSlots';

let db: NodeSqliteDatabase;
beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});
afterEach(() => db.close());

const druid = async (edition: CharacterEdition) => (await createCharacter(db, { name: 'Tamsin', edition, hpMax: 20, hpCurrent: 20, classes: [{ classId: 'druid', level: 4 }] })).id;
const state = async (id: number) => {
  const c = (await getCharacter(db, id))!;
  return [c.wildShape, c.hpCurrent, c.hpTemp];
};
const uses = async (id: number) => (await getClassResources(db, id)).find((r) => r.id === 'wild_shape')?.available;

it('2014: takes the Hit Points of the animal, then gives the druid back with what is left over', async () => {
  const id = await druid('2014');
  await takeWildShape(db, id, '2014:wolf');
  expect(await state(id)).toEqual([{ beast: '2014:wolf', hp: 11 }, 20, 0]);
  expect(await uses(id)).toBe(1);
  expect(await changeVitals(db, id, { kind: 'damage', amount: 6 })).toBe(true);
  expect(await state(id)).toEqual([{ beast: '2014:wolf', hp: 5 }, 20, 0]);
  const before = await takePlaySnapshot(db, id);
  await changeVitals(db, id, { kind: 'damage', amount: 8 });
  expect(await state(id)).toEqual([null, 17, 0]);
  await restorePlaySnapshot(db, id, before);
  expect(await state(id)).toEqual([{ beast: '2014:wolf', hp: 5 }, 20, 0]);
  expect(await changeVitals(db, id, { kind: 'heal', amount: 50 })).toBe(true);
  expect(await state(id)).toEqual([{ beast: '2014:wolf', hp: 11 }, 20, 0]);
});

it('2024: gives temporary Hit Points, and keeps those of the druid', async () => {
  const id = await druid('2024');
  await takeWildShape(db, id, '2024:wolf');
  expect(await state(id)).toEqual([{ beast: '2024:wolf', hp: null }, 20, 4]);
  await changeVitals(db, id, { kind: 'damage', amount: 7 });
  expect(await state(id)).toEqual([{ beast: '2024:wolf', hp: null }, 17, 0]);
  expect([await leaveWildShape(db, id), await leaveWildShape(db, id)]).toEqual([true, false]);
  expect(await state(id)).toEqual([null, 17, 0]);
});

it('needs a use and a known animal, and ends with a Long Rest', async () => {
  const id = await druid('2014');
  await expect(takeWildShape(db, id, '2014:unicorn')).rejects.toMatchObject({ code: 'invalid_input' });
  await takeWildShape(db, id, '2014:wolf');
  await takeWildShape(db, id, '2014:wolf');
  await expect(takeWildShape(db, id, '2014:wolf')).rejects.toMatchObject({ code: 'no_resource_available' });
  await longRest(db, id);
  expect(await state(id)).toEqual([null, 20, 0]);
  expect(await uses(id)).toBe(2);
});

it('migration 16 leaves everyone in their normal form', async () => {
  const old = await emptyBackupDb(15);
  try {
    const { other } = await fillBackupDb(old);
    const before = await getCharacter(old, other);
    await migrateDatabase(old, MIGRATIONS.slice(0, 16));
    expect(await getSchemaVersion(old)).toBe(16);
    expect(await getCharacter(old, other)).toEqual(before);
    expect(before!.wildShape).toBeNull();
  } finally {
    old.close();
  }
});
