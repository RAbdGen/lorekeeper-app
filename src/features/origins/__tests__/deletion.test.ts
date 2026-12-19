import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { createCharacter, getCharacter, type NewCharacterInput } from '../../../db/characters';
import { createCustomOrigin, updateCustomOrigin } from '../../../db/customOrigins';
import { migrateDatabase } from '../../../db/migrate';
import type { Locale } from '../../../db/spells';
import { deleteOrigin } from '..';

/** The name kept on the sheets when a custom option is deleted: the label shown at that moment, whatever the stored text. */

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});

afterEach(() => db.close());

const noOriginals = { species: null, background: null, subclasses: {} };
const chosen = (input: Partial<NewCharacterInput>) => createCharacter(db, { name: 'Test', originals: noOriginals, ...input });

/** Deletes a lineage of `speciesRef` used by a character whose stored text is `text`; the species text kept. */
async function keptFor(speciesRef: string, text: string, name: { fr?: string; en?: string }, locale: Locale, renamed?: string) {
  const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: speciesRef, name });
  const c = await chosen({ species: text, speciesRef, speciesOptionRef: option.ref });
  if (renamed) await updateCustomOrigin(db, option.id, { name: { fr: renamed } });
  await deleteOrigin(db, option.id, locale);
  const after = await getCharacter(db, c.id);
  expect(after).toMatchObject({ speciesRef: null, speciesOptionRef: null });
  return after?.species;
}

describe('name kept when a species option is deleted', () => {
  it('uses the current name of a renamed species', async () => {
    const folk = await createCustomOrigin(db, { kind: 'species', name: { fr: 'Ancien peuple' } });
    const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: folk.ref, name: { fr: 'Branche' } });
    const c = await chosen({ species: 'Ancien peuple (Branche)', speciesRef: folk.ref, speciesOptionRef: option.ref });
    await updateCustomOrigin(db, folk.id, { name: { fr: 'Nouveau peuple' } });
    await deleteOrigin(db, option.id, 'fr');
    expect((await getCharacter(db, c.id))?.species).toBe('Nouveau peuple (Branche)');
  });

  it('is written in the chosen language, both halves', async () => {
    const name = { fr: 'Brumes test', en: 'Test mists' };
    expect(await keptFor('srd:2024:elf', 'Elf (Test mists)', name, 'fr')).toBe('Elfe (Brumes test)');
    expect(await keptFor('srd:2024:elf', 'Elfe (Brumes test)', name, 'en')).toBe('Elf (Test mists)');
  });

  it('uses the current name of a renamed option, even contained in the stored text', async () => {
    expect(await keptFor('srd:2024:orc', 'Orc (Ombreval)', { fr: 'Ombreval' }, 'fr', 'Ombre')).toBe('Orc (Ombre)');
    expect(await keptFor('srd:2024:tiefling', 'Tieffelin', { fr: 'Fel' }, 'fr')).toBe('Tieffelin (Fel)');
  });

  it('never mixes the former and the current option', async () => {
    expect(await keptFor('srd:2024:elf', 'Elfe des brumes', { fr: 'Elfe des brumes' }, 'fr', 'Elfe du givre')).toBe('Elfe du givre');
    expect(await keptFor('srd:2024:elf', '', { fr: 'Lignage test' }, 'fr')).toBe('Elfe (Lignage test)');
  });

  it('keeps the stored text, else the option, when the catalog no longer knows the species', async () => {
    expect(await keptFor('srd:2024:gone', 'Peuple oublié (Branche)', { fr: 'Branche' }, 'fr')).toBe('Peuple oublié (Branche)');
    expect(await keptFor('srd:2024:gone', '', { fr: 'Branche' }, 'fr')).toBe('Branche');
  });
});

describe('original text left by a deletion', () => {
  it('is the kept name, for a field that has none', async () => {
    const folk = await createCustomOrigin(db, { kind: 'species', name: { fr: 'Peuple test' } });
    const past = await createCustomOrigin(db, { kind: 'background', name: { fr: 'Passé test', en: 'Test past' } });
    const path = await createCustomOrigin(db, { kind: 'subclass', classId: 'wizard', name: { fr: 'École test' } });
    const c = await chosen({
      speciesRef: folk.ref,
      backgroundRef: past.ref,
      classes: [
        { classId: 'wizard', level: 3, subclassRef: path.ref },
        { classId: 'rogue', level: 1 },
      ],
    });
    await deleteOrigin(db, folk.id, 'fr');
    await deleteOrigin(db, past.id, 'en');
    await deleteOrigin(db, path.id, 'fr');
    expect(await getCharacter(db, c.id)).toMatchObject({
      species: 'Peuple test',
      background: 'Test past',
      classes: [{ subclass: 'École test', subclassRef: null }, { subclass: null }],
      originals: { species: 'Peuple test', background: 'Test past', subclasses: { wizard: 'École test' } },
    });
  });

  it('never replaces an original that exists', async () => {
    const folk = await createCustomOrigin(db, { kind: 'species', name: { fr: 'Peuple test' } });
    const c = await createCharacter(db, {
      name: 'Import',
      species: 'Peuple test',
      speciesRef: folk.ref,
      originals: { ...noOriginals, species: 'Texte espèce' },
    });
    await deleteOrigin(db, folk.id, 'fr');
    expect(await getCharacter(db, c.id)).toMatchObject({ species: 'Peuple test', originals: { species: 'Texte espèce' } });
  });
});
