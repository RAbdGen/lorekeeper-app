import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { listCharacterSpells } from '../characterSpells';
import { getCharacter, listCharacters, updateCharacter } from '../characters';
import { getSchemaVersion, latestSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';
import { getSpellSlots } from '../spellSlots';

let db: NodeSqliteDatabase;

beforeEach(() => {
  db = new NodeSqliteDatabase();
});

afterEach(() => db.close());

/** A v2 database as the previous app version left it, written with raw SQL of the v2 schema. */
async function seedV2(): Promise<{ wizardId: number; warlockId: number; spellId: number }> {
  await migrateDatabase(db, MIGRATIONS.slice(0, 2));
  expect(await getSchemaVersion(db)).toBe(2);
  const wizard = await db.runAsync(
    `INSERT INTO characters (name, species, background, alignment, strength, dexterity, constitution,
       intelligence, wisdom, charisma, hp_max, hp_current, hp_temp, notes, portrait_uri, pact_slots_used,
       created_at, updated_at)
     VALUES ('Elowen', 'Elf', 'Sage', 'chaotic-good', 8, 14, 13, 17, 12, 10, 22, 9, 3, 'Notes v2',
       'file:///p.jpg', 0, '2025-01-01T00:00:00.000Z', '2025-06-01T00:00:00.000Z')`,
    [],
  );
  const warlock = await db.runAsync(
    "INSERT INTO characters (name, hp_max, hp_current, pact_slots_used) VALUES ('Morn', 30, 30, 1)",
    [],
  );
  await db.runAsync(
    "INSERT INTO character_classes (character_id, class, subclass, level, position) VALUES (?, 'wizard', 'Evoker', 4, 0)",
    [wizard.lastInsertRowId],
  );
  await db.runAsync(
    "INSERT INTO character_classes (character_id, class, level, position) VALUES (?, 'fighter', 1, 1)",
    [wizard.lastInsertRowId],
  );
  await db.runAsync("INSERT INTO character_classes (character_id, class, level, position) VALUES (?, 'warlock', 3, 0)", [
    warlock.lastInsertRowId,
  ]);
  await db.runAsync(
    "INSERT INTO spells (slug, level, school, source, edition) VALUES ('test-spark', 1, 'evocation', 'srd', '2024')",
    [],
  );
  const spell = await db.getFirstAsync<{ id: number }>("SELECT id FROM spells WHERE slug = 'test-spark'", []);
  await db.runAsync(
    `INSERT INTO spell_translations (spell_id, locale, name, casting_time, spell_range, duration, description)
     VALUES (?, 'en', 'Test Spark', 'Action', '30 feet', 'Instantaneous', 'x')`,
    [spell!.id],
  );
  await db.runAsync(
    "INSERT INTO character_spells (character_id, spell_id, status, source_class) VALUES (?, ?, 'prepared', 'wizard')",
    [wizard.lastInsertRowId, spell!.id],
  );
  await db.runAsync('INSERT INTO character_spell_slots (character_id, slot_level, used) VALUES (?, 1, 3), (?, 2, 1)', [
    wizard.lastInsertRowId,
    wizard.lastInsertRowId,
  ]);
  await db.runAsync("INSERT INTO app_meta (key, value) VALUES ('srd_spells_version', 'x')", []);
  return { wizardId: wizard.lastInsertRowId, warlockId: warlock.lastInsertRowId, spellId: spell!.id };
}

describe('migration v3 (character sheet)', () => {
  it('keeps every v2 row and value, with neutral defaults for the new fields', async () => {
    const { wizardId, warlockId, spellId } = await seedV2();
    const before = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM characters ORDER BY id', []);

    expect(await migrateDatabase(db)).toBe(latestSchemaVersion());

    // Every v2 column of every row is unchanged.
    const after = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM characters ORDER BY id', []);
    expect(after).toHaveLength(2);
    after.forEach((row, i) => expect(row).toMatchObject(before[i]));
    expect(await db.getAllAsync('SELECT character_id, slot_level, used FROM character_spell_slots ORDER BY slot_level', [])).toEqual([
      { character_id: wizardId, slot_level: 1, used: 3 },
      { character_id: wizardId, slot_level: 2, used: 1 },
    ]);
    expect(await db.getFirstAsync('SELECT value FROM app_meta', [])).toEqual({ value: 'x' });
    expect(await db.getAllAsync('PRAGMA foreign_key_check', [])).toEqual([]);
    expect(await db.getFirstAsync('PRAGMA integrity_check', [])).toEqual({ integrity_check: 'ok' });

    const wizard = await getCharacter(db, wizardId);
    expect(wizard).toMatchObject({
      name: 'Elowen',
      species: 'Elf',
      background: 'Sage',
      alignment: 'chaotic-good',
      edition: '2024',
      abilities: { strength: 8, dexterity: 14, constitution: 13, intelligence: 17, wisdom: 12, charisma: 10 },
      hpMax: 22,
      hpCurrent: 9,
      hpTemp: 3,
      notes: 'Notes v2',
      portraitUri: 'file:///p.jpg',
      xp: 0,
      armorClassOverride: null,
      speedFt: 30,
      initiativeBonus: 0,
      passivePerceptionOverride: null,
      inspiration: false,
      deathSaves: { successes: 0, failures: 0 },
      coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
      equipment: '',
      features: [],
      attacks: [],
      proficiencies: { language: [], weapon: [], armor: [], tool: [] },
      level: 5,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-06-01T00:00:00.000Z',
    });
    expect(wizard!.classes.map((c) => [c.classId, c.subclass, c.level, c.hitDiceUsed])).toEqual([
      ['wizard', 'Evoker', 4, 0],
      ['fighter', null, 1, 0],
    ]);
    expect(Object.values(wizard!.skills).every((s) => s.rank === 0 && s.override === null)).toBe(true);
    expect(wizard!.slotOverrides.slots.every((s) => s === null)).toBe(true);

    const spells = await listCharacterSpells(db, wizardId, 'en');
    expect(spells.map((s) => [s.spellId, s.status, s.sourceClass])).toEqual([[spellId, 'prepared', 'wizard']]);

    // Used slots still count against the (unchanged) maximums.
    const slots = await getSpellSlots(db, wizardId);
    expect(slots.slots.slice(0, 2).map((s) => [s.max, s.used, s.available])).toEqual([
      [4, 3, 1],
      [3, 1, 2],
    ]);
    expect((await getSpellSlots(db, warlockId)).pact).toMatchObject({ max: 2, used: 1, available: 1 });

    expect((await listCharacters(db)).map((c) => c.name).sort()).toEqual(['Elowen', 'Morn']);
  });

  it('lets the new fields be written on a migrated character', async () => {
    const { wizardId } = await seedV2();
    await migrateDatabase(db);
    const updated = await updateCharacter(db, wizardId, {
      edition: '2014',
      skills: { arcana: { rank: 2 } },
      features: [{ name: 'Arcane Recovery', maxUses: 1, recovery: 'long_rest', source: 'class' }],
    });
    expect(updated.edition).toBe('2014');
    expect(updated.skills.arcana).toEqual({ rank: 2, override: null });
    expect(updated.features[0]).toMatchObject({ name: 'Arcane Recovery', usesSpent: 0, recovery: 'long_rest' });
    expect(updated.hpCurrent).toBe(9);
  });
});
