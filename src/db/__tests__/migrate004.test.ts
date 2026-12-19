import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { listCharacterSpells } from '../characterSpells';
import { createCharacter, duplicateCharacter, getCharacter, updateCharacter } from '../characters';
import { getSchemaVersion, latestSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';
import { getSpellSlots } from '../spellSlots';

let db: NodeSqliteDatabase;

beforeEach(() => {
  db = new NodeSqliteDatabase();
});

afterEach(() => db.close());

/** A v3 database as the previous app version left it: sheets with overrides, spells and slots. */
async function seedV3() {
  await migrateDatabase(db, MIGRATIONS.slice(0, 3));
  expect(await getSchemaVersion(db)).toBe(3);
  const elf = await db.runAsync(
    `INSERT INTO characters (name, species, edition, hp_max, hp_current, ac_override, speed_ft, gp, backstory,
       pact_slots_max_override, pact_slot_level_override)
     VALUES ('Elowen', 'Elf', '2014', 22, 9, 17, 35, 120, 'Synthetic backstory', 2, 3)`,
    [],
  );
  const human = await db.runAsync("INSERT INTO characters (name, hp_max, hp_current) VALUES ('Brann', 30, 30)", []);
  const elfId = elf.lastInsertRowId;
  await db.runAsync(
    "INSERT INTO character_classes (character_id, class, level, position, spell_save_dc_override) VALUES (?, 'wizard', 4, 0, 15)",
    [elfId],
  );
  await db.runAsync(
    "INSERT INTO character_skills (character_id, skill, proficiency, bonus_override) VALUES (?, 'arcana', 2, 9)",
    [elfId],
  );
  await db.runAsync('INSERT INTO character_spell_slots (character_id, slot_level, used) VALUES (?, 1, 3)', [elfId]);
  await db.runAsync(
    "INSERT INTO spells (slug, level, school, source, edition, imported_at) VALUES ('imported-old-spark', 1, 'evocation', 'imported', '2014', '2025-01-01T00:00:00.000Z')",
    [],
  );
  const spell = await db.getFirstAsync<{ id: number }>("SELECT id FROM spells WHERE slug = 'imported-old-spark'", []);
  await db.runAsync(
    `INSERT INTO spell_translations (spell_id, locale, name, casting_time, spell_range, duration, description)
     VALUES (?, 'en', 'Old Spark', 'Action', '30 feet', 'Instantaneous', 'x')`,
    [spell!.id],
  );
  await db.runAsync(
    "INSERT INTO character_spells (character_id, spell_id, status, source_class) VALUES (?, ?, 'prepared', 'wizard')",
    [elfId, spell!.id],
  );
  return { elfId, humanId: human.lastInsertRowId, spellId: spell!.id };
}

describe('migration v4 (spell ruleset)', () => {
  it('keeps every v3 row and value, and starts the new column equal to each edition', async () => {
    const { elfId, humanId, spellId } = await seedV3();
    const before = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM characters ORDER BY id', []);
    const classesBefore = await db.getAllAsync('SELECT * FROM character_classes ORDER BY id', []);
    const skillsBefore = await db.getAllAsync('SELECT * FROM character_skills', []);

    expect(await migrateDatabase(db)).toBe(latestSchemaVersion());

    const after = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM characters ORDER BY id', []);
    expect(after).toHaveLength(2);
    after.forEach((row, i) => expect(row).toMatchObject(before[i]));
    // Elowen is 2014, Brann defaults to 2024: the ruleset follows the edition.
    expect(after.map((r) => r.spell_ruleset)).toEqual(['2014', '2024']);
    // Later migrations may add columns (v6: subclass_ref): every v3 value is still there.
    expect(await db.getAllAsync('SELECT * FROM character_classes ORDER BY id', [])).toEqual(
      (classesBefore as Record<string, unknown>[]).map((row) => expect.objectContaining(row)),
    );
    expect(await db.getAllAsync('SELECT * FROM character_skills', [])).toEqual(skillsBefore);
    expect(await db.getAllAsync('SELECT slot_level, used FROM character_spell_slots', [])).toEqual([
      { slot_level: 1, used: 3 },
    ]);

    const elf = await getCharacter(db, elfId);
    expect(elf).toMatchObject({
      edition: '2014',
      spellRuleset: '2014',
      armorClassOverride: 17,
      speedFt: 35,
      backstory: 'Synthetic backstory',
    });
    expect((await getCharacter(db, humanId))!.spellRuleset).toBe('2024');
    expect(elf!.skills.arcana).toEqual({ rank: 2, override: 9 });
    expect((await listCharacterSpells(db, elfId, 'en')).map((s) => s.spellId)).toEqual([spellId]);
    expect((await getSpellSlots(db, elfId)).slots[0].used).toBe(3);
  });

  it('rejects an unknown ruleset in the database and in the repository', async () => {
    await migrateDatabase(db);
    await expect(db.runAsync("INSERT INTO characters (name, spell_ruleset) VALUES ('x', 'nope')", [])).rejects.toThrow();
    const c = await createCharacter(db, { name: 'Bran' });
    await expect(updateCharacter(db, c.id, { spellRuleset: 'nope' as never })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    expect((await getCharacter(db, c.id))!.spellRuleset).toBe('2024');
  });

  it('creates, updates and duplicates with the ruleset, independently of the edition', async () => {
    await migrateDatabase(db);
    const c = await createCharacter(db, { name: 'Bran', edition: '2024', spellRuleset: 'homebrew' });
    expect(c).toMatchObject({ edition: '2024', spellRuleset: 'homebrew' });
    expect((await duplicateCharacter(db, c.id, { locale: 'en' })).spellRuleset).toBe('homebrew');

    const updated = await updateCharacter(db, c.id, { spellRuleset: '2014' });
    expect(updated).toMatchObject({ edition: '2024', spellRuleset: '2014' });
    const copy = await duplicateCharacter(db, c.id, { locale: 'fr' });
    expect(copy).toMatchObject({ edition: '2024', spellRuleset: '2014' });
    expect((await createCharacter(db, { name: 'Default' })).spellRuleset).toBe('2024');
  });
});
