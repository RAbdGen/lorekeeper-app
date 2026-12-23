import { addCharacterSpell } from '../db/characterSpells';
import { createCharacter, setFeaturePinned, updateCharacter } from '../db/characters';
import { createCustomOrigin, updateCustomOrigin } from '../db/customOrigins';
import { migrateDatabase } from '../db/migrate';
import { MIGRATIONS } from '../db/migrations';
import { createCustomSpell, createImportedSpell, getSpellBySlug, upsertSrdSpells } from '../db/spells';
import { expendSpellSlot } from '../db/spellSlots';
import { NodeSqliteDatabase } from './nodeSqlite';

const text = (name: string) => ({
  name,
  castingTime: '1 action',
  range: '30 ft',
  material: null,
  duration: '1 minute',
  description: 'Synthetic text.',
  higherLevels: 'More.',
});

const core = {
  level: 1,
  school: 'evocation' as const,
  ritual: false,
  concentration: true,
  components: { verbal: true, somatic: false, material: false },
  classes: ['wizard' as const],
};

/** A migrated database (to `schema`, by default the latest one) with two synthetic "SRD" spells. */
export async function emptyBackupDb(schema: number = MIGRATIONS.length): Promise<NodeSqliteDatabase> {
  const db = new NodeSqliteDatabase();
  await migrateDatabase(db, MIGRATIONS.slice(0, schema));
  await upsertSrdSpells(db, [
    { ...core, slug: 'test-bolt', translations: { en: text('Test Bolt'), fr: text('Trait test') } },
    { ...core, slug: 'srd51-test-bolt', edition: '2014', translations: { en: text('Old Test Bolt') } },
  ]);
  return db;
}

/**
 * Fills a database with at least one row of every table a backup covers.
 */
export async function fillBackupDb(db: NodeSqliteDatabase): Promise<{ hero: number; other: number }> {
  const species = await createCustomOrigin(db, { kind: 'species', name: { fr: 'Peuple test' }, edition: '2024' });
  const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: species.ref, name: { en: 'Test line' } });
  await createCustomOrigin(db, { kind: 'species_option', parentRef: 'srd:2014:elf', name: { en: 'Unused line' } });
  const background = await createCustomOrigin(db, { kind: 'background', name: { en: 'Test past' }, description: { fr: 'Été.\n• a' } });
  const subclass = await createCustomOrigin(db, { kind: 'subclass', classId: 'wizard', name: { en: 'Test school' } });

  const srd = (await getSpellBySlug(db, 'test-bolt', 'en'))!.id;
  const custom = await createCustomSpell(db, { ...core, translations: { fr: text('Sort « test » 🜁') } });
  const imported = await createImportedSpell(db, {
    ...core,
    edition: '2014',
    baseSpellId: srd,
    sourceUrl: 'https://example.org/spell?x=1',
    translations: { en: text('Imported test') },
  });

  const hero = await createCharacter(db, {
    name: "Test'; DROP TABLE characters; --",
    species: 'Peuple test',
    speciesRef: species.ref,
    speciesOptionRef: option.ref,
    background: 'Test past',
    backgroundRef: background.ref,
    alignment: 'neutral-good',
    edition: '2024',
    spellRuleset: 'homebrew',
    abilities: { strength: 8, intelligence: 18 },
    hpMax: 22,
    hpCurrent: 7,
    hpTemp: 3,
    xp: 1234,
    armorClassOverride: 17,
    inspiration: true,
    deathSaveFailures: 2,
    coins: { gp: 12, cp: 1 },
    equipment: 'Rope',
    notes: 'Line 1\nLine 2 — “quotes”   🐉',
    classes: [
      { classId: 'wizard', level: 3, subclass: 'Test school', subclassRef: subclass.ref, hitDiceUsed: 1 },
      { classId: 'warlock', level: 2, spellSaveDcOverride: 15, spellAttackOverride: 7 },
    ],
    skills: { arcana: { rank: 2, override: 9 } },
    savingThrows: { intelligence: { proficient: true, override: 6 } },
    proficiencies: { language: ['Test tongue', 'Other'], tool: ['Kit'] },
    features: [{ name: 'Trait', description: 'Does things', source: 'class', maxUses: 3, recovery: 'long_rest' }, { name: 'Plain' }],
    attacks: [{ name: 'Staff', attackBonus: 2, damage: '1d6', damageType: 'blunt' }],
    slotOverrides: { slots: [4, 2, null, null, null, null, null, null, null], pact: { max: 2, slotLevel: 1 } },
    originals: { species: 'Typed species', background: null, subclasses: { wizard: 'Typed school', bard: 'Gone class' } },
  });
  await addCharacterSpell(db, hero.id, { spellId: custom, status: 'prepared', sourceClass: 'wizard' });
  await addCharacterSpell(db, hero.id, { spellId: srd, status: 'known', sourceClass: null });
  await addCharacterSpell(db, hero.id, { spellId: imported, status: 'always_prepared', sourceClass: 'warlock' });
  await expendSpellSlot(db, hero.id, 1);
  await db.runAsync('UPDATE character_features SET uses_spent = 2 WHERE name = ?', ['Trait']);
  await db.runAsync('UPDATE characters SET pact_slots_used = 1 WHERE id = ?', [hero.id]);
  // Schema 8 and later (the fixture also fills older databases).
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  if (version!.user_version >= 8) {
    await db.runAsync("INSERT INTO character_resources (character_id, resource_id, used) VALUES (?, 'rage', 2), (?, 'lay_on_hands', 15)", [hero.id, hero.id]);
  }
  if (version!.user_version >= 9) {
    const feature = { id: 'f1', level: 2, name: { fr: 'Don « test »', en: '' }, description: { fr: 'Texte.', en: '' } };
    await updateCustomOrigin(db, subclass.id, { features: [feature] });
    await updateCustomOrigin(db, background.id, { skills: ['arcana', 'history'] });
    await setFeaturePinned(db, hero.id, `${subclass.ref}#f1`, true);
    await setFeaturePinned(db, hero.id, 'class:wizard#arcane-recovery', true);
    await db.runAsync("UPDATE character_features SET pinned = 1, resource_id = 'sorcery_points', resource_cost = 2 WHERE name = 'Plain'", []);
  }

  const other = await createCharacter(db, { name: 'Second test', species: 'Free text', edition: '2014' });
  await updateCharacter(db, other.id, { speciesRef: 'srd:2014:elf', speciesOptionRef: 'srd:2014:elf/high-elf' });
  return { hero: hero.id, other: other.id };
}

/** Every row of every table, to prove that a failed write changed nothing. */
export async function dump(db: NodeSqliteDatabase): Promise<string> {
  const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name", []);
  const rows: unknown[] = [];
  for (const { name } of tables) rows.push(name, await db.getAllAsync(`SELECT * FROM ${name}`, []));
  return JSON.stringify(rows);
}
