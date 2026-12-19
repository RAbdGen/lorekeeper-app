import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { createCharacter, getCharacter } from '../characters';
import { migrateDatabase } from '../migrate';
import { changeVitals, restorePlaySnapshot, takePlaySnapshot } from '../play';
import { expendPactSlot, expendSpellSlot, longRest, shortRest } from '../spellSlots';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});
afterEach(() => db.close());

const create = (edition: '2014' | '2024') =>
  createCharacter(db, {
    name: 'Tamsin',
    edition,
    hpMax: 30,
    classes: [
      { classId: 'wizard', level: 3, hitDiceUsed: 3 },
      { classId: 'warlock', level: 2, hitDiceUsed: 2 },
    ],
    features: [
      { name: 'Short', maxUses: 2, recovery: 'short_rest' },
      { name: 'Long', maxUses: 2, recovery: 'long_rest' },
      { name: 'Never', maxUses: 2 },
    ],
  });

async function spend(id: number) {
  await db.runAsync('UPDATE character_features SET uses_spent = 2 WHERE character_id = ?', [id]);
  await expendSpellSlot(db, id, 1);
  await expendPactSlot(db, id);
  await changeVitals(db, id, { kind: 'damage', amount: 12 });
}

const spent = async (id: number) => (await getCharacter(db, id))!.features.map((f) => f.usesSpent);
const dice = async (id: number) => (await getCharacter(db, id))!.classes.map((c) => c.hitDiceUsed);

it('adds up changes launched at the same time', async () => {
  const { id } = await create('2024');
  await Promise.all([1, 2, 3, 4].map((amount) => changeVitals(db, id, { kind: 'damage', amount })));
  expect((await getCharacter(db, id))!.hpCurrent).toBe(20);
});

it('says when nothing changed, and refuses an unknown character', async () => {
  const { id } = await create('2024');
  expect(await changeVitals(db, id, { kind: 'heal', amount: 5 })).toBe(false);
  await expect(changeVitals(db, 999, { kind: 'heal', amount: 5 })).rejects.toMatchObject({ code: 'not_found' });
});

it('undoes a long rest exactly', async () => {
  const { id } = await create('2024');
  await spend(id);
  const before = await takePlaySnapshot(db, id);
  await longRest(db, id);
  expect(await takePlaySnapshot(db, id)).not.toEqual(before);
  await restorePlaySnapshot(db, id, before);
  expect(await takePlaySnapshot(db, id)).toEqual(before);
});

it('recovers the right features on each rest', async () => {
  const { id } = await create('2024');
  await spend(id);
  await shortRest(db, id);
  expect(await spent(id)).toEqual([0, 2, 2]);
  expect((await takePlaySnapshot(db, id)).character).toMatchObject({ hp: 18, pact: 0 });
  await longRest(db, id);
  expect(await spent(id)).toEqual([0, 0, 2]);
});

it('gives back all hit dice in 2024, half of them in 2014', async () => {
  const a = await create('2024');
  await longRest(db, a.id);
  expect(await dice(a.id)).toEqual([0, 0]);
  const b = await create('2014');
  await longRest(db, b.id);
  expect(await dice(b.id)).toEqual([1, 2]);
});
