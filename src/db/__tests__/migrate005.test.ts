import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { listCharacterSpells } from '../characterSpells';
import { getCharacter } from '../characters';
import { getSchemaVersion, latestSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';
import { getSpellBySlug } from '../spells';

let db: NodeSqliteDatabase;

beforeEach(() => {
  db = new NodeSqliteDatabase();
});

afterEach(() => db.close());

const rows = (sql: string) => db.getAllAsync<Record<string, unknown>>(sql, []);

/** A v4 database as the previous app version left it: SRD, custom and imported spells, a character who knows them. */
async function seedV4() {
  await migrateDatabase(db, MIGRATIONS.slice(0, 4));
  expect(await getSchemaVersion(db)).toBe(4);
  const spell = async (slug: string, source: string, edition: string, extra = '', params: (string | number)[] = []) => {
    const run = await db.runAsync(
      `INSERT INTO spells (slug, level, school, ritual, concentration, component_v, component_s, source, edition ${extra ? ', ' + extra.split('|')[0] : ''})
       VALUES (?, 2, 'evocation', 1, 1, 1, 1, ?, ? ${extra ? ', ' + extra.split('|')[1] : ''})`,
      [slug, source, edition, ...params],
    );
    for (const locale of ['en', 'fr']) {
      await db.runAsync(
        `INSERT INTO spell_translations (spell_id, locale, name, casting_time, spell_range, duration, description, higher_levels)
         VALUES (?, ?, ?, 'Action', '30 feet', 'Instantaneous', ?, 'More')`,
        [run.lastInsertRowId, locale, `${slug} ${locale}`, `Text of ${slug}\n| a | b`],
      );
    }
    await db.runAsync("INSERT INTO spell_classes (spell_id, class) VALUES (?, 'wizard'), (?, 'sorcerer')", [
      run.lastInsertRowId,
      run.lastInsertRowId,
    ]);
    return run.lastInsertRowId;
  };
  const fireball = await spell('fireball', 'srd', '2024');
  const alarm = await spell('alarm', 'srd', '2024');
  const custom = await spell('custom-my-fireball', 'custom', '2024', 'base_spell_id|?', [fireball]);
  const imported = await spell(
    'imported-2014-fireball',
    'imported',
    '2014',
    "base_spell_id, source_url, imported_at|?, 'https://example.org/fb', '2025-01-01T00:00:00.000Z'",
    [fireball],
  );
  const hero = await db.runAsync(
    "INSERT INTO characters (name, spell_ruleset, edition, hp_max, hp_current) VALUES ('Elowen', 'homebrew', '2014', 22, 9)",
    [],
  );
  await db.runAsync("INSERT INTO character_classes (character_id, class, level) VALUES (?, 'wizard', 5)", [hero.lastInsertRowId]);
  for (const [id, status] of [
    [fireball, 'prepared'],
    [alarm, 'known'],
    [custom, 'prepared'],
    [imported, 'known'],
  ] as const) {
    await db.runAsync("INSERT INTO character_spells (character_id, spell_id, status, source_class) VALUES (?, ?, ?, 'wizard')", [
      hero.lastInsertRowId,
      id,
      status,
    ]);
  }
  return { fireball, alarm, custom, imported, hero: hero.lastInsertRowId };
}

describe('migration v5 (SRD 2014 spells)', () => {
  it('rebuilds spells without losing or changing anything, and keeps every id', async () => {
    const ids = await seedV4();
    const tables = ['spells', 'spell_classes', 'spell_translations', 'character_spells', 'characters', 'character_classes'];
    const before = Object.fromEntries(
      await Promise.all(tables.map(async (t) => [t, await rows(`SELECT * FROM ${t} ORDER BY 1, 2`)] as const)),
    );
    expect(before.spells).toHaveLength(4);

    expect(await migrateDatabase(db)).toBe(latestSchemaVersion());

    // Later migrations may add columns (v6: origin refs): every v4 value is still there, unchanged.
    for (const t of tables) {
      expect(await rows(`SELECT * FROM ${t} ORDER BY 1, 2`)).toEqual(before[t].map((row) => expect.objectContaining(row)));
    }
    expect(await rows('PRAGMA foreign_key_check')).toEqual([]);
    const fk = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys', []);
    expect(fk?.foreign_keys).toBe(1);

    // The sheet, its spells and the links between the spells are still there.
    expect(await getCharacter(db, ids.hero)).toMatchObject({ name: 'Elowen', spellRuleset: 'homebrew', edition: '2014' });
    const known = await listCharacterSpells(db, ids.hero, 'en');
    expect(known.map((s) => s.spell.name).sort()).toEqual(
      ['alarm en', 'custom-my-fireball en', 'fireball en', 'imported-2014-fireball en'],
    );
    expect(await getSpellBySlug(db, 'custom-my-fireball', 'en')).toMatchObject({ baseSpellId: ids.fireball, source: 'custom' });
    expect(await getSpellBySlug(db, 'imported-2014-fireball', 'en')).toMatchObject({
      baseSpellId: ids.fireball,
      edition: '2014',
      sourceUrl: 'https://example.org/fb',
    });
  });

  it('recreates the indexes and the trigger of v1 on the new table', async () => {
    await migrateDatabase(db);
    const indexes = await rows("SELECT name FROM sqlite_schema WHERE type = 'index' AND tbl_name = 'spells' AND name NOT LIKE 'sqlite_%' ORDER BY name");
    expect(indexes.map((r) => r.name)).toEqual([
      'spells_base_spell_idx',
      'spells_level_idx',
      'spells_school_idx',
      'spells_source_url_idx',
    ]);
    const triggers = await rows("SELECT name FROM sqlite_schema WHERE type = 'trigger' AND tbl_name = 'spells'");
    expect(triggers.map((r) => r.name)).toEqual(['spells_source_immutable']);
    expect(await rows("SELECT name FROM sqlite_schema WHERE name LIKE 'spells_v5%'")).toEqual([]);
    await db.runAsync("INSERT INTO spells (slug, level, school, source, edition) VALUES ('alpha', 1, 'evocation', 'srd', '2024')", []);
    await expect(db.runAsync("UPDATE spells SET source = 'custom' WHERE slug = 'alpha'", [])).rejects.toThrow(/immutable/);
  });

  it('still points the other tables at spells: cascade, restrict and set-null behave as in v4', async () => {
    const ids = await seedV4();
    await migrateDatabase(db);
    const list = async (table: string) =>
      (await rows(`PRAGMA foreign_key_list(${table})`)).map((r) => [r.from, r.table, r.on_delete]);
    expect(await list('spell_classes')).toEqual([['spell_id', 'spells', 'CASCADE']]);
    expect(await list('spell_translations')).toEqual([['spell_id', 'spells', 'CASCADE']]);
    expect(await list('character_spells')).toEqual(
      expect.arrayContaining([['spell_id', 'spells', 'RESTRICT']]),
    );
    expect(await list('spells')).toEqual([['base_spell_id', 'spells', 'SET NULL']]);

    // A spell on a sheet cannot be deleted; an unused one takes its classes and text with it.
    await expect(db.runAsync('DELETE FROM spells WHERE id = ?', [ids.fireball])).rejects.toThrow(/FOREIGN KEY/);
    await db.runAsync('DELETE FROM character_spells WHERE spell_id = ?', [ids.fireball]);
    await db.runAsync('DELETE FROM spells WHERE id = ?', [ids.fireball]);
    expect(await rows(`SELECT * FROM spell_classes WHERE spell_id = ${ids.fireball}`)).toEqual([]);
    expect(await rows(`SELECT * FROM spell_translations WHERE spell_id = ${ids.fireball}`)).toEqual([]);
    expect(await rows(`SELECT base_spell_id FROM spells WHERE id IN (${ids.custom}, ${ids.imported})`)).toEqual([
      { base_spell_id: null },
      { base_spell_id: null },
    ]);
  });

  it('accepts SRD spells of the 2014 edition with the srd51- prefix, and only those', async () => {
    await migrateDatabase(db);
    const insert = (slug: string, source: string, edition: string) =>
      db.runAsync(
        `INSERT INTO spells (slug, level, school, source, edition, imported_at) VALUES (?, 1, 'evocation', ?, ?, ${source === 'imported' ? "'2025-01-01T00:00:00.000Z'" : 'NULL'})`,
        [slug, source, edition],
      );
    await insert('srd51-fireball', 'srd', '2014');
    await insert('fireball', 'srd', '2024');
    // The two editions are rows of their own.
    expect(await rows("SELECT slug, edition FROM spells ORDER BY slug")).toEqual([
      { slug: 'fireball', edition: '2024' },
      { slug: 'srd51-fireball', edition: '2014' },
    ]);
    await expect(insert('srd51-other', 'srd', '2024')).rejects.toThrow(/CHECK/);
    await expect(insert('other', 'srd', '2014')).rejects.toThrow(/CHECK/);
    // The prefix of 2014 SRD spells is not a way into the user namespaces, and users cannot take it.
    await expect(insert('custom-x', 'srd', '2024')).rejects.toThrow(/CHECK/);
    await expect(insert('srd51-mine', 'custom', '2014')).rejects.toThrow(/CHECK/);
    await expect(insert('srd51-mine', 'imported', '2014')).rejects.toThrow(/CHECK/);
    await insert('imported-2014-fireball', 'imported', '2014');
  });

  it('is atomic: a v4 database stays a v4 database when the rebuild fails', async () => {
    const ids = await seedV4();
    // A row the new rule cannot hold: an SRD spell of the 2014 edition whose slug has no prefix (impossible through v4's CHECK).
    // Simulate a failure inside the rebuild instead, by making the copy violate the new CHECK.
    await db.runAsync('PRAGMA ignore_check_constraints = ON', []);
    await db.runAsync("UPDATE spells SET edition = '2014' WHERE id = ?", [ids.alarm]);
    await db.runAsync('PRAGMA ignore_check_constraints = OFF', []);
    await expect(migrateDatabase(db)).rejects.toThrow(/CHECK/);
    expect(await getSchemaVersion(db)).toBe(4);
    expect(await rows('SELECT slug FROM spells ORDER BY id')).toHaveLength(4);
    expect(await rows("SELECT name FROM sqlite_schema WHERE name = 'spells_v5'")).toEqual([]);
    const fk = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys', []);
    expect(fk?.foreign_keys).toBe(1);
  });
});
