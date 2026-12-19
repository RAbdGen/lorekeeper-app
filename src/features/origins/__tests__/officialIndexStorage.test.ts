import { applyBackup, readBackupData } from '../../../db/backup';
import { createCharacter, duplicateCharacter, getCharacter, type NewCharacterInput } from '../../../db/characters';
import { createCustomOrigin, listCustomOrigins } from '../../../db/customOrigins';
import { migrateDatabase } from '../../../db/migrate';
import { emptyBackupDb } from '../../../test-utils/backupFixture';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { SYNTHETIC_INDEX, syntheticCatalog } from '../../../test-utils/officialIndexFixture';
import { BackupError, parseBackup } from '../../backup/format';
import { createBackup, type BackupMeta } from '../../backup/run';
import { emptyClassDraft, emptyDraft, offeredOriginals, setDraftSpecies, setDraftSubclass, validateDraft } from '../../characters/form';
import { linkImportedOrigins } from '../../import/linkOrigins';
import { deleteOrigin, keptLabel, makeLookup, resolveSpecies } from '..';

/**
 * What the layers that store a ref do with a ref to an entry of the official index (`srd:<edition>:<id>`, the
 * historical prefix): the database, a duplicate, a backup, the text a deletion keeps, the originals a form
 * offers back, an import. None of it knows the catalog but the label of a deleted option and the form.
 */
const catalog = syntheticCatalog();
const lookup = makeLookup(catalog, []);
const ZORBLAT = 'srd:2024:zorblat';
const RED = 'srd:2024:zorblat/zorblat-red';

let db: NodeSqliteDatabase;
beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});
afterEach(() => db.close());

const noOriginals = { species: null, background: null, subclasses: {} };
const sheet = (over: Partial<NewCharacterInput> = {}): NewCharacterInput & { name: string } => ({
  name: 'Synthetic',
  originals: noOriginals,
  species: 'Zorblate rouge',
  speciesRef: ZORBLAT,
  speciesOptionRef: RED,
  background: 'Errant de nulle part',
  backgroundRef: 'srd:2024:wanderer-of-nowhere',
  classes: [{ classId: 'barbarian', level: 3, subclass: 'Voie de Zorb', subclassRef: 'srd:2024:path-of-zorb' }],
  ...over,
});

describe('refs to the index in the database', () => {
  it('stores and returns species, option, background and subclass refs', async () => {
    const c = await createCharacter(db, sheet());
    const read = await getCharacter(db, c.id);
    expect(read).toMatchObject({ speciesRef: ZORBLAT, speciesOptionRef: RED, backgroundRef: 'srd:2024:wanderer-of-nowhere' });
    expect(read?.classes[0].subclassRef).toBe('srd:2024:path-of-zorb');
    // Labelled from the catalog that knows the index.
    expect(resolveSpecies(lookup, read!, 'en')).toMatchObject({ label: 'Red Zorblat', source: 'index' });
  });

  it('accepts the user\'s options as children of an index species, and a character that picks them', async () => {
    const own = await createCustomOrigin(db, { kind: 'species_option', parentRef: ZORBLAT, name: { fr: 'Zorblate perso' } });
    expect(own.parentRef).toBe(ZORBLAT);
    expect((await listCustomOrigins(db, { parentRef: ZORBLAT })).map((o) => o.id)).toEqual([own.id]);
    const c = await createCharacter(db, sheet({ speciesOptionRef: own.ref }));
    expect((await getCharacter(db, c.id))?.speciesOptionRef).toBe(own.ref);
    // A parent that is neither a species ref nor an existing custom species is still refused.
    await expect(createCustomOrigin(db, { kind: 'species_option', parentRef: 'custom:99', name: { fr: 'x' } })).rejects.toThrow();
    await expect(createCustomOrigin(db, { kind: 'species_option', parentRef: 'index:2024:zorblat', name: { fr: 'x' } })).rejects.toThrow();
  });

  it('copies them as they are in a duplicate', async () => {
    const own = await createCustomOrigin(db, { kind: 'species_option', parentRef: ZORBLAT, name: { fr: 'Zorblate perso' } });
    const c = await createCharacter(db, sheet({ speciesOptionRef: own.ref }));
    const copy = await duplicateCharacter(db, c.id, { locale: 'fr', levelChanges: { barbarian: 5 } });
    expect(copy.id).not.toBe(c.id);
    expect(copy).toMatchObject({ speciesRef: ZORBLAT, speciesOptionRef: own.ref, backgroundRef: 'srd:2024:wanderer-of-nowhere' });
    expect(copy.classes[0]).toMatchObject({ level: 5, subclassRef: 'srd:2024:path-of-zorb' });
    const plain = await duplicateCharacter(db, (await createCharacter(db, sheet())).id, { locale: 'en' });
    expect(plain.speciesOptionRef).toBe(RED);
  });
});

describe('deleting an option of an index species', () => {
  it('keeps the label the index gave, in the chosen language, as the text of the sheet', async () => {
    const own = await createCustomOrigin(db, { kind: 'species_option', parentRef: ZORBLAT, name: { fr: 'Branche', en: 'Branch' } });
    const c = await createCharacter(db, sheet({ species: 'x', speciesOptionRef: own.ref }));
    await deleteOrigin(db, own.id, 'en', catalog);
    expect(await getCharacter(db, c.id)).toMatchObject({ species: 'Zorblat (Branch)', speciesRef: null, speciesOptionRef: null });
  });

  it('keeps the stored text when the entry is no longer in the index', async () => {
    const own = await createCustomOrigin(db, { kind: 'species_option', parentRef: ZORBLAT, name: { fr: 'Branche', en: 'Branch' } });
    const c = await createCharacter(db, sheet({ species: 'Zorblate (Branche)', speciesOptionRef: own.ref }));
    await deleteOrigin(db, own.id, 'fr'); // the embedded catalog, whose index is empty
    expect(await getCharacter(db, c.id)).toMatchObject({ species: 'Zorblate (Branche)', speciesRef: null });
  });

  it('names a deleted background or subclass of the user the same way (labels do not depend on the tier)', () => {
    expect(keptLabel(lookup, { field: 'species', species: 'x', speciesRef: ZORBLAT, speciesOptionRef: RED }, 'fr')).toBe('Zorblate rouge');
  });
});

describe('the originals a form offers back', () => {
  const imported = () => {
    const base = emptyDraft('ft');
    return {
      ...base,
      name: 'Test',
      edition: '2024' as const,
      species: 'Zorblat (Red Zorblat)',
      originals: { species: 'Zorblat (Red Zorblat)', background: 'Wanderer of Nowhere', subclasses: {} },
      classes: [{ ...emptyClassDraft('barbarian'), subclass: 'Zorb Path', original: 'Zorb Path' }],
    };
  };

  it('are not offered again once the choice is the entry the sheet names, in either language', () => {
    const draft = setDraftSpecies(imported(), ZORBLAT, RED, 'Zorblate rouge');
    expect(offeredOriginals(draft, lookup).species).toBeNull();
    expect(offeredOriginals(setDraftSpecies(imported(), ZORBLAT, null, 'Zorblate'), lookup).species).toBe('Zorblat (Red Zorblat)');
    const key = draft.classes[0].key;
    const named = { ...draft, classes: [{ ...draft.classes[0], subclass: 'Path of Zorb', original: 'Path of Zorb' }] };
    expect(offeredOriginals(setDraftSubclass(named, key, 'srd:2024:path-of-zorb', 'Voie de Zorb'), lookup).subclasses[key]).toBeNull();
    // Another subclass: the sheet text is still offered.
    expect(offeredOriginals(setDraftSubclass(named, key, 'srd:2024:path-of-the-berserker', 'x'), lookup).subclasses[key]).toBe('Path of Zorb');
  });

  it('keep the original text of the sheet when the form saves a choice of the index', () => {
    const draft = setDraftSpecies({ ...imported(), hpMax: '10' }, ZORBLAT, RED, 'Zorblate rouge');
    const result = validateDraft(draft, 'ft');
    expect(result.ok && result.patch).toMatchObject({ species: 'Zorblate rouge', speciesRef: ZORBLAT, speciesOptionRef: RED });
    expect(result.ok && result.patch.originals?.species).toBe('Zorblat (Red Zorblat)');
  });
});

describe('importing a sheet', () => {
  it('links a text that names an entry of the index, labelled in the language of the app, and leaves the text as the original', () => {
    const draft = emptyDraft('ft');
    const sheetDraft = {
      ...draft,
      name: 'Imported',
      edition: '2024' as const,
      species: 'Red Zorblat',
      background: 'Wanderer of Nowhere',
      originals: { species: 'Red Zorblat', background: 'Wanderer of Nowhere', subclasses: {} },
      classes: [{ ...emptyClassDraft('barbarian'), subclass: 'Path of Zorb', original: 'Path of Zorb' }],
    };
    const linked = linkImportedOrigins(sheetDraft, catalog, 'fr');
    expect(linked).toMatchObject({ speciesRef: ZORBLAT, speciesOptionRef: RED, species: 'Zorblate rouge', backgroundRef: 'srd:2024:wanderer-of-nowhere', background: 'Errant de nulle part' });
    expect(linked.classes[0]).toMatchObject({ subclassRef: 'srd:2024:path-of-zorb', subclass: 'Voie de Zorb' });
    expect(linked.originals.species).toBe('Red Zorblat');
    // A text that is not a name of the index stays free.
    const free = linkImportedOrigins({ ...sheetDraft, species: 'Unknown folk' }, catalog, 'fr');
    expect(free).toMatchObject({ speciesRef: null, species: 'Unknown folk' });
  });
});

describe('backup of refs to the index', () => {
  const meta: BackupMeta = { now: '2026-01-02T03:04:05.678Z', appVersion: '9.9.9', settings: { locale: 'fr', grimoireEdition: 'both' } };
  let source: NodeSqliteDatabase;
  let target: NodeSqliteDatabase;
  beforeEach(async () => {
    source = await emptyBackupDb();
    target = await emptyBackupDb();
  });
  afterEach(() => {
    source.close();
    target.close();
  });

  async function filled() {
    const own = await createCustomOrigin(source, { kind: 'species_option', parentRef: ZORBLAT, name: { fr: 'Zorblate perso' } });
    await createCharacter(source, sheet({ name: 'Plain index' }));
    await createCharacter(source, sheet({ name: 'Own child', speciesOptionRef: own.ref }));
    return own;
  }

  it('exports and imports them, the option of the user keeping its index parent', async () => {
    await filled();
    const { text } = await createBackup(source, meta);
    const backup = parseBackup(text);
    expect(backup.data.customOrigins[0].row.parent_ref).toBe(ZORBLAT);
    await applyBackup(target, backup.data, { kind: 'add', characterIds: new Set(backup.data.characters.map((c) => c.id)) });
    const after = await readBackupData(target);
    expect(after.customOrigins[0].row.parent_ref).toBe(ZORBLAT);
    const rows = after.characters.map((c) => [c.row.species_ref, c.row.species_option_ref, c.row.background_ref]);
    expect(rows).toEqual([
      [ZORBLAT, RED, 'srd:2024:wanderer-of-nowhere'],
      [ZORBLAT, `custom:${after.customOrigins[0].id}`, 'srd:2024:wanderer-of-nowhere'],
    ]);
    expect(after.characters[0].children.character_classes[0].subclass_ref).toBe('srd:2024:path-of-zorb');
  });

  it('refuses an option that is not one of the species of the sheet, as for any SRD option', async () => {
    await filled();
    const { text } = await createBackup(source, meta);
    const tamper = (change: (b: any) => void): string => {
      const copy = JSON.parse(text);
      change(copy);
      return JSON.stringify(copy);
    };
    const code = (value: string): string | null => {
      try {
        parseBackup(value);
        return null;
      } catch (e) {
        if (e instanceof BackupError) return e.message;
        throw e;
      }
    };
    expect(code(text)).toBeNull();
    // An index option of another species than the sheet's.
    expect(code(tamper((b) => (b.data.characters[0].row.species_option_ref = 'srd:2024:dwarf/zorblat-red')))).toMatch(/option of another species/);
    // The option of the user moved under another species: the sheet that uses it no longer fits.
    expect(code(tamper((b) => (b.data.customOrigins[0].row.parent_ref = 'srd:2024:dwarf')))).toMatch(/option of another species/);
    // An option ref where a species ref goes, and a species ref where an option goes.
    expect(code(tamper((b) => (b.data.characters[0].row.species_ref = RED)))).toMatch(/not a reference/);
    expect(code(tamper((b) => (b.data.characters[0].row.species_option_ref = ZORBLAT)))).toMatch(/not a reference/);
    expect(code(tamper((b) => (b.data.characters[0].row.species_option_ref = 'index:2024:zorblat/zorblat-red')))).toMatch(/not a reference/);
    // The sheet that uses the user's option under ZORBLAT cannot move to another species.
    expect(code(tamper((b) => (b.data.characters[1].row.species_ref = 'srd:2024:dwarf')))).toMatch(/option of another species/);
  });

  it('keeps a ref whose entry is gone from the index as it is: it only falls back to the text on screen', async () => {
    await filled();
    const { text } = await createBackup(source, meta);
    const backup = parseBackup(text);
    await applyBackup(target, backup.data, { kind: 'add', characterIds: new Set([backup.data.characters[0].id]) });
    const [c] = (await readBackupData(target)).characters;
    expect(c.row.species_ref).toBe(ZORBLAT);
    const empty = makeLookup(catalog, []);
    const without = { ...empty, catalog: { ...catalog, indexSpecies: new Map(), indexOptions: new Map() } };
    expect(resolveSpecies(without, { species: String(c.row.species), speciesRef: ZORBLAT, speciesOptionRef: RED }, 'fr')).toMatchObject({
      source: 'text',
      label: 'Zorblate rouge',
      ref: null,
    });
    expect(SYNTHETIC_INDEX.entries.length).toBeGreaterThan(0);
  });
});
