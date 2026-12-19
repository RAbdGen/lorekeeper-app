import { loadSrdOrigins } from '../../../data/origins';
import * as characters from '../../../db/characters';
import { migrateDatabase } from '../../../db/migrate';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { validateDraft } from '../../characters/form';
import { buildOriginCatalog } from '../../origins';
import { linkImportedOrigins } from '../linkOrigins';
import { saveImportedCharacter } from '../save';
import { draftFromImport } from '../toDraft';

// The SRD alone: these tests are about its entries, whatever the official index holds.
const catalog = buildOriginCatalog(loadSrdOrigins());

// A synthetic sheet: nothing from a real character.
const sheet = (over: Partial<characters.NewCharacterInput> = {}): characters.NewCharacterInput => ({
  name: 'Synthetic',
  edition: '2014',
  hpMax: 20,
  armorClassOverride: 15,
  species: 'Nain des collines',
  background: 'Acolyte',
  classes: [{ classId: 'wizard', level: 5, subclass: 'Évocateur' }],
  ...over,
});
const linked = (character: characters.NewCharacterInput, locale: 'fr' | 'en' = 'fr') =>
  draftFromImport(character, 'ft', { catalog, locale });
const patchOf = (draft: ReturnType<typeof linked>) => {
  const result = validateDraft(draft, 'ft');
  if (!result.ok) throw new Error('draft should validate');
  return result.patch;
};

describe('linking an imported sheet to the SRD of its edition', () => {
  it('links species and subrace, background and subclass when the text names exactly one entry', () => {
    const draft = linked(sheet());
    expect(draft).toMatchObject({
      speciesRef: 'srd:2014:dwarf',
      speciesOptionRef: 'srd:2014:dwarf/hill-dwarf',
      species: 'Nain des collines',
      backgroundRef: 'srd:2014:acolyte',
      background: 'Acolyte',
    });
    expect(draft.classes[0]).toMatchObject({ subclassRef: 'srd:2014:school-of-evocation', subclass: 'École de l’Évocation' });
  });

  it('labels the choice in the language of the app', () => {
    expect(linked(sheet(), 'en').species).toBe('Hill Dwarf');
    expect(linked(sheet(), 'en').classes[0].subclass).toBe('School of Evocation');
  });

  it('never changes the text of the sheet: the originals are the sheet’s words, as stored', () => {
    const draft = linked(sheet());
    const expected = { species: 'Nain des collines', background: 'Acolyte', subclasses: { wizard: 'Évocateur' } };
    expect(patchOf(draft).originals).toEqual(expected);
    expect(draft.originals.species).toBe('Nain des collines');
    expect(draft.classes[0].original).toBe('Évocateur');
  });

  it('changes no number of the sheet, only the links and their labels', () => {
    const plain = patchOf(draftFromImport(sheet(), 'ft'));
    const withLinks = patchOf(linked(sheet()));
    const strip = (p: typeof plain) => ({
      ...p,
      species: undefined,
      speciesRef: undefined,
      speciesOptionRef: undefined,
      background: undefined,
      backgroundRef: undefined,
      classes: p.classes?.map((c) => ({ ...c, subclass: undefined, subclassRef: undefined })),
    });
    expect(strip(withLinks)).toEqual(strip(plain));
    expect(withLinks.armorClassOverride).toBe(15);
  });

  it('keeps a free text that names nothing, or several, or another edition', () => {
    const draft = linked(sheet({ species: 'Nain des montagnes', background: 'Noble', classes: [{ classId: 'wizard', level: 5, subclass: 'Maître des brumes' }] }));
    expect(draft).toMatchObject({ speciesRef: null, speciesOptionRef: null, backgroundRef: null, species: 'Nain des montagnes' });
    expect(draft.classes[0]).toMatchObject({ subclassRef: null, subclass: 'Maître des brumes' });
    // "Criminel" is a 2024 background only: a 2014 sheet keeps its text.
    expect(linked(sheet({ background: 'Criminel' })).backgroundRef).toBeNull();
  });

  it('only links a subclass of the class of its row', () => {
    const draft = linked(sheet({ classes: [{ classId: 'fighter', level: 3, subclass: 'Évocateur' }] }));
    expect(draft.classes[0].subclassRef).toBeNull();
    const champion = linked(sheet({ classes: [{ classId: 'fighter', level: 3, subclass: 'Champion' }] }));
    expect(champion.classes[0].subclassRef).toBe('srd:2014:champion');
  });

  it('uses the edition of the character', () => {
    const draft = linked(sheet({ edition: '2024', species: 'Elfe (Drow)', background: 'Criminel' }));
    expect(draft).toMatchObject({ speciesRef: 'srd:2024:elf', speciesOptionRef: 'srd:2024:elf/drow', backgroundRef: 'srd:2024:criminal' });
    expect(draft.classes[0].subclassRef).toBe('srd:2024:evoker');
    // Hill Dwarf is a 2014 option: it is not invented in 2024.
    expect(linked(sheet({ edition: '2024' })).speciesRef).toBeNull();
  });

  it('leaves a field the draft already has a choice for', () => {
    const base = draftFromImport(sheet(), 'ft');
    const chosen = { ...base, speciesRef: 'srd:2014:elf', speciesOptionRef: null, species: 'Elfe' };
    expect(linkImportedOrigins(chosen, catalog, 'fr')).toMatchObject({ speciesRef: 'srd:2014:elf', species: 'Elfe' });
  });

  it('stores the sheet’s text as the original, and the link as the choice', async () => {
    const db = new NodeSqliteDatabase();
    await migrateDatabase(db);
    const id = await saveImportedCharacter(db, patchOf(linked(sheet())), [], '');
    const saved = await characters.getCharacter(db, id);
    expect(saved).toMatchObject({
      speciesRef: 'srd:2014:dwarf',
      speciesOptionRef: 'srd:2014:dwarf/hill-dwarf',
      backgroundRef: 'srd:2014:acolyte',
      originals: { species: 'Nain des collines', background: 'Acolyte', subclasses: { wizard: 'Évocateur' } },
    });
    expect(saved?.classes[0]).toMatchObject({ subclassRef: 'srd:2014:school-of-evocation' });
    db.close();
  });
});
