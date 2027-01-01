import { addCharacterSpell, listCharacterSpells } from '../../../db/characterSpells';
import { createCharacter, getCharacter, updateCharacter, type NewCharacterInput } from '../../../db/characters';
import { createCustomClass, deleteCustomClass, getCustomClassUsage } from '../../../db/customClasses';
import { createCustomOrigin, deleteCustomOrigin, getCustomOrigin, updateCustomOrigin, type NewCustomOriginInput } from '../../../db/customOrigins';
import { restorePlaySnapshot, takePlaySnapshot } from '../../../db/play';
import { createCustomSpell, deleteUserSpell, getSpellBySlug } from '../../../db/spells';
import { expendSpellSlot, getSpellSlots } from '../../../db/spellSlots';
import { customClassInput, emptyBackupDb } from '../../../test-utils/backupFixture';
import type { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { castModes } from '../../play';
import { sheetNumbers } from '../sheet';
import { withSubclassSpells } from '../subclassSpells';

let db: NodeSqliteDatabase;
beforeEach(async () => {
  db = await emptyBackupDb();
});
afterEach(() => db.close());

const text = (name: string) => ({ name, castingTime: '1', range: '1', material: null, duration: '1', description: 'X', higherLevels: null });
const makeSpell = (name: string, level: number) =>
  createCustomSpell(db, {
    level, school: 'evocation', ritual: false, concentration: false,
    components: { verbal: true, somatic: false, material: false }, classes: [], translations: { fr: text(name) },
  });
const makeSubclass = (extra: Partial<NewCustomOriginInput>) =>
  createCustomOrigin(db, { kind: 'subclass', classId: 'fighter', name: { fr: 'Voie test', en: 'Test path' }, ...extra });
const makeHero = (subclassRef: string, level: number, extra: Partial<NewCharacterInput> = {}) =>
  createCharacter(db, { name: 'Testeur', classes: [{ classId: 'fighter', level, subclassRef }], ...extra });

/** What the sheet and the play mode show. */
async function shown(id: number) {
  const character = (await getCharacter(db, id))!;
  return withSubclassSpells(db, character, await listCharacterSpells(db, id, 'fr'), 'fr');
}
const slugs = async (id: number) => (await shown(id)).map((s) => s.spell.slug);

describe('spells always prepared of a subclass', () => {
  it('come at their class level, marked, by level then name, and are never stored', async () => {
    await makeSpell('Étincelle', 0);
    await makeSpell('Aube', 1);
    const { ref } = await makeSubclass({ spells: [{ slug: 'test-bolt', level: 5 }, { slug: 'custom-aube', level: 3 }, { slug: 'custom-etincelle', level: 3 }] });
    const { id } = await makeHero(ref, 2);
    expect(await shown(id)).toEqual([]);
    await updateCharacter(db, id, { classes: [{ classId: 'fighter', level: 3, subclassRef: ref }] });
    expect((await shown(id)).map((s) => [s.spell.slug, s.status, s.sourceClass, s.subclass])).toEqual([
      ['custom-etincelle', 'known', 'fighter', 'Voie test'],
      ['custom-aube', 'always_prepared', 'fighter', 'Voie test'],
    ]);
    // The level of the class, not of the character.
    await updateCharacter(db, id, { classes: [{ classId: 'fighter', level: 3, subclassRef: ref }, { classId: 'monk', level: 9 }] });
    expect(await slugs(id)).toHaveLength(2);
    await updateCharacter(db, id, { classes: [{ classId: 'fighter', level: 5, subclassRef: ref }] });
    expect(await slugs(id)).toEqual(['custom-etincelle', 'custom-aube', 'test-bolt']);
    expect((await shown(id)).every((s) => s.id < 0)).toBe(true);
    expect(await db.getAllAsync('SELECT * FROM character_spells', [])).toEqual([]);
  });

  it('are in the version of the character’s mode, once with one it already has, in either edition', async () => {
    const { ref } = await makeSubclass({ spells: [{ slug: 'test-bolt', level: 1 }, { slug: 'srd51-test-bolt', level: 1 }] });
    const old = await makeHero(ref, 3, { edition: '2014', spellRuleset: '2014' });
    expect(await slugs(old.id)).toEqual(['srd51-test-bolt']);
    const { id } = await makeHero(ref, 3);
    expect(await slugs(id)).toEqual(['test-bolt']);
    const spellId = (await getSpellBySlug(db, 'srd51-test-bolt', 'fr'))!.id;
    await addCharacterSpell(db, id, { spellId, status: 'prepared' });
    expect((await shown(id)).map((s) => [s.spell.slug, s.status, s.subclass])).toEqual([['srd51-test-bolt', 'prepared', undefined]]);
  });

  it('leave out a spell deleted since, and go with the subclass', async () => {
    const spell = await makeSpell('Aube', 1);
    const { id: subclassId, ref } = await makeSubclass({ spells: [{ slug: 'custom-aube', level: 1 }, { slug: 'test-bolt', level: 1 }] });
    const { id } = await makeHero(ref, 1);
    expect(await slugs(id)).toHaveLength(2);
    await deleteUserSpell(db, spell);
    expect(await slugs(id)).toEqual(['test-bolt']);
    await deleteCustomOrigin(db, subclassId, { keepLabel: () => 'Voie test' });
    expect(await slugs(id)).toEqual([]);
  });
});

describe('spellcasting of a subclass', () => {
  const spellcasting = { ability: 'intelligence', list: 'wizard' } as const;

  it('gives the save DC, and slots to cast its spells with in play, undone exactly', async () => {
    const { ref, id: subclassId } = await makeSubclass({ spellcasting, spells: [{ slug: 'test-bolt', level: 3 }] });
    const { id } = await makeHero(ref, 3, { abilities: { intelligence: 16 } });
    expect(sheetNumbers((await getCharacter(db, id))!).spellcasting).toMatchObject([{ classId: 'fighter', ability: 'intelligence', saveDc: { value: 13 }, attack: { value: 5 } }]);
    const [spell] = await shown(id);
    const modes = async () => castModes(spell.spell, await getSpellSlots(db, id));
    expect(await modes()).toEqual([{ kind: 'slot', level: 1, available: 2, max: 2 }, { kind: 'noSlot' }]);
    const before = await takePlaySnapshot(db, id);
    await expendSpellSlot(db, id, 1);
    expect((await modes())[0]).toMatchObject({ available: 1 });
    await restorePlaySnapshot(db, id, before);
    expect((await modes())[0]).toMatchObject({ available: 2 });
    // The rules follow an edit at once.
    await updateCustomOrigin(db, subclassId, { spellcasting: null });
    expect(sheetNumbers((await getCharacter(db, id))!).spellcasting).toEqual([]);
    expect(await modes()).toEqual([{ kind: 'noSlot' }]);
  });

  it('is stored by level, left alone by another edit, and refused when wrong or on another kind', async () => {
    const made = await makeSubclass({ spellcasting, spells: [{ slug: 'b', level: 5 }, { slug: 'a', level: 3 }] });
    expect(made).toMatchObject({ spellcasting, spells: [{ slug: 'a', level: 3 }, { slug: 'b', level: 5 }] });
    expect(await updateCustomOrigin(db, made.id, { name: { fr: 'Autre' } })).toMatchObject({ spellcasting, spells: made.spells });
    for (const bad of [
      { spells: [{ slug: 'a', level: 0 }] },
      { spells: [{ slug: 'a', level: 1 }, { slug: 'a', level: 2 }] },
      { spellcasting: { ability: 'luck' as never, list: 'wizard' as const } },
      { spellcasting: { ability: 'wisdom' as const, list: 'nobody' as never } },
    ]) {
      await expect(updateCustomOrigin(db, made.id, bad)).rejects.toMatchObject({ code: 'invalid_input' });
    }
    await expect(createCustomOrigin(db, { kind: 'species', name: { fr: 'X' }, spellcasting })).rejects.toMatchObject({ code: 'invalid_input' });
    expect(await getCustomOrigin(db, made.id)).toMatchObject({ spellcasting, spells: made.spells });
  });

  it('keeps the class it picks from: that class is not deleted while the subclass uses its list', async () => {
    const cls = await createCustomClass(db, customClassInput());
    const made = await makeSubclass({ spellcasting: { ability: 'wisdom', list: cls.classId } });
    expect((await getCustomClassUsage(db, cls.id, 'fr')).subclasses).toEqual(['Voie test']);
    await expect(deleteCustomClass(db, cls.id)).rejects.toMatchObject({ code: 'class_in_use' });
    await updateCustomOrigin(db, made.id, { spellcasting });
    await deleteCustomClass(db, cls.id);
  });

  it('come from a species and its option too, by the level of the character', async () => {
    const species = await createCustomOrigin(db, { kind: 'species', name: { fr: 'Peuple test' }, spells: [{ slug: 'test-bolt', level: 3 }] });
    await makeSpell('Aube', 1);
    const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: species.ref, name: { fr: 'Lignée test' }, spells: [{ slug: 'custom-aube', level: 1 }] });
    const { id } = await createCharacter(db, { name: 'Testeur', speciesRef: species.ref, speciesOptionRef: option.ref, classes: [{ classId: 'fighter', level: 2 }] });
    expect((await shown(id)).map((s) => [s.spell.slug, s.status, s.sourceClass, s.subclass])).toEqual([['custom-aube', 'always_prepared', null, 'Lignée test']]);
    await updateCharacter(db, id, { classes: [{ classId: 'fighter', level: 2 }, { classId: 'monk', level: 1 }] });
    expect((await slugs(id)).sort()).toEqual(['custom-aube', 'test-bolt']);
  });
});
