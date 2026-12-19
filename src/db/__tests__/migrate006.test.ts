import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { getCharacter, listCharacters } from '../characters';
import { getSchemaVersion, latestSchemaVersion, migrateDatabase } from '../migrate';
import { MIGRATIONS } from '../migrations';

let db: NodeSqliteDatabase;

beforeEach(() => {
  db = new NodeSqliteDatabase();
});

afterEach(() => db.close());

const rows = (sql: string) => db.getAllAsync<Record<string, unknown>>(sql, []);
const run = (sql: string, params: (string | number | null)[] = []) => db.runAsync(sql, params);

/**
 * A v5 database as the previous app version left it: a 2024 character typed by hand and two 2014 sheets
 * imported from AideDD (synthetic values), with free-text species, background and subclasses, skills,
 * features and spells.
 */
async function seedV5() {
  await migrateDatabase(db, MIGRATIONS.slice(0, 5));
  expect(await getSchemaVersion(db)).toBe(5);
  const hand = await run(
    `INSERT INTO characters (name, species, background, edition, spell_ruleset, hp_max, hp_current, speed_ft)
     VALUES ('Aria', 'Elfe', 'Sage', '2024', '2024', 18, 12, 30)`,
  );
  const imported = await run(
    `INSERT INTO characters (name, species, background, edition, spell_ruleset, hp_max, hp_current, ac_override, speed_ft)
     VALUES ('Brann', 'Elfe test', 'Historique test', '2014', '2014', 31, 31, 15, 35)`,
  );
  const second = await run(
    `INSERT INTO characters (name, species, background, edition, spell_ruleset, hp_max, hp_current)
     VALUES ('Cael', 'Nain des collines', 'Acolyte', '2014', 'homebrew', 40, 2)`,
  );
  await run("INSERT INTO character_classes (character_id, class, subclass, level, position) VALUES (?, 'wizard', 'École d''évocation', 5, 0)", [
    hand.lastInsertRowId,
  ]);
  await run("INSERT INTO character_classes (character_id, class, subclass, level, position) VALUES (?, 'ranger', 'Chasseur', 4, 0)", [
    imported.lastInsertRowId,
  ]);
  await run("INSERT INTO character_classes (character_id, class, level, position) VALUES (?, 'rogue', 1, 1)", [
    imported.lastInsertRowId,
  ]);
  await run("INSERT INTO character_classes (character_id, class, subclass, level, position) VALUES (?, 'cleric', 'Domaine de la Vie', 6, 0)", [
    second.lastInsertRowId,
  ]);
  await run("INSERT INTO character_skills (character_id, skill, proficiency, bonus_override) VALUES (?, 'stealth', 2, 9)", [
    imported.lastInsertRowId,
  ]);
  await run(
    "INSERT INTO character_features (character_id, name, description, source) VALUES (?, 'Pas léger', 'Texte', 'species')",
    [imported.lastInsertRowId],
  );
  return { hand: hand.lastInsertRowId, imported: imported.lastInsertRowId, second: second.lastInsertRowId };
}

describe('migration v6 (origin refs and custom origins)', () => {
  it('keeps every v5 row and value, free texts included, with NULL refs', async () => {
    const ids = await seedV5();
    const tables = ['characters', 'character_classes', 'character_skills', 'character_features'];
    const before = Object.fromEntries(await Promise.all(tables.map(async (t) => [t, await rows(`SELECT * FROM ${t} ORDER BY 1, 2`)] as const)));

    expect(await migrateDatabase(db)).toBe(latestSchemaVersion());
    expect(await getSchemaVersion(db)).toBe(latestSchemaVersion());

    for (const table of tables) {
      const after = await rows(`SELECT * FROM ${table} ORDER BY 1, 2`);
      expect(after).toHaveLength(before[table].length);
      after.forEach((row, i) => expect(row).toMatchObject(before[table][i]));
    }
    const refs = await rows('SELECT species_ref, species_option_ref, background_ref FROM characters');
    expect(refs.every((r) => r.species_ref === null && r.species_option_ref === null && r.background_ref === null)).toBe(true);
    const subclassRefs = await rows('SELECT subclass_ref FROM character_classes');
    expect(subclassRefs.every((r) => r.subclass_ref === null)).toBe(true);
    expect(await rows('SELECT * FROM custom_origins')).toEqual([]);
    expect(await rows('PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    expect(await rows('PRAGMA foreign_key_check')).toEqual([]);

    const brann = await getCharacter(db, ids.imported);
    expect(brann).toMatchObject({
      species: 'Elfe test',
      background: 'Historique test',
      speciesRef: null,
      speciesOptionRef: null,
      backgroundRef: null,
      edition: '2014',
      armorClassOverride: 15,
      speedFt: 35,
    });
    expect(brann?.classes.map((c) => [c.classId, c.subclass, c.subclassRef])).toEqual([
      ['ranger', 'Chasseur', null],
      ['rogue', null, null],
    ]);
    expect((await listCharacters(db)).map((c) => c.species).sort()).toEqual(['Elfe', 'Elfe test', 'Nain des collines']);
  });

  it('keeps the v5 texts as originals, apart from the text a choice replaces', async () => {
    const { hand, imported, second } = await seedV5();
    await run("INSERT INTO characters (name, species) VALUES ('Vide', '  ')");
    const before = await rows('SELECT id, updated_at FROM characters ORDER BY id');
    await migrateDatabase(db);
    expect((await getCharacter(db, hand))?.originals).toEqual({ species: 'Elfe', background: 'Sage', subclasses: { wizard: 'École d\'évocation' } });
    expect((await getCharacter(db, imported))?.originals).toEqual({
      species: 'Elfe test',
      background: 'Historique test',
      subclasses: { ranger: 'Chasseur' },
    });
    expect((await getCharacter(db, second))?.originals.subclasses).toEqual({ cleric: 'Domaine de la Vie' });
    // Nothing for an empty text, no change of the characters themselves.
    expect(await rows('SELECT character_id FROM character_original_texts')).toHaveLength(3 + 3 + 3);
    expect(await rows('SELECT id, updated_at FROM characters ORDER BY id')).toEqual(before);
    // Written once, gone only with the character.
    await expect(run("UPDATE character_original_texts SET text = 'x'")).rejects.toThrow(/never replaced/);
    await expect(
      run("INSERT INTO character_original_texts (character_id, field, class_id, text) VALUES (?, 'species', 'wizard', 'x')", [hand]),
    ).rejects.toThrow();
    await run('DELETE FROM characters WHERE id = ?', [hand]);
    expect(await rows('SELECT character_id FROM character_original_texts')).toHaveLength(3 + 3);
  });

  it('accepts only well-formed refs (CHECK)', async () => {
    const { hand } = await seedV5();
    await migrateDatabase(db);
    const set = (column: string, value: string) => run(`UPDATE characters SET ${column} = ? WHERE id = ?`, [value, hand]);
    await set('species_ref', 'srd:2024:elf');
    await set('background_ref', 'srd:2014:acolyte');
    await set('species_option_ref', 'srd:2024:elf/high-elf');
    for (const bad of ['elf', 'srd:2020:elf', 'srd:2024:', 'srd:2024:Elf', 'custom:0', 'custom:x', 'custom:', 'srd:2024:elf/drow']) {
      await expect(set('species_ref', bad)).rejects.toThrow();
    }
    for (const bad of ['srd:2024:elf', 'srd:2024:elf/drow/x', 'srd:2024:elf/']) {
      await expect(set('species_option_ref', bad)).rejects.toThrow();
    }
    await expect(
      run("UPDATE character_classes SET subclass_ref = 'srd:2024:evoker/x' WHERE character_id = ?", [hand]),
    ).rejects.toThrow();
  });

  it('only lets a character point to an existing custom origin of the right kind', async () => {
    const { hand, imported } = await seedV5();
    await migrateDatabase(db);
    const species = await run("INSERT INTO custom_origins (kind, name_fr) VALUES ('species', 'Peuple test')");
    const subclass = await run("INSERT INTO custom_origins (kind, class_id, name_en) VALUES ('subclass', 'ranger', 'Test Ranger Path')");
    const lineage = await run(
      "INSERT INTO custom_origins (kind, parent_ref, name_fr) VALUES ('species_option', 'srd:2014:elf', 'Elfe test')",
    );

    await expect(run("UPDATE characters SET species_ref = 'custom:999' WHERE id = ?", [hand])).rejects.toThrow(
      /invalid origin reference/,
    );
    await expect(run(`UPDATE characters SET background_ref = 'custom:${species.lastInsertRowId}' WHERE id = ?`, [hand])).rejects.toThrow(
      /invalid origin reference/,
    );
    await run(`UPDATE characters SET species_ref = 'custom:${species.lastInsertRowId}' WHERE id = ?`, [hand]);

    // An option belongs to its species: the custom lineage hangs under the SRD 2014 elf.
    await expect(
      run(`UPDATE characters SET species_option_ref = 'custom:${lineage.lastInsertRowId}' WHERE id = ?`, [hand]),
    ).rejects.toThrow();
    await run(
      `UPDATE characters SET species_ref = 'srd:2014:elf', species_option_ref = 'custom:${lineage.lastInsertRowId}' WHERE id = ?`,
      [imported],
    );
    await expect(run("UPDATE characters SET species_option_ref = 'srd:2024:dwarf/x' WHERE id = ?", [imported])).rejects.toThrow();
    await expect(run("UPDATE characters SET species_ref = NULL WHERE id = ?", [imported])).rejects.toThrow();

    // A custom subclass only fits a row of its class.
    await expect(
      run(`UPDATE character_classes SET subclass_ref = 'custom:${subclass.lastInsertRowId}' WHERE character_id = ? AND class = 'wizard'`, [hand]),
    ).rejects.toThrow(/invalid subclass reference/);
    await run(
      `UPDATE character_classes SET subclass_ref = 'custom:${subclass.lastInsertRowId}' WHERE character_id = ? AND class = 'ranger'`,
      [imported],
    );
  });

  it('refuses to delete a custom origin in use or with options, and freezes its shape', async () => {
    const { hand } = await seedV5();
    await migrateDatabase(db);
    const species = await run("INSERT INTO custom_origins (kind, name_fr) VALUES ('species', 'Peuple test')");
    const ref = `custom:${species.lastInsertRowId}`;
    const option = await run("INSERT INTO custom_origins (kind, parent_ref, name_fr) VALUES ('species_option', ?, 'Haut')", [ref]);
    await expect(run('DELETE FROM custom_origins WHERE id = ?', [species.lastInsertRowId])).rejects.toThrow(/in use/);
    await run(`UPDATE characters SET species_ref = ?, species_option_ref = 'custom:${option.lastInsertRowId}' WHERE id = ?`, [ref, hand]);
    await expect(run('DELETE FROM custom_origins WHERE id = ?', [option.lastInsertRowId])).rejects.toThrow(/in use/);
    await expect(run("UPDATE custom_origins SET kind = 'background' WHERE id = ?", [species.lastInsertRowId])).rejects.toThrow(
      /immutable/,
    );
    await expect(run("UPDATE custom_origins SET parent_ref = 'srd:2024:elf' WHERE id = ?", [option.lastInsertRowId])).rejects.toThrow(
      /immutable/,
    );
    // Deleting the character frees both.
    await run('DELETE FROM characters WHERE id = ?', [hand]);
    await run('DELETE FROM custom_origins WHERE id = ?', [option.lastInsertRowId]);
    await run('DELETE FROM custom_origins WHERE id = ?', [species.lastInsertRowId]);
    expect(await rows('SELECT * FROM custom_origins')).toEqual([]);
  });

  it('checks the shape of a custom origin', async () => {
    await migrateDatabase(db);
    await expect(run("INSERT INTO custom_origins (kind, name_fr, name_en) VALUES ('species', ' ', '')")).rejects.toThrow();
    await expect(run("INSERT INTO custom_origins (kind, name_fr) VALUES ('subclass', 'Sans classe')")).rejects.toThrow();
    await expect(run("INSERT INTO custom_origins (kind, class_id, name_fr) VALUES ('species', 'wizard', 'X')")).rejects.toThrow();
    await expect(run("INSERT INTO custom_origins (kind, name_fr) VALUES ('species_option', 'Orphelin')")).rejects.toThrow();
    await expect(
      run("INSERT INTO custom_origins (kind, parent_ref, name_fr) VALUES ('species_option', 'custom:42', 'Sans parent')"),
    ).rejects.toThrow(/must name a species/);
    const bg = await run("INSERT INTO custom_origins (kind, name_fr) VALUES ('background', 'Historique perso')");
    await expect(
      run("INSERT INTO custom_origins (kind, parent_ref, name_fr) VALUES ('species_option', ?, 'Sous un historique')", [
        `custom:${bg.lastInsertRowId}`,
      ]),
    ).rejects.toThrow(/must name a species/);
    await expect(run("INSERT INTO custom_origins (kind, edition, name_fr) VALUES ('species', '2020', 'X')")).rejects.toThrow();
  });

  it('never gives the id of a deleted custom origin to another one', async () => {
    await migrateDatabase(db);
    const first = await run("INSERT INTO custom_origins (kind, name_fr) VALUES ('species', 'Peuple test')");
    await run('DELETE FROM custom_origins WHERE id = ?', [first.lastInsertRowId]);
    const second = await run("INSERT INTO custom_origins (kind, name_fr) VALUES ('background', 'Historique test')");
    expect(second.lastInsertRowId).toBeGreaterThan(first.lastInsertRowId);
  });

  it('freezes the id of a custom origin and refuses to replace a row', async () => {
    const { hand } = await seedV5();
    await migrateDatabase(db);
    const { lastInsertRowId: id } = await run("INSERT INTO custom_origins (kind, name_fr) VALUES ('species', 'Peuple test')");
    await run('UPDATE characters SET species_ref = ? WHERE id = ?', [`custom:${id}`, hand]);
    for (const sql of [
      'UPDATE custom_origins SET id = 77 WHERE id = ?',
      'UPDATE custom_origins SET rowid = 77 WHERE id = ?',
      'UPDATE OR REPLACE custom_origins SET id = 77 WHERE id = ?',
    ]) {
      await expect(run(sql, [id])).rejects.toThrow(/immutable/);
    }
    for (const verb of ['REPLACE', 'INSERT', 'INSERT OR IGNORE', 'INSERT OR REPLACE']) {
      await expect(run(`${verb} INTO custom_origins (id, kind, name_fr) VALUES (?, 'background', 'Autre')`, [id])).rejects.toThrow(
        /already exists/,
      );
    }
    await expect(run("INSERT INTO custom_origins (id, kind, name_fr) VALUES (-1, 'background', 'Autre')")).rejects.toThrow();
    expect(await rows('SELECT id, kind, name_fr FROM custom_origins')).toEqual([{ id, kind: 'species', name_fr: 'Peuple test' }]);
    // A free explicit id (a restored backup) and an ordinary insert still work.
    await run("INSERT INTO custom_origins (id, kind, name_fr) VALUES (40, 'background', 'Autre')");
    expect((await run("INSERT INTO custom_origins (kind, name_fr) VALUES ('background', 'Encore')")).lastInsertRowId).toBe(41);
  });

  it('refuses to replace an original text by an insert', async () => {
    const { hand } = await seedV5();
    await migrateDatabase(db);
    for (const verb of ['REPLACE', 'INSERT', 'INSERT OR IGNORE']) {
      await expect(
        run(`${verb} INTO character_original_texts (character_id, field, text) VALUES (?, 'species', 'Autre')`, [hand]),
      ).rejects.toThrow(/never replaced/);
    }
    expect((await getCharacter(db, hand))?.originals.species).toBe('Elfe');
  });
});
