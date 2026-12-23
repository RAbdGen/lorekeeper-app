import { emptyBackupDb } from '../../test-utils/backupFixture';
import type { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { createCharacter, getCharacter, type NewCharacterInput } from '../characters';
import { getClassResources, spendClassResource } from '../classResources';
import { changeFeatureUses, changeXp, restorePlaySnapshot, setInspiration, takePlaySnapshot } from '../play';
import { convertSlot, createSlot, recoverSlots } from '../slotRecovery';
import { expendSpellSlot, getSpellSlots, longRest, shortRest, startNewSession } from '../spellSlots';

let db: NodeSqliteDatabase;
beforeEach(async () => {
  db = await emptyBackupDb();
});
afterEach(() => db.close());

const make = async (classes: NewCharacterInput['classes'], extra: Partial<NewCharacterInput> = {}) =>
  (await createCharacter(db, { name: 'Test', classes, ...extra })).id;
const spend = async (id: number, ...levels: number[]) => {
  for (const level of levels) await expendSpellSlot(db, id, level);
};
const used = async (id: number) => (await getSpellSlots(db, id)).slots.slice(0, 5).map((s) => s.used);
const resource = async (id: number, name: string) => (await getClassResources(db, id)).find((r) => r.id === name);

describe('Arcane and Natural Recovery', () => {
  it('gives back slots within half the level rounded up, once per Long Rest', async () => {
    const id = await make([{ classId: 'wizard', level: 5 }]);
    await spend(id, 1, 1, 2, 3);
    const invalid = { code: 'invalid_input' };
    await expect(recoverSlots(db, id, 'arcane_recovery', [])).rejects.toMatchObject(invalid);
    await expect(recoverSlots(db, id, 'arcane_recovery', [3, 1])).rejects.toMatchObject(invalid);
    await expect(recoverSlots(db, id, 'arcane_recovery', [1, 1, 1])).rejects.toMatchObject(invalid);
    expect(await used(id)).toEqual([2, 1, 1, 0, 0]);
    await recoverSlots(db, id, 'arcane_recovery', [1, 2]);
    expect(await used(id)).toEqual([1, 0, 1, 0, 0]);
    await shortRest(db, id);
    await expect(recoverSlots(db, id, 'arcane_recovery', [1])).rejects.toMatchObject({ code: 'no_resource_available' });
    expect(await used(id)).toEqual([1, 0, 1, 0, 0]);
    await longRest(db, id);
    expect((await resource(id, 'arcane_recovery'))?.available).toBe(1);
  });

  it('never gives back a slot of level 6', async () => {
    const id = await make([{ classId: 'wizard', level: 12 }]);
    await spend(id, 6);
    await expect(recoverSlots(db, id, 'arcane_recovery', [6])).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it.each([
    ['2014', 1, undefined],
    ['2014', 2, 1],
    ['2024', 5, undefined],
    ['2024', 6, 1],
  ] as const)('%s Circle of the Land, level %i', async (edition, level, max) => {
    const id = await make([{ classId: 'druid', level, subclassRef: `srd:${edition}:circle-of-the-land` }], { edition });
    expect((await resource(id, 'natural_recovery'))?.max).toBe(max);
  });

  it('is not for another circle', async () => {
    const id = await make([{ classId: 'druid', level: 10, subclass: 'Autre' }]);
    expect(await resource(id, 'natural_recovery')).toBeUndefined();
  });
});

describe('Font of Magic', () => {
  it('converts both ways, within the points and the level', async () => {
    const id = await make([{ classId: 'sorcerer', level: 3 }]);
    await expect(createSlot(db, id, 1)).rejects.toMatchObject({ code: 'invalid_input' });
    await spend(id, 1, 2);
    await createSlot(db, id, 2);
    expect(await used(id)).toEqual([1, 0, 0, 0, 0]);
    expect((await resource(id, 'sorcery_points'))?.available).toBe(0);
    await expect(createSlot(db, id, 1)).rejects.toMatchObject({ code: 'no_resource_available' });
    expect(await used(id)).toEqual([1, 0, 0, 0, 0]);
    await convertSlot(db, id, 2);
    expect(await used(id)).toEqual([1, 1, 0, 0, 0]);
    expect((await resource(id, 'sorcery_points'))?.available).toBe(2);
    await convertSlot(db, id, 2);
    expect((await resource(id, 'sorcery_points'))?.available).toBe(3);
    await expect(convertSlot(db, id, 2)).rejects.toMatchObject({ code: 'no_slot_available' });
  });

  it('asks for the level of the 2024 table', async () => {
    const id = await make([{ classId: 'sorcerer', level: 2 }, { classId: 'wizard', level: 4 }]);
    await spend(id, 2);
    await expect(createSlot(db, id, 2)).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

describe('session values', () => {
  it('changes inspiration, XP and feature uses, and undoes them', async () => {
    const id = await make([{ classId: 'monk', level: 2 }], { xp: 50, features: [{ name: 'A', maxUses: 1 }] });
    const before = await takePlaySnapshot(db, id);
    const feature = (await getCharacter(db, id))!.features[0].id;
    await setInspiration(db, id, true);
    expect(await changeXp(db, id, 300)).toBe(true);
    expect(await changeFeatureUses(db, id, feature, 1)).toBe(true);
    expect(await changeFeatureUses(db, id, feature, 1)).toBe(false);
    expect(await getCharacter(db, id)).toMatchObject({ inspiration: true, xp: 350, features: [{ usesSpent: 1 }] });
    expect(await changeXp(db, id, -999)).toBe(true);
    expect(await changeXp(db, id, -1)).toBe(false);
    await restorePlaySnapshot(db, id, before);
    expect(await getCharacter(db, id)).toMatchObject({ inspiration: false, xp: 50, features: [{ usesSpent: 0 }] });
  });

  it('starts a new session with everything back but inspiration and XP', async () => {
    const id = await make([{ classId: 'monk', level: 4, hitDiceUsed: 4 }], {
      edition: '2014', hpMax: 20, hpCurrent: 0, hpTemp: 2, deathSaveFailures: 2, xp: 9, inspiration: true, features: [{ name: 'A', maxUses: 2 }],
    });
    await spendClassResource(db, id, 'focus_points', 3);
    const feature = (await getCharacter(db, id))!.features[0].id;
    await changeFeatureUses(db, id, feature, 1);
    await startNewSession(db, id);
    expect(await getCharacter(db, id)).toMatchObject({
      hpCurrent: 20, hpTemp: 0, deathSaves: { successes: 0, failures: 0 }, xp: 9, inspiration: true,
      classes: [{ hitDiceUsed: 0 }], features: [{ usesSpent: 0 }],
    });
    expect((await resource(id, 'focus_points'))?.used).toBe(0);
  });
});
