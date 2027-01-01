import { customClassInput } from '../../test-utils/backupFixture';
import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { createCharacter } from '../characters';
import { changeRuleFeatureUses, getClassResources, getFeatureUses, spendClassResource } from '../classResources';
import { createCustomClass } from '../customClasses';
import { createCustomOrigin, deleteCustomOrigin, updateCustomOrigin, type CustomFeature } from '../customOrigins';
import { migrateDatabase } from '../migrate';
import { restorePlaySnapshot, takePlaySnapshot } from '../play';
import { longRest, shortRest, startNewSession } from '../spellSlots';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});
afterEach(() => db.close());

const feature = (id: string, limits: Partial<CustomFeature>): CustomFeature => ({
  id,
  level: 3,
  name: { fr: `Capacité ${id}`, en: '' },
  description: { fr: '', en: '' },
  ...limits,
});

async function setUp() {
  const features = [
    feature('short', { maxUses: 2, recovery: 'short_rest', cost: { resource: 'focus_points', amount: 2 } }),
    feature('long', { maxUses: 1, recovery: 'long_rest' }),
    feature('never', { maxUses: 1 }),
    feature('plain', {}),
  ];
  const origin = await createCustomOrigin(db, { kind: 'subclass', classId: 'monk', name: { en: 'Test way' }, features });
  expect(origin.features).toEqual(features);
  const { id } = await createCharacter(db, { name: 'Tamsin', hpMax: 20, classes: [{ classId: 'monk', level: 3, subclassRef: origin.ref }] });
  const key = (f: string) => `${origin.ref}#${f}`;
  const spendAll = async () => {
    for (const f of ['short', 'long', 'never']) await changeRuleFeatureUses(db, id, key(f), 1);
    await spendClassResource(db, id, 'focus_points');
  };
  const spent = async () => Object.keys(await getFeatureUses(db, id)).map((k) => k.split('#')[1]).sort();
  return { origin, id, key, spendAll, spent };
}

it('spends and gives back uses, never beyond the maximum or below zero', async () => {
  const { origin, id, key } = await setUp();
  const change = (delta: 1 | -1) => changeRuleFeatureUses(db, id, key('short'), delta);
  expect(await change(-1)).toBe(false);
  expect([await change(1), await change(1), await change(1)]).toEqual([true, true, false]);
  expect(await getFeatureUses(db, id)).toEqual({ [key('short')]: 2 });
  // Lowered since: one use of one spent, not two.
  await updateCustomOrigin(db, origin.id, { features: [feature('short', { maxUses: 1 })] });
  expect(await change(-1)).toBe(true);
  expect(await getFeatureUses(db, id)).toEqual({ [key('short')]: 0 });
  await expect(changeRuleFeatureUses(db, id, key('plain'), 1)).rejects.toMatchObject({ code: 'not_found' });
  // The class resources do not see them.
  expect((await getClassResources(db, id)).map((r) => [r.id, r.used])).toEqual([['focus_points', 0]]);
});

it('gives the uses back at the rest the feature says', async () => {
  const { origin, id, spendAll, spent } = await setUp();
  await spendAll();
  await shortRest(db, id);
  expect(await spent()).toEqual(['long', 'never']);
  await spendAll();
  await longRest(db, id);
  expect(await spent()).toEqual(['never']);
  expect((await getClassResources(db, id))[0].used).toBe(0);
  await startNewSession(db, id);
  expect(await spent()).toEqual([]);
  await spendAll();
  await deleteCustomOrigin(db, origin.id, { keepLabel: () => 'Test way' });
  await shortRest(db, id);
  expect(await spent()).toEqual([]);
});

it('is undone with the action, and works for a custom class', async () => {
  const { id, spendAll, spent } = await setUp();
  const before = await takePlaySnapshot(db, id);
  await spendAll();
  await restorePlaySnapshot(db, id, before);
  expect(await spent()).toEqual([]);
  const cls = await createCustomClass(db, customClassInput({ features: [feature('f1', { maxUses: 1, recovery: 'short_rest' })] }));
  const key = `class:${cls.classId}#f1`;
  expect(await changeRuleFeatureUses(db, id, key, 1)).toBe(true);
  expect(await getFeatureUses(db, id)).toEqual({ [key]: 1 });
  await shortRest(db, id);
  expect(await spent()).toEqual([]);
});

it('refuses limits that make no sense', async () => {
  const make = (limits: object) => createCustomOrigin(db, { kind: 'species', name: { en: 'X' }, features: [feature('f1', limits as Partial<CustomFeature>)] });
  for (const bad of [{ maxUses: 0 }, { maxUses: 100 }, { maxUses: 1, recovery: 'dawn' }, { cost: { resource: 'mana', amount: 1 } }, { cost: { resource: 'rage', amount: 0 } }]) {
    await expect(make(bad)).rejects.toMatchObject({ code: 'invalid_input' });
  }
});

it('counts the uses of a feature of the SRD, and gives one back on a Short Rest when it says so', async () => {
  const { id } = await createCharacter(db, { name: 'Tamsin', hpMax: 20, edition: '2024', classes: [{ classId: 'fighter', level: 10 }] });
  const [wind, surge, tough] = ['second-wind', 'action-surge', 'indomitable'].map((f) => `class:fighter#${f}`);
  for (const key of [wind, wind, wind, surge, tough]) expect(await changeRuleFeatureUses(db, id, key, 1)).toBe(true);
  expect(await changeRuleFeatureUses(db, id, surge, 1)).toBe(false);
  await shortRest(db, id);
  expect(await getFeatureUses(db, id)).toEqual({ [wind]: 2, [tough]: 1 });
  await shortRest(db, id);
  await shortRest(db, id);
  expect(await getFeatureUses(db, id)).toEqual({ [tough]: 1 });
  await longRest(db, id);
  expect(await getFeatureUses(db, id)).toEqual({});
  await expect(changeRuleFeatureUses(db, id, 'class:monk#uncanny-metabolism', 1)).rejects.toMatchObject({ code: 'not_found' });
});
