import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { createCharacter, duplicateCharacter, updateCharacter, type CharacterEdition } from '../characters';
import { getClassResources, regainClassResource, spendClassResource } from '../classResources';
import { migrateDatabase } from '../migrate';
import { restorePlaySnapshot, takePlaySnapshot } from '../play';
import { longRest, shortRest } from '../spellSlots';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});
afterEach(() => db.close());

const create = (edition: CharacterEdition, classes: { classId: 'monk' | 'sorcerer' | 'barbarian' | 'cleric' | 'paladin' | 'druid' | 'wizard' | 'fighter'; level: number }[]) =>
  createCharacter(db, { name: 'Tamsin', edition, hpMax: 30, classes });

const state = async (id: number) => (await getClassResources(db, id)).map((r) => [r.id, r.used, r.max]);

it('shows nothing to a character without class resources', async () => {
  const { id } = await create('2024', [{ classId: 'fighter', level: 5 }]);
  expect(await getClassResources(db, id)).toEqual([]);
  await expect(spendClassResource(db, id, 'rage')).rejects.toMatchObject({ code: 'invalid_input' });
});

it('spends and gives back, never beyond the maximum or below zero', async () => {
  const { id } = await create('2024', [{ classId: 'monk', level: 3 }]);
  expect(await state(id)).toEqual([['focus_points', 0, 3]]);
  await spendClassResource(db, id, 'focus_points');
  await spendClassResource(db, id, 'focus_points', 2);
  expect(await state(id)).toEqual([['focus_points', 3, 3]]);
  await expect(spendClassResource(db, id, 'focus_points')).rejects.toMatchObject({ code: 'no_resource_available' });
  await regainClassResource(db, id, 'focus_points', 2);
  expect(await state(id)).toEqual([['focus_points', 1, 3]]);
  await regainClassResource(db, id, 'focus_points', 5);
  expect(await state(id)).toEqual([['focus_points', 0, 3]]);
  await expect(spendClassResource(db, id, 'focus_points', 0)).rejects.toMatchObject({ code: 'invalid_input' });
});

it('spends a chosen amount of a Lay on Hands pool of 25 for a level 5 Paladin', async () => {
  const { id } = await create('2014', [{ classId: 'paladin', level: 5 }]);
  const [pool] = await spendClassResource(db, id, 'lay_on_hands', 10);
  expect(pool).toMatchObject({ kind: 'pool', max: 25, used: 10, available: 15 });
  await expect(spendClassResource(db, id, 'lay_on_hands', 16)).rejects.toMatchObject({ code: 'no_resource_available' });
  expect(await state(id)).toEqual([['lay_on_hands', 10, 25], ['paladin_channel_divinity', 0, 1]]);
});

it('holds the used count to a lowered maximum', async () => {
  const { id } = await create('2024', [{ classId: 'sorcerer', level: 6 }]);
  await spendClassResource(db, id, 'sorcery_points', 5);
  await updateCharacter(db, id, { classes: [{ classId: 'sorcerer', level: 3 }] });
  expect(await state(id)).toEqual([['sorcery_points', 3, 3]]);
  await updateCharacter(db, id, { classes: [{ classId: 'sorcerer', level: 1 }] });
  expect(await getClassResources(db, id)).toEqual([]);
});

it('gives back what a Short Rest gives back: all, one, or nothing', async () => {
  const druid24 = (await create('2024', [{ classId: 'druid', level: 6 }])).id;
  const druid14 = (await create('2014', [{ classId: 'druid', level: 6 }])).id;
  const barb24 = (await create('2024', [{ classId: 'barbarian', level: 3 }])).id;
  const barb14 = (await create('2014', [{ classId: 'barbarian', level: 3 }])).id;
  const sorc = (await create('2024', [{ classId: 'sorcerer', level: 4 }])).id;
  const monk = (await create('2014', [{ classId: 'monk', level: 4 }])).id;
  const paladin = (await create('2024', [{ classId: 'paladin', level: 4 }])).id;
  const cleric = (await create('2014', [{ classId: 'cleric', level: 6 }])).id;
  const spent: [number, 'channel_divinity' | 'paladin_channel_divinity' | 'wild_shape' | 'rage' | 'sorcery_points' | 'focus_points' | 'lay_on_hands', number][] = [
    [druid24, 'wild_shape', 3],
    [druid14, 'wild_shape', 2],
    [barb24, 'rage', 3],
    [barb14, 'rage', 3],
    [sorc, 'sorcery_points', 4],
    [monk, 'focus_points', 4],
    [paladin, 'lay_on_hands', 12],
    [paladin, 'paladin_channel_divinity', 2],
    [cleric, 'channel_divinity', 2],
  ];
  for (const [id, resource, amount] of spent) await spendClassResource(db, id, resource, amount);
  for (const id of new Set(spent.map(([x]) => x))) await shortRest(db, id);
  expect(await state(druid24)).toEqual([['wild_shape', 2, 3]]);
  expect(await state(druid14)).toEqual([['wild_shape', 0, 2]]);
  expect(await state(barb24)).toEqual([['rage', 2, 3]]);
  expect(await state(barb14)).toEqual([['rage', 3, 3]]);
  expect(await state(sorc)).toEqual([['sorcery_points', 4, 4]]);
  expect(await state(monk)).toEqual([['focus_points', 0, 4]]);
  expect(await state(paladin)).toEqual([['lay_on_hands', 12, 20], ['paladin_channel_divinity', 1, 2]]);
  expect(await state(cleric)).toEqual([['channel_divinity', 0, 2]]);
  for (const [id] of spent) await longRest(db, id);
  for (const [id] of spent) expect((await state(id))[0][1]).toBe(0);
});

it('applies the rests to each class of a multiclass character', async () => {
  const { id } = await create('2024', [
    { classId: 'monk', level: 2 },
    { classId: 'paladin', level: 3 },
  ]);
  await spendClassResource(db, id, 'focus_points', 2);
  await spendClassResource(db, id, 'lay_on_hands', 15);
  await shortRest(db, id);
  expect(await state(id)).toEqual([
    ['focus_points', 0, 2],
    ['lay_on_hands', 15, 15],
    ['paladin_channel_divinity', 0, 2],
  ]);
  await longRest(db, id);
  expect(await state(id)).toEqual([
    ['focus_points', 0, 2],
    ['lay_on_hands', 0, 15],
    ['paladin_channel_divinity', 0, 2],
  ]);
});

it('undoes a spend, a rest and a long rest exactly, through the play snapshot', async () => {
  const { id } = await create('2024', [{ classId: 'barbarian', level: 3 }, { classId: 'paladin', level: 2 }]);
  const empty = await takePlaySnapshot(db, id);
  expect(empty.resources).toEqual([]);
  await spendClassResource(db, id, 'rage', 2);
  await spendClassResource(db, id, 'lay_on_hands', 4);
  const spent = await takePlaySnapshot(db, id);
  expect(spent.resources).toEqual([
    { id: 'lay_on_hands', used: 4 },
    { id: 'rage', used: 2 },
  ]);
  await shortRest(db, id);
  expect(await state(id)).toEqual([['rage', 1, 3], ['lay_on_hands', 4, 10]]);
  await restorePlaySnapshot(db, id, spent);
  expect(await takePlaySnapshot(db, id)).toEqual(spent);
  await longRest(db, id);
  expect(await state(id)).toEqual([['rage', 0, 3], ['lay_on_hands', 0, 10]]);
  await restorePlaySnapshot(db, id, spent);
  expect(await takePlaySnapshot(db, id)).toEqual(spent);
  await restorePlaySnapshot(db, id, empty);
  expect(await takePlaySnapshot(db, id)).toEqual(empty);
});

it('starts a duplicate at full resources, like its spell slots, and leaves the original alone', async () => {
  const { id } = await create('2024', [{ classId: 'monk', level: 3 }]);
  await spendClassResource(db, id, 'focus_points', 2);
  const copy = await duplicateCharacter(db, id, { name: 'Copy', levelChanges: {}, locale: 'en' });
  expect(await state(copy.id)).toEqual([['focus_points', 0, 3]]);
  expect(await state(id)).toEqual([['focus_points', 2, 3]]);
});
