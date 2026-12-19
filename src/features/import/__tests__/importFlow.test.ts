import { listCharacterSpells } from '../../../db/characterSpells';
import * as characters from '../../../db/characters';
import { createCharacter, getCharacter, listCharacters } from '../../../db/characters';
import { migrateDatabase } from '../../../db/migrate';
import { seedSrdSpells } from '../../../db/seedSrdSpells';
import { buildSheetPages, sheetAsSyntheticPages } from '../../../test-utils/aideddSheetFixture';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { srdEntries } from '../../../test-utils/srd';
import { buildSyntheticPdf } from '../../../test-utils/syntheticPdf';
import { draftFromCharacter, emptyDraft, setDraftSpecies, removeDraftClass, restoreDraftSubclass, setDraftClass, setDraftSubclass, validateDraft } from '../../characters/form';
import { aideddSheet2014PdfSource } from '../sources';
import { matchSpells } from '../matchSpells';
import { saveImportedCharacter } from '../save';
import { appendSpellNote, groupPlan, keptNames, planSpells, spellsToAdd, withResolution } from '../spellPlan';
import { draftFromImport } from '../toDraft';
import { ImportError } from '../types';

const sheetPdf = () => buildSyntheticPdf(sheetAsSyntheticPages(buildSheetPages()));

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
  await seedSrdSpells(db);
});

afterEach(() => db.close());

describe('import flow (synthetic sheet, in-memory SQLite with the SRD)', () => {
  it('turns the PDF into a form draft that validates, with the 2014 edition and the manual totals', async () => {
    const imported = await aideddSheet2014PdfSource.parse(sheetPdf());
    const draft = draftFromImport(imported.character, 'ft');
    expect(draft.edition).toBe('2014');
    expect(draft.name).toBe('Aldric Voss');
    expect(draft.speed).toBe('30');
    expect(draft.armorClassOverride).toBe('12');
    expect(draft.skills.nature).toEqual({ rank: 0, override: '6' });
    expect(draft.skills.investigation).toEqual({ rank: 2, override: '' });
    expect(draft.slotOverrides[2]).toBe('3');
    expect(draft.classes[0]).toMatchObject({ classId: 'wizard', level: '5', spellSaveDcOverride: '16' });
    const result = validateDraft(draft, 'ft');
    expect(result.ok).toBe(true);
    // The form's own defaults stay for what the sheet does not carry.
    expect({ ...emptyDraft('ft'), ...draft }.inspiration).toBe(false);
  });

  describe('original texts of the sheet', () => {
    const character: characters.NewCharacterInput = {
      name: 'Import',
      edition: '2014',
      hpMax: 10,
      species: 'Texte espèce',
      background: 'Texte historique',
      classes: [{ classId: 'wizard', level: 5, subclass: 'Texte école' }],
    };
    const originals = { species: 'Texte espèce', background: 'Texte historique', subclasses: { wizard: 'Texte école' } };
    const patchOf = (draft: ReturnType<typeof draftFromImport>) => {
      const result = validateDraft(draft, 'ft');
      if (!result.ok) throw new Error('draft should validate');
      return result.patch;
    };

    it('are stored by an import saved as is, then survive a choice', async () => {
      const id = await saveImportedCharacter(db, patchOf(draftFromImport(character, 'ft')), [], '');
      const saved = await getCharacter(db, id);
      expect(saved).toMatchObject({ species: 'Texte espèce', speciesRef: null, originals });
      const chosen = setDraftSpecies(draftFromCharacter(saved!, 'ft'), 'srd:2014:elf', null, 'Elfe');
      expect(await characters.updateCharacter(db, id, patchOf(chosen))).toMatchObject({ species: 'Elfe', originals });
    });

    it('are stored even when a choice replaces them before the first save', async () => {
      let draft = setDraftSpecies(draftFromImport(character, 'ft'), 'srd:2014:elf', null, 'Elfe');
      draft = setDraftSubclass(draft, draft.classes[0].key, 'srd:2014:school-of-evocation', 'École d’évocation');
      const id = await saveImportedCharacter(db, patchOf(draft), [], '');
      expect(await getCharacter(db, id)).toMatchObject({
        species: 'Elfe',
        speciesRef: 'srd:2014:elf',
        background: 'Texte historique',
        classes: [{ subclass: 'École d’évocation', subclassRef: 'srd:2014:school-of-evocation' }],
        originals,
      });
    });

    it('come from the synthetic PDF itself', async () => {
      const imported = await aideddSheet2014PdfSource.parse(sheetPdf());
      const draft = draftFromImport(imported.character, 'ft');
      expect(draft.species).not.toBe('');
      expect([draft.originals.species, draft.originals.background]).toEqual([draft.species, draft.background]);
      const subclasses = Object.fromEntries(draft.classes.flatMap((c) => (c.original ? [[c.classId, c.original]] : [])));
      expect((await characters.createCharacter(db, patchOf(draft))).originals).toEqual({ ...draft.originals, subclasses });
    });

    it('follow the class the user corrects before the first save, with or without a choice in between', async () => {
      const draft = draftFromImport(character, 'ft');
      const key = draft.classes[0].key;
      const corrected = setDraftClass(draft, key, 'sorcerer');
      expect(corrected.classes[0]).toMatchObject({ classId: 'sorcerer', subclass: 'Texte école' });
      const expected = { ...originals, subclasses: { sorcerer: 'Texte école' } };
      expect(await characters.createCharacter(db, patchOf(corrected))).toMatchObject({
        classes: [{ classId: 'sorcerer', subclass: 'Texte école' }],
        originals: expected,
      });
      const picked = setDraftSubclass(corrected, key, 'srd:2014:draconic-bloodline', 'Lignée draconique');
      expect((await characters.createCharacter(db, patchOf(picked))).originals).toEqual(expected);
      const pickedFirst = setDraftClass(setDraftSubclass(draft, key, 'srd:2014:school-of-evocation', 'École d’évocation'), key, 'sorcerer');
      expect(pickedFirst.classes[0].subclass).toBe('');
      expect(restoreDraftSubclass(pickedFirst, key).classes[0].subclass).toBe('Texte école');
      const after = await characters.createCharacter(db, patchOf(pickedFirst));
      expect(after.originals).toEqual(expected);
      // Saved: from now on the original belongs to its class.
      const later = setDraftClass(draftFromCharacter(after, 'ft'), draftFromCharacter(after, 'ft').classes[0].key, 'bard');
      expect((await characters.updateCharacter(db, after.id, patchOf(later))).originals).toEqual(expected);
    });

    it('are all kept when two rows swap their classes, share one, or when a row is removed', async () => {
      const two = { ...character, classes: [{ classId: 'wizard' as const, level: 2, subclass: 'Texte A' }, { classId: 'wizard' as const, level: 1, subclass: 'Texte B' }] };
      const draft = draftFromImport(two, 'ft');
      const [a, b] = draft.classes.map((c) => c.key);
      const fixed = setDraftClass(draft, b, 'cleric');
      expect(patchOf(fixed).originals.subclasses).toEqual({ wizard: 'Texte A', cleric: 'Texte B' });
      const swapped = setDraftClass(setDraftClass(fixed, a, 'cleric'), b, 'wizard');
      expect(patchOf(swapped).originals.subclasses).toEqual({ cleric: 'Texte A', wizard: 'Texte B' });
      expect(patchOf(removeDraftClass(fixed, b)).originals.subclasses).toEqual({ wizard: 'Texte A', cleric: 'Texte B' });
    });
  });

  it('matches the spells, saves the character with them and keeps unknown names as a note', async () => {
    const imported = await aideddSheet2014PdfSource.parse(sheetPdf());
    const matched = matchSpells(imported.spells, await srdEntries(), '2014');
    const plan = planSpells(matched);
    const groups = groupPlan(plan);
    expect(groups.found).toHaveLength(5); // boule de feu counted once
    // "pas brumeux" is the 2014 French name; the SRD 5.2.1 calls it "Foulée brumeuse".
    expect(groups.notFound.map((p) => p.imported.name)).toEqual(['pas brumeux', 'sort inconnu du srd']);
    expect(keptNames(plan).map((s) => s.name)).toEqual(['pas brumeux', 'sort inconnu du srd']);

    const result = validateDraft(draftFromImport(imported.character, 'ft'), 'ft');
    if (!result.ok) throw new Error('draft should validate');
    const id = await saveImportedCharacter(db, result.patch, plan, 'Sorts non reconnus :');

    const character = await getCharacter(db, id);
    expect(character).toMatchObject({
      name: 'Aldric Voss',
      edition: '2014',
      hpMax: 28,
      hpCurrent: 28,
      armorClassOverride: 12,
      speedFt: 30,
      passivePerceptionOverride: 13,
      xp: 250,
    });
    expect(character?.classes[0]).toMatchObject({ classId: 'wizard', level: 5, spellSaveDcOverride: 16 });
    expect(character?.skills.investigation.rank).toBe(2);
    expect(character?.skills.nature.override).toBe(6);
    expect(character?.slotOverrides.slots[2]).toBe(3);
    expect(character?.notes).toContain('Sorts non reconnus : pas brumeux (2), sort inconnu du srd (3)');

    const spells = await listCharacterSpells(db, id, 'fr');
    expect(spells.map((s) => s.spell.name)).toEqual(
      expect.arrayContaining(['Prestidigitation', 'Rayon de givre', 'Projectile magique', 'Bouclier', 'Boule de feu']),
    );
    expect(spells).toHaveLength(5);
    expect(spells.find((s) => s.spell.name === 'Boule de feu')?.status).toBe('always_prepared');
    expect(spells.every((s) => s.sourceClass === 'wizard')).toBe(true);
  });

  it('skips a spell the user chose to ignore and a spell whose class is no longer on the character', async () => {
    const imported = await aideddSheet2014PdfSource.parse(sheetPdf());
    let plan = planSpells(matchSpells(imported.spells, await srdEntries(), '2014'));
    for (const name of ['pas brumeux', 'sort inconnu du srd']) {
      plan = withResolution(plan, plan.findIndex((p) => p.imported.name === name), { kind: 'skip' });
    }
    expect(keptNames(plan)).toEqual([]);
    expect(appendSpellNote('existing', [], 'x')).toBe('existing');
    expect(spellsToAdd(plan, ['fighter']).every((s) => s.sourceClass === null)).toBe(true);
  });

  it('saves nothing when adding a spell fails (no half-imported character)', async () => {
    const imported = await aideddSheet2014PdfSource.parse(sheetPdf());
    const plan = planSpells(matchSpells(imported.spells, await srdEntries(), '2014'));
    const broken = withResolution(plan, 0, { kind: 'spell', spellId: 999_999 });
    const result = validateDraft(draftFromImport(imported.character, 'ft'), 'ft');
    if (!result.ok) throw new Error('draft should validate');
    await expect(saveImportedCharacter(db, result.patch, broken, 'x')).rejects.toBeDefined();
    expect(await listCharacters(db)).toHaveLength(0);
  });

  it('reports the original error when the rollback itself fails', async () => {
    const imported = await aideddSheet2014PdfSource.parse(sheetPdf());
    const plan = withResolution(planSpells(matchSpells(imported.spells, await srdEntries(), '2014')), 0, { kind: 'spell', spellId: 999_999 });
    const result = validateDraft(draftFromImport(imported.character, 'ft'), 'ft');
    if (!result.ok) throw new Error('draft should validate');
    const rollback = jest.spyOn(characters, 'deleteCharacter').mockRejectedValue(new Error('rollback failed'));
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const error = await saveImportedCharacter(db, result.patch, plan, 'x').catch((e: unknown) => e);
      expect(rollback).toHaveBeenCalled();
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toBe('rollback failed');
      expect(log).toHaveBeenCalledWith(expect.stringContaining('rollback failed'), expect.any(Error));
    } finally {
      rollback.mockRestore();
      log.mockRestore();
    }
  });

  it('keeps existing characters untouched', async () => {
    await createCharacter(db, { name: 'Already here' });
    const imported = await aideddSheet2014PdfSource.parse(sheetPdf());
    const result = validateDraft(draftFromImport(imported.character, 'ft'), 'ft');
    if (!result.ok) throw new Error('draft should validate');
    await saveImportedCharacter(db, result.patch, [], 'x');
    expect((await listCharacters(db)).map((c) => c.name).sort()).toEqual(['Aldric Voss', 'Already here']);
  });
});

describe('import errors', () => {
  const code = async (bytes: Uint8Array): Promise<string | undefined> => {
    try {
      await aideddSheet2014PdfSource.parse(bytes);
    } catch (e) {
      return e instanceof ImportError ? e.code : 'other';
    }
    return undefined;
  };

  it('tells apart a non-PDF, a PDF without sheet and a PDF with no text', async () => {
    expect(await code(Uint8Array.from('not a pdf', (c) => c.charCodeAt(0)))).toBe('unreadable');
    expect(await code(buildSyntheticPdf([{ texts: [{ str: 'Facture', x: 50, y: 50, size: 12 }] }]))).toBe('notASheet');
    expect(await code(buildSyntheticPdf([{ texts: [] }]))).toBe('unsupported');
  });
});

describe('imported 2014 sheet and spell ruleset', () => {
  it('starts in the 2014 spell mode, still adjustable by the user', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { draftFromImport } = require('../toDraft') as typeof import('../toDraft');
    const draft = draftFromImport({ name: 'Test', edition: '2014' } as never, 'm');
    expect(draft.edition).toBe('2014');
    expect(draft.spellRuleset).toBe('2014');
    expect(draft.spellRulesetChosen).toBe(false);
  });
});
