import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import { createCharacter, duplicateCharacter, getCharacter, listCharacters, updateCharacter } from '../characters';
import {
  createCustomOrigin,
  customOriginName,
  deleteCustomOrigin,
  getCustomOrigin,
  getCustomOriginUsage,
  lastCustomOriginId,
  listCustomOriginUsage,
  listCustomOrigins,
  updateCustomOrigin,
  type CustomOrigin,
  type CustomOriginUse,
} from '../customOrigins';
import { DataError } from '../errors';
import { migrateDatabase } from '../migrate';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});

afterEach(() => db.close());

async function code(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return error instanceof DataError ? error.code : 'other';
  }
}

describe('custom origins repository', () => {
  it('creates, lists, reads and updates an option, names trimmed, kind and class fixed', async () => {
    const folk = await createCustomOrigin(db, { kind: 'species', name: { fr: '  Peuple test ', en: '' }, edition: '2014' });
    expect(folk).toMatchObject({
      ref: `custom:${folk.id}`,
      kind: 'species',
      classId: null,
      parentRef: null,
      edition: '2014',
      name: { fr: 'Peuple test', en: '' },
      description: { fr: '', en: '' },
    });
    const subclass = await createCustomOrigin(db, {
      kind: 'subclass',
      classId: 'ranger',
      name: { en: 'Test Ranger Path' },
      description: { en: 'First paragraph.\n• First point' },
    });
    const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: 'srd:2014:elf', name: { fr: 'Elfe test' } });

    expect((await listCustomOrigins(db)).map((o) => o.id)).toEqual([folk.id, subclass.id, option.id]);
    expect((await listCustomOrigins(db, { kind: 'subclass', classId: 'ranger' })).map((o) => o.id)).toEqual([subclass.id]);
    expect(await listCustomOrigins(db, { kind: 'subclass', classId: 'wizard' })).toEqual([]);
    expect((await listCustomOrigins(db, { parentRef: 'srd:2014:elf' })).map((o) => o.id)).toEqual([option.id]);

    const renamed = await updateCustomOrigin(db, folk.id, { name: { en: 'Test folk' }, edition: null, description: { fr: 'Peuple des forêts' } });
    expect(renamed).toMatchObject({ name: { fr: 'Peuple test', en: 'Test folk' }, edition: null, description: { fr: 'Peuple des forêts', en: '' } });
    expect(await getCustomOrigin(db, 999)).toBeNull();
  });

  it('falls back to the other language for the name', async () => {
    const only = await createCustomOrigin(db, { kind: 'background', name: { en: 'Custom background' } });
    expect(customOriginName(only, 'fr')).toBe('Custom background');
    expect(customOriginName(only, 'en')).toBe('Custom background');
    const both = await createCustomOrigin(db, { kind: 'background', name: { en: 'Custom background', fr: 'Historique perso' } });
    expect(customOriginName(both, 'fr')).toBe('Historique perso');
  });

  it('rejects an option without a name, a subclass without a class, an option without a species', async () => {
    expect(await code(createCustomOrigin(db, { kind: 'species', name: { fr: ' ', en: '' } }))).toBe('invalid_input');
    expect(await code(createCustomOrigin(db, { kind: 'subclass', name: { fr: 'X' } }))).toBe('invalid_input');
    expect(await code(createCustomOrigin(db, { kind: 'species', classId: 'wizard', name: { fr: 'X' } }))).toBe('invalid_input');
    expect(await code(createCustomOrigin(db, { kind: 'species_option', name: { fr: 'X' } }))).toBe('invalid_input');
    expect(await code(createCustomOrigin(db, { kind: 'species_option', parentRef: 'custom:77', name: { fr: 'X' } }))).toBe(
      'invalid_input',
    );
    expect(await code(createCustomOrigin(db, { kind: 'species_option', parentRef: 'srd:2024:elf/drow', name: { fr: 'X' } }))).toBe(
      'invalid_input',
    );
    expect(await code(createCustomOrigin(db, { kind: 'background', parentRef: 'srd:2024:elf', name: { fr: 'X' } }))).toBe(
      'invalid_input',
    );
    const bg = await createCustomOrigin(db, { kind: 'background', name: { fr: 'Historique perso' } });
    expect(await code(updateCustomOrigin(db, bg.id, { name: { fr: '' } }))).toBe('invalid_input');
    expect(await code(updateCustomOrigin(db, 999, { name: { fr: 'X' } }))).toBe('not_found');
    expect(await listCustomOrigins(db)).toHaveLength(1);
  });

  it('counts the characters using an option and refuses to delete it', async () => {
    const species = await createCustomOrigin(db, { kind: 'species', name: { fr: 'Peuple test' } });
    const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: species.ref, name: { fr: 'Haut peuple' } });
    const hero = await createCharacter(db, { name: 'Aria', speciesRef: species.ref, speciesOptionRef: option.ref });
    await createCharacter(db, { name: 'Brann', speciesRef: species.ref });

    expect(await getCustomOriginUsage(db, species.id)).toEqual({ characters: 2, children: 1 });
    expect(await getCustomOriginUsage(db, option.id)).toEqual({ characters: 1, children: 0 });
    expect(await code(deleteCustomOrigin(db, option.id))).toBe('origin_in_use');
    // A species with options is never deleted, even with a text fallback: its options go first.
    expect(await code(deleteCustomOrigin(db, species.id, { keepLabel: () => 'X' }))).toBe('origin_in_use');
    expect(await getCharacter(db, hero.id)).toMatchObject({ speciesRef: species.ref, speciesOptionRef: option.ref });
    expect(await listCustomOrigins(db)).toHaveLength(2);
  });

  it('deletes an unused option, or replaces the ref by its name as text when asked', async () => {
    const unused = await createCustomOrigin(db, { kind: 'background', name: { fr: 'Inutile' } });
    await deleteCustomOrigin(db, unused.id);
    expect(await getCustomOrigin(db, unused.id)).toBeNull();

    const bg = await createCustomOrigin(db, { kind: 'background', name: { en: 'Custom background', fr: 'Historique perso' } });
    const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: 'srd:2014:elf', name: { fr: 'Elfe test' } });
    const subclass = await createCustomOrigin(db, { kind: 'subclass', classId: 'ranger', name: { en: 'Test Ranger Path' } });
    const hero = await createCharacter(db, {
      name: 'Brann',
      edition: '2014',
      species: 'Elfe',
      speciesRef: 'srd:2014:elf',
      speciesOptionRef: option.ref,
      background: 'Historique perso',
      backgroundRef: bg.ref,
      classes: [
        { classId: 'ranger', level: 4, subclass: 'Voie test', subclassRef: subclass.ref },
        { classId: 'rogue', level: 1 },
      ],
    });

    const uses: CustomOriginUse[] = [];
    const keep = (label: string) => ({
      keepLabel: (use: CustomOriginUse, customs: readonly CustomOrigin[]) => {
        expect(customs.length).toBeGreaterThan(0);
        uses.push(use);
        return label;
      },
    });
    expect((await deleteCustomOrigin(db, bg.id, keep(' Custom background '))).ref).toBe(bg.ref);
    await deleteCustomOrigin(db, option.id, keep('Elfe (Elfe test)'));
    // Never left empty: the option's own name.
    await deleteCustomOrigin(db, subclass.id, keep(' '));
    expect(uses).toEqual([
      { field: 'background', background: 'Historique perso', backgroundRef: bg.ref },
      { field: 'species', species: 'Elfe', speciesRef: 'srd:2014:elf', speciesOptionRef: option.ref },
      { field: 'subclass', subclass: 'Voie test', subclassRef: subclass.ref, classId: 'ranger' },
    ]);
    const after = await getCharacter(db, hero.id);
    expect(after).toMatchObject({
      background: 'Custom background',
      backgroundRef: null,
      // Text only: with the species ref kept, the sheet would show the catalog's "Elfe" and hide the option.
      species: 'Elfe (Elfe test)',
      speciesRef: null,
      speciesOptionRef: null,
    });
    expect(after?.classes.map((c) => [c.subclass, c.subclassRef])).toEqual([
      ['Test Ranger Path', null],
      [null, null],
    ]);
    expect(await listCustomOrigins(db)).toEqual([]);
  });

  it('counts the usage of every option at once, the same as one by one', async () => {
    const folk = await createCustomOrigin(db, { kind: 'species', name: { fr: 'Peuple test' } });
    const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: folk.ref, name: { fr: 'Lignage test' } });
    const path = await createCustomOrigin(db, { kind: 'subclass', classId: 'ranger', name: { fr: 'Voie test' } });
    const unused = await createCustomOrigin(db, { kind: 'background', name: { fr: 'Inutile' } });
    await createCharacter(db, {
      name: 'A',
      speciesRef: folk.ref,
      speciesOptionRef: option.ref,
      classes: [{ classId: 'ranger', level: 1, subclassRef: path.ref }, { classId: 'rogue', level: 1 }],
    });
    await createCharacter(db, { name: 'B', speciesRef: folk.ref });
    const all = await listCustomOriginUsage(db);
    expect(all.get(folk.id)).toEqual({ characters: 2, children: 1 });
    expect(all.get(option.id)).toEqual({ characters: 1, children: 0 });
    expect(all.get(path.id)).toEqual({ characters: 1, children: 0 });
    expect(all.get(unused.id)).toEqual({ characters: 0, children: 0 });
    for (const [id, usage] of all) expect(usage).toEqual(await getCustomOriginUsage(db, id));
  });
});

describe('original texts', () => {
  const imported = {
    name: 'Import',
    edition: '2014' as const,
    species: ' Texte espèce ',
    background: 'Texte historique',
    classes: [
      { classId: 'ranger' as const, level: 3, subclass: 'Texte sous-classe' },
      { classId: 'rogue' as const, level: 1 },
    ],
  };
  const originals = { species: 'Texte espèce', background: 'Texte historique', subclasses: { ranger: 'Texte sous-classe' } };

  it('keeps the texts of a new character that come without a ref, never a label', async () => {
    expect((await createCharacter(db, imported)).originals).toEqual(originals);
    const chosen = await createCharacter(db, {
      name: 'Chosen',
      species: 'Elfe',
      speciesRef: 'srd:2024:elf',
      background: 'Sage',
      backgroundRef: 'srd:2024:sage',
      classes: [{ classId: 'wizard', level: 3, subclass: 'Évocateur', subclassRef: 'srd:2024:evoker' }],
    });
    expect(chosen.originals).toEqual({ species: null, background: null, subclasses: {} });
    // Given explicitly (the form): taken as is, a text that is a label is not an original.
    const given = await createCharacter(db, { name: 'Given', species: 'Nom gardé', originals: { species: null, background: null, subclasses: {} } });
    expect(given.originals.species).toBeNull();
  });

  it('survives every later choice, clear and text', async () => {
    const hero = await createCharacter(db, imported);
    await updateCharacter(db, hero.id, { species: 'Elfe', speciesRef: 'srd:2014:elf' });
    await updateCharacter(db, hero.id, { species: 'Nain', speciesRef: 'srd:2014:dwarf' });
    await updateCharacter(db, hero.id, { species: '', speciesRef: null, background: '', classes: [] });
    // Not even an update that claims other originals.
    const patch = { species: 'Autre', originals: { species: 'Autre', background: null, subclasses: {} } };
    expect((await updateCharacter(db, hero.id, patch)).originals).toEqual(originals);
    expect((await getCharacter(db, hero.id))?.species).toBe('Autre');
  });

  it('keeps a subclass text when its class is removed, replaced, then added again', async () => {
    const hero = await createCharacter(db, imported);
    const gone = await updateCharacter(db, hero.id, { classes: [{ classId: 'druid', level: 2 }] });
    expect(gone.classes.map((c) => c.classId)).toEqual(['druid']);
    expect(gone.originals.subclasses).toEqual({ ranger: 'Texte sous-classe' });
    const back = await updateCharacter(db, hero.id, { classes: [{ classId: 'ranger', level: 1 }] });
    expect(back.classes[0].subclass).toBeNull();
    expect(back.originals.subclasses).toEqual({ ranger: 'Texte sous-classe' });
  });

  it('is copied by a duplicate, choices and all', async () => {
    const hero = await createCharacter(db, imported);
    await updateCharacter(db, hero.id, { species: 'Elfe', speciesRef: 'srd:2014:elf' });
    const copy = await duplicateCharacter(db, hero.id, { locale: 'fr' });
    expect(copy).toMatchObject({ species: 'Elfe', speciesRef: 'srd:2014:elf', originals });
    // The label of a chosen species is not an original of its copy.
    const chosen = await createCharacter(db, { name: 'C', species: 'Elfe', speciesRef: 'srd:2024:elf' });
    await updateCharacter(db, chosen.id, { speciesRef: null });
    expect((await duplicateCharacter(db, chosen.id, { locale: 'fr' })).originals.species).toBeNull();
  });

  it('adds the ones a sheet does not have on an update, and only those', async () => {
    const hero = await createCharacter(db, { ...imported, background: '' });
    const added = { species: 'Autre', background: ' Texte ajouté ', subclasses: { ranger: 'Autre', rogue: 'Voie test' } };
    expect((await updateCharacter(db, hero.id, { originals: added })).originals).toEqual({
      species: 'Texte espèce',
      background: 'Texte ajouté',
      subclasses: { ranger: 'Texte sous-classe', rogue: 'Voie test' },
    });
  });

  it('survives the deletion of a chosen custom option, whose kept name is the original of a field without one', async () => {
    const folk = await createCustomOrigin(db, { kind: 'species', name: { fr: 'Peuple test' } });
    const path = await createCustomOrigin(db, { kind: 'subclass', classId: 'ranger', name: { fr: 'Voie test' } });
    const hero = await createCharacter(db, imported);
    await updateCharacter(db, hero.id, {
      species: 'Peuple test',
      speciesRef: folk.ref,
      classes: [{ classId: 'ranger', level: 3, subclass: 'Voie test', subclassRef: path.ref }],
    });
    const blank = await createCharacter(db, { name: 'Blank', species: 'Peuple test', speciesRef: folk.ref });
    await deleteCustomOrigin(db, folk.id, { keepLabel: () => 'Peuple test' });
    await deleteCustomOrigin(db, path.id, { keepLabel: () => 'Voie test' });
    expect(await getCharacter(db, hero.id)).toMatchObject({
      species: 'Peuple test',
      speciesRef: null,
      classes: [{ subclass: 'Voie test', subclassRef: null }],
      originals,
    });
    expect(await getCharacter(db, blank.id)).toMatchObject({ species: 'Peuple test', originals: { species: 'Peuple test' } });
    expect((await duplicateCharacter(db, blank.id, { locale: 'fr' })).originals.species).toBe('Peuple test');
  });

  it('tells a ref newer than a list from a deleted one', async () => {
    expect(await lastCustomOriginId(db)).toBe(0);
    const a = await createCustomOrigin(db, { kind: 'background', name: { fr: 'A' } });
    await deleteCustomOrigin(db, a.id);
    expect(await lastCustomOriginId(db)).toBe(a.id);
    const b = await createCustomOrigin(db, { kind: 'background', name: { fr: 'B' } });
    expect([b.id > a.id, await lastCustomOriginId(db)]).toEqual([true, b.id]);
  });
});

describe('character origin refs', () => {
  it('stores, reads, lists and duplicates the refs next to the free text', async () => {
    const custom = await createCustomOrigin(db, { kind: 'subclass', classId: 'wizard', name: { fr: 'École test' } });
    const hero = await createCharacter(db, {
      name: 'Aria',
      species: 'Elfe (Drow)',
      speciesRef: 'srd:2024:elf',
      speciesOptionRef: 'srd:2024:elf/drow',
      background: 'Sage',
      backgroundRef: 'srd:2024:sage',
      classes: [
        { classId: 'wizard', level: 5, subclass: 'École test', subclassRef: custom.ref },
        { classId: 'fighter', level: 1, subclassRef: null },
      ],
    });
    expect(hero).toMatchObject({
      species: 'Elfe (Drow)',
      speciesRef: 'srd:2024:elf',
      speciesOptionRef: 'srd:2024:elf/drow',
      backgroundRef: 'srd:2024:sage',
    });
    expect(hero.classes.map((c) => c.subclassRef)).toEqual([custom.ref, null]);
    expect((await listCharacters(db))[0]).toMatchObject({ speciesRef: 'srd:2024:elf', backgroundRef: 'srd:2024:sage' });

    const copy = await duplicateCharacter(db, hero.id, { locale: 'fr' });
    expect(copy).toMatchObject({ speciesRef: 'srd:2024:elf', speciesOptionRef: 'srd:2024:elf/drow', backgroundRef: 'srd:2024:sage' });
    expect(copy.classes.map((c) => c.subclassRef)).toEqual([custom.ref, null]);
    expect(await getCustomOriginUsage(db, custom.id)).toEqual({ characters: 2, children: 0 });

    // Clearing a ref keeps the text.
    const cleared = await updateCharacter(db, hero.id, { speciesRef: null, speciesOptionRef: null });
    expect(cleared).toMatchObject({ species: 'Elfe (Drow)', speciesRef: null, speciesOptionRef: null, backgroundRef: 'srd:2024:sage' });
  });

  it('rejects malformed refs, unknown custom rows, wrong kinds and options of another species', async () => {
    const hero = await createCharacter(db, { name: 'Aria', speciesRef: 'srd:2024:elf' });
    const bg = await createCustomOrigin(db, { kind: 'background', name: { fr: 'Historique perso' } });
    const subclass = await createCustomOrigin(db, { kind: 'subclass', classId: 'ranger', name: { en: 'Test Ranger Path' } });
    const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: 'srd:2014:elf', name: { fr: 'Elfe test' } });

    const cases: Parameters<typeof updateCharacter>[2][] = [
      { speciesRef: 'elf' },
      { speciesRef: 'srd:2024:elf/drow' },
      { speciesOptionRef: 'srd:2024:elf' },
      { speciesRef: 'custom:999' },
      { speciesRef: bg.ref },
      { backgroundRef: subclass.ref },
      { speciesOptionRef: 'srd:2024:dwarf/x' },
      { speciesOptionRef: option.ref },
      { speciesRef: null, speciesOptionRef: 'srd:2024:elf/drow' },
      { classes: [{ classId: 'wizard', level: 1, subclassRef: subclass.ref }] },
      { classes: [{ classId: 'wizard', level: 1, subclassRef: 'srd:2024:evoker/x' }] },
    ];
    for (const patch of cases) expect([patch, await code(updateCharacter(db, hero.id, patch))]).toEqual([patch, 'invalid_input']);
    expect(await code(createCharacter(db, { name: 'B', speciesOptionRef: 'srd:2024:elf/drow' }))).toBe('invalid_input');

    // The option fits once the species matches, in the same patch or after it.
    await updateCharacter(db, hero.id, { speciesRef: 'srd:2014:elf', speciesOptionRef: option.ref });
    await updateCharacter(db, hero.id, { classes: [{ classId: 'ranger', level: 3, subclassRef: subclass.ref }] });
    expect(await getCharacter(db, hero.id)).toMatchObject({ speciesRef: 'srd:2014:elf', speciesOptionRef: option.ref });
  });
});
