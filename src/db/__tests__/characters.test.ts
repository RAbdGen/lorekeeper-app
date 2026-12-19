import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import {
  addCharacterSpell,
  listCharacterSpells,
  removeCharacterSpell,
} from '../characterSpells';
import {
  createCharacter,
  deleteCharacter,
  duplicateCharacter,
  getCharacter,
  listCharacters,
  updateCharacter,
} from '../characters';
import { migrateDatabase } from '../migrate';
import {
  expendPactSlot,
  expendSpellSlot,
  getSpellSlots,
  longRest,
  recoverPactSlot,
  recoverSpellSlot,
  shortRest,
} from '../spellSlots';
import { copySpellAsCustom, deleteUserSpell, getSpellBySlug, upsertSrdSpells } from '../spells';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});

afterEach(() => db.close());

async function count(table: string): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`, []);
  return row?.n ?? 0;
}

describe('characters', () => {
  it('creates a character with defaults and classes', async () => {
    const c = await createCharacter(db, {
      name: '  Elowen ',
      species: 'Elf',
      abilities: { intelligence: 17 },
      hpMax: 14,
      classes: [
        { classId: 'wizard', level: 3, subclass: 'Evoker' },
        { classId: 'fighter', level: 1 },
      ],
    });
    expect(c).toMatchObject({
      name: 'Elowen',
      species: 'Elf',
      background: '',
      alignment: null,
      abilities: { strength: 10, intelligence: 17, charisma: 10 },
      hpMax: 14,
      hpCurrent: 14,
      hpTemp: 0,
      notes: '',
      portraitUri: null,
      level: 4,
    });
    expect(c.classes.map((k) => [k.classId, k.subclass, k.level])).toEqual([
      ['wizard', 'Evoker', 3],
      ['fighter', null, 1],
    ]);
    expect(c.createdAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });

  it('validates input', async () => {
    await expect(createCharacter(db, { name: ' ' })).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(createCharacter(db, { name: 'A', abilities: { strength: 31 } })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(
      createCharacter(db, {
        name: 'A',
        classes: [
          { classId: 'wizard', level: 15 },
          { classId: 'cleric', level: 6 },
        ],
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(
      createCharacter(db, { name: 'A', classes: [{ classId: 'necromancer' as 'wizard', level: 1 }] }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    expect(await count('characters')).toBe(0);
  });

  it('lists, updates and deletes', async () => {
    const a = await createCharacter(db, { name: 'A' });
    const b = await createCharacter(db, { name: 'B' });
    const updated = await updateCharacter(db, a.id, {
      notes: 'hello',
      alignment: 'chaotic-good',
      abilities: { dexterity: 14 },
      hpTemp: 5,
      portraitUri: 'file:///portrait.jpg',
    });
    expect(updated).toMatchObject({
      notes: 'hello',
      alignment: 'chaotic-good',
      abilities: { dexterity: 14, strength: 10 },
      hpTemp: 5,
      portraitUri: 'file:///portrait.jpg',
    });
    expect(updated.updatedAt >= a.updatedAt).toBe(true);
    // Most recently updated first (timestamps forced: same-millisecond writes tie).
    await db.runAsync("UPDATE characters SET updated_at = '2030-01-01T00:00:00.000Z' WHERE id = ?", [a.id]);
    expect((await listCharacters(db)).map((c) => c.name)).toEqual(['A', 'B']);

    expect(await deleteCharacter(db, b.id)).toBe(true);
    expect(await deleteCharacter(db, b.id)).toBe(false);
    expect(await getCharacter(db, b.id)).toBeNull();
    await expect(updateCharacter(db, b.id, { notes: 'x' })).rejects.toMatchObject({ code: 'not_found' });
  });

  it('replaces the class list', async () => {
    const c = await createCharacter(db, { name: 'A', classes: [{ classId: 'paladin', level: 2 }] });
    const next = await updateCharacter(db, c.id, { classes: [
      { classId: 'paladin', level: 6 },
      { classId: 'warlock', level: 1, subclass: 'Fiend Patron' },
    ] });
    expect(next.classes.map((k) => [k.classId, k.level])).toEqual([
      ['paladin', 6],
      ['warlock', 1],
    ]);
    expect(next.level).toBe(7);
  });

  it('deleting a character cascades to its rows', async () => {
    await upsertSrdSpells(db, [SPELL]);
    const spell = await getSpellBySlug(db, SPELL.slug, 'en');
    const c = await createCharacter(db, { name: 'A', classes: [{ classId: 'wizard', level: 3 }] });
    await addCharacterSpell(db, c.id, { spellId: spell!.id, status: 'prepared', sourceClass: 'wizard' });
    await expendSpellSlot(db, c.id, 1);
    await deleteCharacter(db, c.id);
    expect(await count('character_classes')).toBe(0);
    expect(await count('character_spells')).toBe(0);
    expect(await count('character_spell_slots')).toBe(0);
    expect(await count('spells')).toBe(1);
  });
});

const SPELL = {
  slug: 'test-spark',
  level: 1,
  school: 'evocation' as const,
  ritual: false,
  concentration: false,
  components: { verbal: true, somatic: true, material: false },
  classes: ['wizard' as const, 'cleric' as const],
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

describe('character spells', () => {
  it('adds, upserts per source class, changes status and removes', async () => {
    await upsertSrdSpells(db, [SPELL]);
    const spell = (await getSpellBySlug(db, SPELL.slug, 'en'))!;
    const c = await createCharacter(db, {
      name: 'A',
      classes: [
        { classId: 'wizard', level: 1 },
        { classId: 'cleric', level: 1 },
      ],
    });
    const asWizard = await addCharacterSpell(db, c.id, {
      spellId: spell.id,
      status: 'known',
      sourceClass: 'wizard',
    });
    const again = await addCharacterSpell(db, c.id, {
      spellId: spell.id,
      status: 'prepared',
      sourceClass: 'wizard',
    });
    expect(again).toBe(asWizard);
    await addCharacterSpell(db, c.id, {
      spellId: spell.id,
      status: 'always_prepared',
      sourceClass: 'cleric',
    });
    const viaFeat = await addCharacterSpell(db, c.id, { spellId: spell.id, status: 'known' });
    const viaFeatAgain = await addCharacterSpell(db, c.id, {
      spellId: spell.id,
      status: 'prepared',
      sourceClass: null,
    });
    expect(viaFeatAgain).toBe(viaFeat);

    let list = await listCharacterSpells(db, c.id, 'fr');
    expect(list.map((s) => [s.sourceClass, s.status, s.spell.name, s.spell.locale])).toEqual([
      ['wizard', 'prepared', 'Test Spark', 'en'],
      ['cleric', 'always_prepared', 'Test Spark', 'en'],
      [null, 'prepared', 'Test Spark', 'en'],
    ]);

    expect(await removeCharacterSpell(db, asWizard)).toBe(true);
    expect(await removeCharacterSpell(db, asWizard)).toBe(false);
    list = await listCharacterSpells(db, c.id, 'en');
    expect(list.map((s) => [s.sourceClass, s.status])).toEqual([
      ['cleric', 'always_prepared'],
      [null, 'prepared'],
    ]);
  });

  it('sorts the accented names with the others, not after Z', async () => {
    const names = { 'test-a': 'Zèle', 'test-b': 'Éclair', 'test-c': 'Feu' };
    const text = SPELL.translations.en!;
    await upsertSrdSpells(db, Object.entries(names).map(([slug, name]) => ({ ...SPELL, slug, translations: { fr: { ...text, name } } })));
    const c = await createCharacter(db, { name: 'A' });
    for (const slug of Object.keys(names)) {
      const spell = (await getSpellBySlug(db, slug, 'fr'))!;
      await addCharacterSpell(db, c.id, { spellId: spell.id, status: 'known' });
    }
    expect((await listCharacterSpells(db, c.id, 'fr')).map((s) => s.spell.name)).toEqual(['Éclair', 'Feu', 'Zèle']);
  });

  it('requires the source class to be one of the character classes', async () => {
    await upsertSrdSpells(db, [SPELL]);
    const spell = (await getSpellBySlug(db, SPELL.slug, 'en'))!;
    const c = await createCharacter(db, { name: 'A', classes: [{ classId: 'bard', level: 1 }] });
    await expect(
      addCharacterSpell(db, c.id, { spellId: spell.id, status: 'known', sourceClass: 'wizard' }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(addCharacterSpell(db, c.id, { spellId: 999, status: 'known' })).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('a custom spell in use cannot be deleted', async () => {
    await upsertSrdSpells(db, [SPELL]);
    const spell = (await getSpellBySlug(db, SPELL.slug, 'en'))!;
    const copyId = await copySpellAsCustom(db, spell.id);
    const c = await createCharacter(db, { name: 'A' });
    await addCharacterSpell(db, c.id, { spellId: copyId, status: 'known' });
    await expect(deleteUserSpell(db, copyId)).rejects.toMatchObject({ code: 'spell_in_use' });
  });
});

describe('spell slots', () => {
  it('computes maximums from classes and stores only usage', async () => {
    const c = await createCharacter(db, {
      name: 'A',
      classes: [
        { classId: 'ranger', level: 4 },
        { classId: 'sorcerer', level: 3 },
      ],
    });
    const state = await getSpellSlots(db, c.id);
    expect(state.slots.slice(0, 4).map((s) => [s.level, s.max, s.used, s.available])).toEqual([
      [1, 4, 0, 4],
      [2, 3, 0, 3],
      [3, 2, 0, 2],
      [4, 0, 0, 0],
    ]);
    expect(state.pact).toBeNull();
    expect(await count('character_spell_slots')).toBe(0);
  });

  it('expends and recovers slots, refusing when none is left', async () => {
    const c = await createCharacter(db, { name: 'A', classes: [{ classId: 'wizard', level: 1 }] });
    await expendSpellSlot(db, c.id, 1);
    const after = await expendSpellSlot(db, c.id, 1);
    expect(after.slots[0]).toEqual({ level: 1, max: 2, used: 2, available: 0, overridden: false });
    await expect(expendSpellSlot(db, c.id, 1)).rejects.toMatchObject({ code: 'no_slot_available' });
    await expect(expendSpellSlot(db, c.id, 2)).rejects.toMatchObject({ code: 'no_slot_available' });
    await expect(expendSpellSlot(db, c.id, 10)).rejects.toMatchObject({ code: 'invalid_input' });
    expect((await recoverSpellSlot(db, c.id, 1)).slots[0].used).toBe(1);
    await recoverSpellSlot(db, c.id, 1);
    expect((await recoverSpellSlot(db, c.id, 1)).slots[0].used).toBe(0);
  });

  it('tracks Pact Magic separately and restores it on a short rest', async () => {
    const c = await createCharacter(db, {
      name: 'A',
      classes: [
        { classId: 'warlock', level: 3 },
        { classId: 'cleric', level: 1 },
      ],
    });
    let state = await expendPactSlot(db, c.id);
    expect(state.pact).toEqual({ level: 2, max: 2, used: 1, available: 1, overridden: false });
    expect(state.slots[0]).toEqual({ level: 1, max: 2, used: 0, available: 2, overridden: false });
    await expendPactSlot(db, c.id);
    await expect(expendPactSlot(db, c.id)).rejects.toMatchObject({ code: 'no_slot_available' });
    await expendSpellSlot(db, c.id, 1);
    await shortRest(db, c.id);
    state = await getSpellSlots(db, c.id);
    expect(state.pact?.used).toBe(0);
    expect(state.slots[0].used).toBe(1);
    expect((await recoverPactSlot(db, c.id)).pact?.used).toBe(0);
  });

  it('refuses Pact Magic without Warlock levels', async () => {
    const c = await createCharacter(db, { name: 'A', classes: [{ classId: 'wizard', level: 5 }] });
    await expect(expendPactSlot(db, c.id)).rejects.toMatchObject({ code: 'no_slot_available' });
  });

  it('a long rest restores HP and every slot, and clears temporary HP', async () => {
    const c = await createCharacter(db, {
      name: 'A',
      hpMax: 30,
      hpCurrent: 4,
      hpTemp: 7,
      classes: [
        { classId: 'warlock', level: 2 },
        { classId: 'wizard', level: 3 },
      ],
    });
    await expendSpellSlot(db, c.id, 2);
    await expendPactSlot(db, c.id);
    await longRest(db, c.id);
    const state = await getSpellSlots(db, c.id);
    expect(state.slots.every((s) => s.used === 0)).toBe(true);
    expect(state.pact?.used).toBe(0);
    expect(await getCharacter(db, c.id)).toMatchObject({ hpCurrent: 30, hpTemp: 0 });
    await expect(longRest(db, 999)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('clamps availability when the class list shrinks', async () => {
    const c = await createCharacter(db, { name: 'A', classes: [{ classId: 'cleric', level: 3 }] });
    await expendSpellSlot(db, c.id, 2);
    await updateCharacter(db, c.id, { classes: [{ classId: 'cleric', level: 2 }] });
    const state = await getSpellSlots(db, c.id);
    expect(state.slots[1]).toEqual({ level: 2, max: 0, used: 1, available: 0, overridden: false });
  });

  it('runs overlapping writes one after the other, none lost or half done', async () => {
    const c = await createCharacter(db, { name: 'Source', classes: [{ classId: 'cleric', level: 3 }] });
    const [a, b] = await Promise.all([
      duplicateCharacter(db, c.id, { locale: 'en' }),
      duplicateCharacter(db, c.id, { locale: 'en' }),
    ]);
    expect(a.id).not.toBe(b.id);
    expect(a.classes.map((k) => [k.classId, k.level])).toEqual([['cleric', 3]]);
    expect(b.classes.map((k) => [k.classId, k.level])).toEqual([['cleric', 3]]);
    expect(await count('characters')).toBe(3);
    expect(await count('character_classes')).toBe(3);
  });
});
