import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { addCharacterSpell, listCharacterSpells } from '../characterSpells';
import {
  createCharacter,
  defaultCopyName,
  deleteCharacter,
  duplicateCharacter,
  getCharacter,
  updateCharacter,
  type NewCharacterInput,
} from '../characters';
import { migrateDatabase } from '../migrate';
import { expendPactSlot, expendSpellSlot, getSpellSlots } from '../spellSlots';
import { getSpellBySlug, upsertSrdSpells } from '../spells';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});

afterEach(() => db.close());

async function count(table: string, characterId?: number): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM ${table}${characterId === undefined ? '' : ' WHERE character_id = ?'}`,
    characterId === undefined ? [] : [characterId],
  );
  return row?.n ?? 0;
}

const SPELL = {
  slug: 'test-spark',
  level: 1,
  school: 'evocation' as const,
  ritual: false,
  concentration: false,
  components: { verbal: true, somatic: true, material: false },
  classes: ['wizard' as const],
  translations: {
    en: {
      name: 'Test Spark',
      castingTime: 'Action',
      range: '30 feet',
      material: null,
      duration: 'Instantaneous',
      description: 'Placeholder.',
      higherLevels: null,
    },
  },
};

/** Synthetic sheet (no real character data), using every v3 field. */
const FULL: NewCharacterInput = {
  name: 'Tamsin',
  species: 'Halfling',
  background: 'Criminal',
  alignment: 'chaotic-neutral',
  edition: '2014',
  abilities: { dexterity: 18, constitution: 14, intelligence: 12, wisdom: 13 },
  hpMax: 38,
  hpCurrent: 20,
  hpTemp: 4,
  xp: 6_600,
  armorClassOverride: 15,
  speedFt: 25,
  initiativeBonus: 1,
  passivePerceptionOverride: 16,
  inspiration: true,
  deathSaveSuccesses: 1,
  deathSaveFailures: 2,
  coins: { gp: 120, sp: 7, pp: 1 },
  equipment: 'Leather armor, thieves’ tools',
  appearance: 'Short, quick',
  personality: 'Curious',
  backstory: 'Grew up in the docks',
  notes: 'n',
  classes: [
    { classId: 'rogue', level: 4, subclass: 'Thief', hitDiceUsed: 2 },
    { classId: 'wizard', level: 1, spellSaveDcOverride: 12, spellAttackOverride: 4 },
  ],
  skills: { stealth: { rank: 2 }, perception: { rank: 1, override: 6 }, arcana: { override: 3 } },
  savingThrows: { dexterity: { proficient: true }, intelligence: { proficient: true, override: 5 } },
  proficiencies: {
    language: ['Common', 'Halfling', ' common ', ''],
    weapon: ['Simple weapons'],
    armor: ['Light armor'],
    tool: ['Thieves’ tools'],
  },
  features: [
    { name: 'Sneak Attack', description: '2d6', source: 'class' },
    { name: 'Lucky', source: 'species', maxUses: 3, recovery: 'long_rest' },
  ],
  attacks: [
    { name: 'Dagger', attackBonus: 6, damage: '1d4+4', damageType: 'piercing', notes: 'Finesse, thrown' },
    { name: 'Fire Bolt', damage: '1d10', damageType: 'fire' },
  ],
  slotOverrides: { slots: [3, 0, null, null, null, null, null, null, null], pact: null },
};

describe('character sheet', () => {
  it('creates and reads back every field', async () => {
    const c = await createCharacter(db, FULL);
    expect(c).toMatchObject({
      name: 'Tamsin',
      edition: '2014',
      abilities: { strength: 10, dexterity: 18, constitution: 14 },
      hpMax: 38,
      hpCurrent: 20,
      hpTemp: 4,
      xp: 6_600,
      armorClassOverride: 15,
      speedFt: 25,
      initiativeBonus: 1,
      passivePerceptionOverride: 16,
      inspiration: true,
      deathSaves: { successes: 1, failures: 2 },
      coins: { cp: 0, sp: 7, ep: 0, gp: 120, pp: 1 },
      equipment: 'Leather armor, thieves’ tools',
      appearance: 'Short, quick',
      personality: 'Curious',
      backstory: 'Grew up in the docks',
      level: 5,
    });
    expect(c.classes.map((k) => [k.classId, k.subclass, k.level, k.hitDiceUsed, k.spellSaveDcOverride, k.spellAttackOverride])).toEqual([
      ['rogue', 'Thief', 4, 2, null, null],
      ['wizard', null, 1, 0, 12, 4],
    ]);
    expect(c.skills.stealth).toEqual({ rank: 2, override: null });
    expect(c.skills.perception).toEqual({ rank: 1, override: 6 });
    expect(c.skills.arcana).toEqual({ rank: 0, override: 3 });
    expect(c.skills.athletics).toEqual({ rank: 0, override: null });
    expect(c.savingThrows.dexterity).toEqual({ proficient: true, override: null });
    expect(c.savingThrows.intelligence).toEqual({ proficient: true, override: 5 });
    expect(c.savingThrows.strength).toEqual({ proficient: false, override: null });
    // Trimmed, deduplicated case-insensitively, empties dropped, order kept.
    expect(c.proficiencies).toEqual({
      language: ['Common', 'Halfling'],
      weapon: ['Simple weapons'],
      armor: ['Light armor'],
      tool: ['Thieves’ tools'],
    });
    expect(c.features.map((f) => [f.name, f.source, f.maxUses, f.usesSpent, f.recovery])).toEqual([
      ['Sneak Attack', 'class', null, 0, null],
      ['Lucky', 'species', 3, 0, 'long_rest'],
    ]);
    expect(c.attacks.map((a) => [a.name, a.attackBonus, a.damage, a.damageType, a.notes])).toEqual([
      ['Dagger', 6, '1d4+4', 'piercing', 'Finesse, thrown'],
      ['Fire Bolt', null, '1d10', 'fire', ''],
    ]);
    expect(c.slotOverrides.slots.slice(0, 3)).toEqual([3, 0, null]);
    // Only the rows that carry information are stored.
    expect(await count('character_skills', c.id)).toBe(3);
    expect(await count('character_saving_throws', c.id)).toBe(2);
  });

  it('uses defaults for a minimal character', async () => {
    const c = await createCharacter(db, { name: 'Min' });
    expect(c).toMatchObject({
      edition: '2024',
      xp: 0,
      armorClassOverride: null,
      speedFt: 30,
      inspiration: false,
      coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
      classes: [],
      features: [],
      attacks: [],
      slotOverrides: { pact: null },
    });
  });

  it('validates every new field and writes nothing on error', async () => {
    const bad: Partial<NewCharacterInput>[] = [
      { edition: '5e' as '2024' },
      { speedFt: -5 },
      { speedFt: 2.5 },
      { armorClassOverride: 100 },
      { deathSaveFailures: 4 },
      { xp: -1 },
      { coins: { gp: -1 } },
      { skills: { stealth: { rank: 3 as 2 } } },
      { skills: { swimming: { rank: 1 } } as never },
      { savingThrows: { luck: { proficient: true } } as never },
      { features: [{ name: ' ' }] },
      { features: [{ name: 'X', recovery: 'long_rest' }] },
      { features: [{ name: 'X', maxUses: 0 }] },
      { attacks: [{ name: '' }] },
      { slotOverrides: { slots: [1, 2], pact: null } },
      { slotOverrides: { slots: [10, null, null, null, null, null, null, null, null], pact: null } },
      { classes: [{ classId: 'rogue', level: 2, hitDiceUsed: 3 }] },
      { classes: [] as never, hpMax: 10_000 },
    ];
    for (const patch of bad) {
      await expect(createCharacter(db, { name: 'A', ...patch })).rejects.toMatchObject({ code: 'invalid_input' });
    }
    expect(await count('characters')).toBe(0);
  });

  it('updates scalars and replaces collections, keeping feature uses by id', async () => {
    const c = await createCharacter(db, FULL);
    const lucky = c.features[1];
    await db.runAsync('UPDATE character_features SET uses_spent = 2 WHERE id = ?', [lucky.id]);

    const next = await updateCharacter(db, c.id, {
      speedFt: 30,
      armorClassOverride: null,
      coins: { cp: 5 },
      skills: { stealth: { rank: 1 } },
      proficiencies: { language: ['Elvish'] },
      features: [
        { id: lucky.id, name: 'Lucky', maxUses: 3, recovery: 'long_rest', source: 'species' },
        { name: 'Cunning Action', source: 'class' },
      ],
      attacks: [],
      slotOverrides: { slots: [null, null, null, null, null, null, null, null, null], pact: { max: 2, slotLevel: 1 } },
    });
    expect(next).toMatchObject({ speedFt: 30, armorClassOverride: null, coins: { cp: 5, gp: 120 } });
    expect(next.skills.stealth).toEqual({ rank: 1, override: null });
    expect(next.skills.perception).toEqual({ rank: 0, override: null });
    // Only the kind given is replaced.
    expect(next.proficiencies.language).toEqual(['Elvish']);
    expect(next.proficiencies.weapon).toEqual(['Simple weapons']);
    expect(next.features.map((f) => [f.id === lucky.id, f.name, f.usesSpent])).toEqual([
      [true, 'Lucky', 2],
      [false, 'Cunning Action', 0],
    ]);
    expect(next.attacks).toEqual([]);
    expect(next.slotOverrides).toEqual({
      slots: [null, null, null, null, null, null, null, null, null],
      pact: { max: 2, slotLevel: 1 },
    });
    // Unlisted collections are untouched.
    expect(next.savingThrows.dexterity.proficient).toBe(true);

    // Lowering max uses clamps the spent uses; removing them clears the recovery.
    const lower = await updateCharacter(db, c.id, { features: [{ id: lucky.id, name: 'Lucky', maxUses: 1, recovery: 'long_rest' }] });
    expect(lower.features[0]).toMatchObject({ maxUses: 1, usesSpent: 1 });
    const none = await updateCharacter(db, c.id, { features: [{ id: lucky.id, name: 'Lucky' }] });
    expect(none.features[0]).toMatchObject({ maxUses: null, usesSpent: 0, recovery: null });
  });

  it('rolls back a partly invalid update', async () => {
    const c = await createCharacter(db, FULL);
    await expect(updateCharacter(db, c.id, { name: 'B', attacks: [{ name: '' }] })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    expect((await getCharacter(db, c.id))!.name).toBe('Tamsin');
  });

  it('keeps spent Hit Point Dice of kept classes when classes change', async () => {
    const c = await createCharacter(db, FULL);
    const next = await updateCharacter(db, c.id, { classes: [
      { classId: 'wizard', level: 1 },
      { classId: 'rogue', level: 1 },
    ] });
    expect(next.classes.map((k) => [k.classId, k.level, k.hitDiceUsed])).toEqual([
      ['wizard', 1, 0],
      ['rogue', 1, 1],
    ]);
  });

  it('applies slot overrides to the slot state, Pact Magic included', async () => {
    const c = await createCharacter(db, {
      name: 'Old paladin',
      edition: '2014',
      classes: [{ classId: 'paladin', level: 2 }],
      slotOverrides: { slots: [2, null, null, null, null, null, null, null, null], pact: { max: 1, slotLevel: 1 } },
    });
    const state = await getSpellSlots(db, c.id);
    expect(state.slots[0]).toEqual({ level: 1, max: 2, used: 0, available: 2, overridden: true });
    expect(state.slots[1]).toMatchObject({ max: 0, overridden: false });
    expect(state.pact).toEqual({ level: 1, max: 1, used: 0, available: 1, overridden: true });
    await expendPactSlot(db, c.id);
    await expect(expendPactSlot(db, c.id)).rejects.toMatchObject({ code: 'no_slot_available' });
  });

  it('computes Paladin slots from the edition of the character (2014 has none at level 1)', async () => {
    const old = await createCharacter(db, { name: 'Old', edition: '2014', classes: [{ classId: 'paladin', level: 1 }] });
    const recent = await createCharacter(db, { name: 'New', edition: '2024', classes: [{ classId: 'paladin', level: 1 }] });
    expect((await getSpellSlots(db, old.id)).slots[0]).toMatchObject({ max: 0, overridden: false });
    expect((await getSpellSlots(db, recent.id)).slots[0]).toMatchObject({ max: 2, overridden: false });
    await expect(expendSpellSlot(db, old.id, 1)).rejects.toMatchObject({ code: 'no_slot_available' });
  });

  it('keeps used slots above the new maximum without failing or losing them', async () => {
    const c = await createCharacter(db, { name: 'Shift', edition: '2024', classes: [{ classId: 'paladin', level: 1 }] });
    await expendSpellSlot(db, c.id, 1);
    await expendSpellSlot(db, c.id, 1);
    const changed = await updateCharacter(db, c.id, { edition: '2014' });
    expect(changed.edition).toBe('2014');
    expect((await getSpellSlots(db, c.id)).slots[0]).toEqual({ level: 1, max: 0, used: 2, available: 0, overridden: false });
    await expect(expendSpellSlot(db, c.id, 1)).rejects.toMatchObject({ code: 'no_slot_available' });
  });
});

describe('duplicateCharacter', () => {
  async function withSpell() {
    await upsertSrdSpells(db, [SPELL]);
    return (await getSpellBySlug(db, SPELL.slug, 'en'))!.id;
  }

  it('makes an independent deep copy with fresh session state', async () => {
    const spellId = await withSpell();
    const source = await createCharacter(db, FULL);
    await addCharacterSpell(db, source.id, { spellId, status: 'prepared', sourceClass: 'wizard' });
    await addCharacterSpell(db, source.id, { spellId, status: 'known' });
    await expendSpellSlot(db, source.id, 1);
    await db.runAsync('UPDATE character_features SET uses_spent = 1 WHERE character_id = ? AND max_uses IS NOT NULL', [source.id]);

    const copy = await duplicateCharacter(db, source.id, { locale: 'fr' });
    expect(copy.id).not.toBe(source.id);
    expect(copy.name).toBe('Tamsin (copie)');
    expect(copy).toMatchObject({
      edition: '2014',
      abilities: source.abilities,
      hpMax: 38,
      hpCurrent: 38,
      hpTemp: 0,
      xp: 6_600,
      deathSaves: { successes: 0, failures: 0 },
      inspiration: true,
      coins: source.coins,
      skills: source.skills,
      savingThrows: source.savingThrows,
      proficiencies: source.proficiencies,
      slotOverrides: source.slotOverrides,
      armorClassOverride: 15,
      passivePerceptionOverride: 16,
    });
    expect(copy.classes.map((k) => [k.classId, k.subclass, k.level, k.hitDiceUsed, k.spellSaveDcOverride])).toEqual([
      ['rogue', 'Thief', 4, 0, null],
      ['wizard', null, 1, 0, 12],
    ]);
    expect(copy.features.map((f) => [f.name, f.usesSpent])).toEqual([
      ['Sneak Attack', 0],
      ['Lucky', 0],
    ]);
    expect(copy.features.every((f) => !source.features.some((s) => s.id === f.id))).toBe(true);
    expect(copy.attacks.map((a) => a.name)).toEqual(['Dagger', 'Fire Bolt']);
    expect((await listCharacterSpells(db, copy.id, 'en')).map((s) => [s.status, s.sourceClass])).toEqual([
      ['prepared', 'wizard'],
      ['known', null],
    ]);
    expect((await getSpellSlots(db, copy.id)).slots[0].used).toBe(0);

    // Independent: editing or deleting the copy leaves the original alone.
    await updateCharacter(db, copy.id, { name: 'Other', skills: {}, features: [] });
    await deleteCharacter(db, copy.id);
    const original = (await getCharacter(db, source.id))!;
    expect(original.name).toBe('Tamsin');
    expect(original.features).toHaveLength(2);
    expect(original.skills.stealth.rank).toBe(2);
    expect(await listCharacterSpells(db, source.id, 'en')).toHaveLength(2);
    expect((await getSpellSlots(db, source.id)).slots[0].used).toBe(1);
  });

  it('names the copy after the locale or the given name', async () => {
    const c = await createCharacter(db, { name: 'Bran' });
    expect((await duplicateCharacter(db, c.id, { locale: 'en' })).name).toBe('Bran (copy)');
    expect((await duplicateCharacter(db, c.id, { locale: 'en', name: '  Bran level 5 ' })).name).toBe('Bran level 5');
    expect((await duplicateCharacter(db, c.id, { locale: 'fr', name: ' ' })).name).toBe('Bran (copie)');
    expect(defaultCopyName('X', 'fr')).toBe('X (copie)');
  });

  it('changes levels and shifts what depends on them', async () => {
    const source = await createCharacter(db, FULL);
    // Rogue 4 / Wizard 1 (level 5, PB +3) → Rogue 8 / Wizard 1 (level 9, PB +4).
    const copy = await duplicateCharacter(db, source.id, { locale: 'en', levelChanges: { rogue: 8 } });
    expect(copy.classes.map((k) => [k.classId, k.level])).toEqual([
      ['rogue', 8],
      ['wizard', 1],
    ]);
    expect(copy.level).toBe(9);
    // 4 more Rogue levels at the fixed 5 + CON (+2).
    expect(copy.hpMax).toBe(38 + 4 * 7);
    expect(copy.hpCurrent).toBe(copy.hpMax);
    expect(copy.xp).toBe(48_000);
    expect(copy.skills.perception.override).toBe(7);
    expect(copy.skills.arcana.override).toBe(3); // no proficiency: no shift
    expect(copy.savingThrows.intelligence.override).toBe(6);
    expect(copy.passivePerceptionOverride).toBe(17);
    expect(copy.classes[1]).toMatchObject({ spellSaveDcOverride: 13, spellAttackOverride: 5 });
    expect(copy.armorClassOverride).toBe(15);
    // Manual slot maximums belonged to the old levels.
    expect(copy.slotOverrides.slots.every((s) => s === null)).toBe(true);
  });

  it('refuses invalid level changes', async () => {
    const c = await createCharacter(db, FULL);
    await expect(duplicateCharacter(db, c.id, { locale: 'en', levelChanges: { cleric: 2 } })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(duplicateCharacter(db, c.id, { locale: 'en', levelChanges: { rogue: 20 } })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(duplicateCharacter(db, c.id, { locale: 'en', levelChanges: { rogue: 0 } })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(duplicateCharacter(db, 999, { locale: 'en' })).rejects.toMatchObject({ code: 'not_found' });
    expect(await count('characters')).toBe(1);
  });
});

describe('deleteCharacter', () => {
  it('cascades to every table of the sheet and keeps the spells', async () => {
    await upsertSrdSpells(db, [SPELL]);
    const spellId = (await getSpellBySlug(db, SPELL.slug, 'en'))!.id;
    const keep = await createCharacter(db, FULL);
    const c = await createCharacter(db, FULL);
    await addCharacterSpell(db, c.id, { spellId, status: 'known', sourceClass: 'wizard' });
    await expendSpellSlot(db, c.id, 1);

    expect(await deleteCharacter(db, c.id)).toBe(true);
    for (const table of [
      'character_classes',
      'character_spells',
      'character_spell_slots',
      'character_spell_slot_overrides',
      'character_skills',
      'character_saving_throws',
      'character_proficiencies',
      'character_features',
      'character_attacks',
    ]) {
      expect(await count(table, c.id)).toBe(0);
    }
    expect(await count('character_features', keep.id)).toBe(2);
    expect(await count('spells')).toBe(1);
  });
});
