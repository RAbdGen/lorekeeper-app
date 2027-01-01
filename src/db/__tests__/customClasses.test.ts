import { sheetNumbers } from '../../features/characters/sheet';
import { suggestedHpMax, emptyClassDraft, emptyDraft } from '../../features/characters/form';
import { getCustomClasses } from '../../rules';
import { customClassInput, emptyBackupDb } from '../../test-utils/backupFixture';
import type { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { createCharacter, duplicateCharacter, getCharacter, updateCharacter } from '../characters';
import { getClassResources, spendClassResource } from '../classResources';
import { addCharacterSpell, listCharacterSpells } from '../characterSpells';
import {
  countCustomClassCharacters,
  createCustomClass,
  deleteCustomClass,
  getCustomClassUsage,
  listCustomClasses,
  loadCustomClasses,
  updateCustomClass,
  type CustomClassInput,
} from '../customClasses';
import { createCustomOrigin, deleteCustomOrigin } from '../customOrigins';
import { restorePlaySnapshot, takePlaySnapshot } from '../play';
import { createCustomSpell, listSpells, updateUserSpell } from '../spells';
import { expendPactSlot, expendSpellSlot, getSpellSlots, longRest, shortRest } from '../spellSlots';

let db: NodeSqliteDatabase;
beforeEach(async () => {
  db = await emptyBackupDb();
});
afterEach(() => db.close());

const full = { progression: 'full', ability: 'intelligence' } as const;
const pact = { progression: 'pact', ability: 'charisma' } as const;

describe('custom classes repository', () => {
  it('creates, trims, updates and deletes a class, and the rules follow each time', async () => {
    const made = await createCustomClass(db, customClassInput({ name: { fr: '  Classe ', en: '' }, skills: { count: 9, from: ['arcana', 'nature'] } }));
    expect(made).toMatchObject({ classId: `custom-${made.id}`, name: { fr: 'Classe', en: '' }, hitDie: 10, skills: { count: 2, from: ['arcana', 'nature'] } });
    expect(made.features.map((f) => f.id)).toEqual(['f1', 'f5']);
    expect(getCustomClasses().get(made.classId)).toEqual(made);

    const changed = await updateCustomClass(db, made.id, { ...made, hitDie: 12, spellcasting: { progression: 'none', ability: null }, features: [] });
    expect(changed).toMatchObject({ id: made.id, hitDie: 12, spellcasting: { progression: 'none', ability: null }, features: [], createdAt: made.createdAt });
    expect(getCustomClasses().get(made.classId)?.hitDie).toBe(12);

    await deleteCustomClass(db, made.id);
    expect([await listCustomClasses(db), getCustomClasses().size]).toEqual([[], 0]);
    expect((await createCustomClass(db, customClassInput())).id).toBe(made.id + 1);
    await expect(updateCustomClass(db, 999, customClassInput())).rejects.toMatchObject({ code: 'not_found' });
    await expect(deleteCustomClass(db, 999)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('stores its defense and its points, which a character spends and recovers', async () => {
    const resource = { name: { fr: ' Élan ', en: '' }, amount: 3, perLevel: false, level: 2, recovery: 'short_rest' } as const;
    const made = await createCustomClass(db, customClassInput({ unarmoredDefense: { base: 12, abilities: ['wisdom'] }, resource }));
    expect(made).toMatchObject({ unarmoredDefense: { base: 12, abilities: ['wisdom'] }, resource: { ...resource, name: { fr: 'Élan', en: '' } } });
    const hero = await createCharacter(db, { name: 'Testeur', species: '', edition: '2014' });
    await updateCharacter(db, hero.id, { classes: [{ classId: made.classId, level: 2 }] });
    await spendClassResource(db, hero.id, made.classId, 2);
    await expect(spendClassResource(db, hero.id, made.classId, 2)).rejects.toMatchObject({ code: 'no_resource_available' });
    expect(await getClassResources(db, hero.id)).toMatchObject([{ id: made.classId, used: 2, available: 1 }]);
    const snapshot = await takePlaySnapshot(db, hero.id);
    await shortRest(db, hero.id);
    expect(await getClassResources(db, hero.id)).toMatchObject([{ used: 0 }]);
    await restorePlaySnapshot(db, hero.id, snapshot);
    expect(await getClassResources(db, hero.id)).toMatchObject([{ used: 2 }]);

    // Left as they are when not given, removed by null.
    expect(await updateCustomClass(db, made.id, customClassInput())).toMatchObject({ resource: { amount: 3 } });
    expect(await updateCustomClass(db, made.id, customClassInput({ resource: null, unarmoredDefense: null }))).toMatchObject({ resource: null, unarmoredDefense: null });
    expect(await getClassResources(db, hero.id)).toEqual([]);
  });

  it.each<[string, Partial<CustomClassInput>]>([
    ['a defense above its limit', { unarmoredDefense: { base: 99, abilities: [] } }],
    ['a resource without a name', { resource: { name: { fr: ' ', en: '' }, amount: 1, perLevel: true, level: 1, recovery: 'long_rest' } }],
    ['a resource without points', { resource: { name: { fr: 'X', en: '' }, amount: 0, perLevel: true, level: 1, recovery: 'long_rest' } }],
    ['no name', { name: { fr: ' ', en: '' } }],
    ['a die that does not exist', { hitDie: 7 as never }],
    ['spellcasting without an ability', { spellcasting: { progression: 'full', ability: null } }],
    ['an ability without spellcasting', { spellcasting: { progression: 'none', ability: 'wisdom' } }],
    ['three saving throws', { savingThrows: ['strength', 'wisdom', 'charisma'] }],
    ['an ability twice', { primaryAbilities: ['strength', 'strength'] }],
    ['an unknown skill', { skills: { count: 1, from: ['cooking' as never] } }],
    ['a subclass level of 0', { subclassLevel: 0 }],
    ['a feature above level 20', { features: [{ id: 'a', level: 21, name: { fr: 'X', en: '' }, description: { fr: '', en: '' } }] }],
  ])('refuses %s', async (_name, extra) => {
    await expect(createCustomClass(db, customClassInput(extra))).rejects.toMatchObject({ code: 'invalid_input' });
    expect(await listCustomClasses(db)).toEqual([]);
  });

  it('is not deleted while something uses it, and says what does', async () => {
    const { id, classId } = await createCustomClass(db, customClassInput());
    const branch = await createCustomOrigin(db, { kind: 'subclass', classId, name: { fr: 'Voie', en: 'Path' } });
    const text = { name: 'Sort', castingTime: '1', range: '1', material: null, duration: '1', description: 'X', higherLevels: null };
    const components = { verbal: true, somatic: false, material: false };
    const spell = await createCustomSpell(db, { level: 1, school: 'evocation', ritual: false, concentration: false, components, classes: [classId], translations: { fr: text } });
    const hero = await createCharacter(db, { name: 'Test', classes: [{ classId, level: 2, subclassRef: branch.ref }] });
    await addCharacterSpell(db, hero.id, { spellId: spell, status: 'known', sourceClass: classId });
    await addCharacterSpell(db, hero.id, { spellId: spell, status: 'prepared' });

    expect(await getCustomClassUsage(db, id, 'en')).toEqual({ characters: ['Test'], spells: ['Sort'], subclasses: ['Path'] });
    expect(await countCustomClassCharacters(db)).toEqual(new Map([[id, 1]]));
    const refused = async () => {
      await expect(deleteCustomClass(db, id)).rejects.toMatchObject({ code: 'class_in_use' });
      await expect(db.runAsync('DELETE FROM custom_classes', [])).rejects.toThrow('custom class in use');
    };
    await refused();
    await updateCharacter(db, hero.id, { classes: [{ classId: 'monk', level: 2 }] });
    await refused();
    await updateUserSpell(db, spell, { classes: [] });
    await refused();
    await deleteCustomOrigin(db, branch.id);
    // Only the spell learned through the class is left on the sheet: it stays there, once.
    await deleteCustomClass(db, id);
    expect((await listCharacterSpells(db, hero.id, 'fr')).map((s) => [s.spellId, s.sourceClass, s.status])).toEqual([[spell, null, 'prepared']]);
  });

  it('refuses a character, a spell or a source with a class that does not exist', async () => {
    await expect(createCharacter(db, { name: 'X', classes: [{ classId: 'custom-9', level: 1 }] })).rejects.toThrow('unknown custom class');
    await expect(createCharacter(db, { name: 'X', classes: [{ classId: 'custom-0' as never, level: 1 }] })).rejects.toMatchObject({ code: 'invalid_input' });
    const [srd] = await listSpells(db, { locale: 'en' });
    await expect(db.runAsync("INSERT INTO spell_classes (spell_id, class) VALUES (?, 'custom-9')", [srd.id])).rejects.toThrow('unknown custom class');
  });
});

describe('a character with a class of the user', () => {
  it('has its slots, save DC, attack, Hit Point Dice, copy at another level and rests, with an SRD class', async () => {
    const { classId } = await createCustomClass(db, customClassInput());
    const hero = await createCharacter(db, {
      name: 'Test', abilities: { wisdom: 16, constitution: 14, intelligence: 12 }, hpMax: 40, hpCurrent: 40,
      classes: [{ classId, level: 5, hitDiceUsed: 3 }, { classId: 'wizard', level: 1 }],
    });
    // Half of 5, rounded up, and 1: a caster of level 4.
    expect((await getSpellSlots(db, hero.id)).slots.map((s) => s.max).slice(0, 3)).toEqual([4, 3, 0]);
    const numbers = sheetNumbers(hero);
    expect(numbers.spellcasting.map((s) => [s.classId, s.saveDc.value, s.attack.value])).toEqual([[classId, 14, 6], ['wizard', 12, 4]]);
    expect(numbers.hitDice.map((d) => [d.die, d.total, d.available])).toEqual([[10, 5, 2], [6, 1, 1]]);

    const copy = await duplicateCharacter(db, hero.id, { locale: 'fr', levelChanges: { [classId]: 7 } });
    // Two levels of d10: 6 + 2 each.
    expect([copy.hpMax, copy.classes[0].level]).toEqual([56, 7]);
    await longRest(db, hero.id);
    expect((await getCharacter(db, hero.id))!.classes[0].hitDiceUsed).toBeLessThan(3);
  });

  it('casts with its slots in play, undoes, and gets Pact Magic back on a Short Rest', async () => {
    const mage = await createCustomClass(db, customClassInput({ spellcasting: full }));
    const binder = await createCustomClass(db, customClassInput({ spellcasting: pact }));
    const hero = await createCharacter(db, { name: 'Test', classes: [{ classId: mage.classId, level: 3 }, { classId: binder.classId, level: 2 }] });
    const slots = async () => {
      const { slots: list, pact: p } = await getSpellSlots(db, hero.id);
      return [list[0].max, list[0].used, p?.max, p?.used];
    };
    expect(await slots()).toEqual([4, 0, 2, 0]);
    const before = await takePlaySnapshot(db, hero.id);
    await expendSpellSlot(db, hero.id, 1);
    await expendPactSlot(db, hero.id);
    expect(await slots()).toEqual([4, 1, 2, 1]);
    await shortRest(db, hero.id);
    expect(await slots()).toEqual([4, 1, 2, 0]);
    await restorePlaySnapshot(db, hero.id, before);
    expect(await slots()).toEqual([4, 0, 2, 0]);
  });

  it('gets the suggested Hit Points of its die in the form', async () => {
    const { classId } = await createCustomClass(db, customClassInput({ hitDie: 12 }));
    const draft = { ...emptyDraft('m'), classes: [{ ...emptyClassDraft(classId), level: '2' }] };
    expect(suggestedHpMax(draft)).toBe(19);
  });

  it('still opens when its class is unknown: d8, no spellcasting', async () => {
    const { classId } = await createCustomClass(db, customClassInput({ hitDie: 12, spellcasting: full }));
    const { id } = await createCharacter(db, { name: 'Test', classes: [{ classId, level: 3 }] });
    // As a database damaged by hand would be.
    await db.execAsync('DROP TRIGGER custom_classes_in_use; DELETE FROM custom_classes');
    await loadCustomClasses(db);
    const hero = (await getCharacter(db, id))!;
    expect(hero.classes[0].classId).toBe(classId);
    expect(sheetNumbers(hero)).toMatchObject({ spellcasting: [], hitDice: [{ die: 8, total: 3 }] });
    expect((await getSpellSlots(db, id)).slots.every((s) => s.max === 0)).toBe(true);
  });
});
