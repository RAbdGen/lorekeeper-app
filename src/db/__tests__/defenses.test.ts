import { NO_DEFENSES } from '../../rules/defenses';
import { emptyBackupDb } from '../../test-utils/backupFixture';
import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { createCharacter, duplicateCharacter, getCharacter, updateCharacter } from '../characters';
import { createCustomOrigin, getCustomOrigin, updateCustomOrigin } from '../customOrigins';
import { migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';
import { changeDefenses, restorePlaySnapshot, takePlaySnapshot } from '../play';
import { longRest } from '../spellSlots';

let db: NodeSqliteDatabase;
beforeEach(async () => {
  db = await emptyBackupDb();
});
afterEach(() => db.close());

const ring = { name: 'Anneau test', kind: 'bonus' as const, value: 1, on: true };

it('are changed in play, undone exactly, and lose their spells with a Long Rest', async () => {
  const { id } = await createCharacter(db, { name: 'Tamsin', hpMax: 10, defenses: { ...NO_DEFENSES, armor: 'leather-armor' } });
  const read = async () => (await getCharacter(db, id))!.defenses;
  const before = await takePlaySnapshot(db, id);
  // Two quick taps: each one starts from what the other wrote.
  await Promise.all([changeDefenses(db, id, (d) => ({ ...d, shield: !d.shield })), changeDefenses(db, id, (d) => ({ ...d, spells: ['haste'], effects: [ring] }))]);
  const all = { armor: 'leather-armor', shield: true, spells: ['haste'], effects: [ring] };
  expect(await read()).toEqual(all);
  expect((await duplicateCharacter(db, id, { locale: 'fr' })).defenses).toEqual(all);
  await longRest(db, id);
  expect(await read()).toEqual({ ...all, spells: [] });
  await restorePlaySnapshot(db, id, before);
  expect(await read()).toEqual({ ...NO_DEFENSES, armor: 'leather-armor' });
  await expect(changeDefenses(db, id, (d) => ({ ...d, effects: [{ ...ring, value: 99 }] }))).rejects.toMatchObject({ code: 'invalid_input' });
  await expect(updateCharacter(db, id, { defenses: { ...NO_DEFENSES, armor: 'X 1' } })).rejects.toMatchObject({ code: 'invalid_input' });
  // A change of something else leaves them alone.
  await updateCharacter(db, id, { name: 'Tam' });
  expect((await read()).armor).toBe('leather-armor');
});

it('schema 18 keeps the characters and the species of before, with nothing worn and no increase', async () => {
  const old = new NodeSqliteDatabase();
  try {
    await migrateDatabase(old, MIGRATIONS.slice(0, 17));
    const { id } = await createCharacter(old, { name: 'Tamsin', hpMax: 10 });
    const species = await createCustomOrigin(old, { kind: 'species', name: { fr: 'Peuple test' } });
    await migrateDatabase(old);
    expect(await getCharacter(old, id)).toMatchObject({ name: 'Tamsin', hpMax: 10, defenses: NO_DEFENSES });
    expect(await getCustomOrigin(old, species.id)).toMatchObject({ name: { fr: 'Peuple test' }, abilityBonuses: {}, spells: [] });
  } finally {
    old.close();
  }
});

it('a species of the user holds increases and spells, a background neither', async () => {
  const { id } = await createCustomOrigin(db, { kind: 'species_option', parentRef: 'srd:2014:elf', name: { fr: 'Elfe test' }, abilityBonuses: { dexterity: 1 }, spells: [{ slug: 'test-bolt', level: 3 }] });
  expect(await updateCustomOrigin(db, id, { name: { fr: 'Elfe' } })).toMatchObject({ abilityBonuses: { dexterity: 1 }, spells: [{ slug: 'test-bolt', level: 3 }] });
  for (const abilityBonuses of [{ dexterity: 5 }, { dexterity: 0 }, { luck: 1 } as never]) {
    await expect(updateCustomOrigin(db, id, { abilityBonuses })).rejects.toMatchObject({ code: 'invalid_input' });
  }
  const refused = [{ abilityBonuses: { strength: 1 } }, { spells: [{ slug: 'test-bolt', level: 1 }] }];
  for (const extra of refused) await expect(createCustomOrigin(db, { kind: 'background', name: { fr: 'X' }, ...extra })).rejects.toMatchObject({ code: 'invalid_input' });
});
