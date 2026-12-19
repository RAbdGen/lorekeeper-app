import { createCharacterDraft, getCharacterDraft, listCharacterDrafts } from '../../../db/characterDrafts';
import { migrateDatabase } from '../../../db/migrate';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { chooseBackground, chooseSpecies, emptyChoices } from '../choices';
import { DRAFT_VERSION, serializeChoices } from '../draftJson';
import { listDrafts, loadDraft, saveDraft, startDraft } from '../drafts';
import { GUIDED_CREATION_ENABLED, newCharacterRoute } from '../flags';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  db.close();
  jest.restoreAllMocks();
});

const named = (name: string) => ({ ...emptyChoices(), name });

describe('drafts', () => {
  it('start, save, resume', async () => {
    const id = await startDraft(db, '2014');
    expect(await getCharacterDraft(db, id)).toMatchObject({ mode: 'guided', edition: '2014', step: 'species', draftVersion: DRAFT_VERSION });
    // The race is chosen, the class is the step reached: nothing before it is left undone.
    const choices = chooseBackground(chooseSpecies(named('Testeur'), 'srd:2014:human', 'Humain'), 'srd:2014:acolyte', 'Acolyte');
    await saveDraft(db, id, { step: 'class', choices });
    const found = await loadDraft(db, id);
    expect(found).toMatchObject({
      status: 'ready',
      draft: { id, edition: '2014', step: 'class', choices: { name: 'Testeur', background: { ref: 'srd:2014:acolyte', label: 'Acolyte' } } },
    });
    expect(await loadDraft(db, id + 1)).toBeNull();
  });

  it('do not pile up when nothing was chosen, and an empty one is not offered to resume', async () => {
    const first = await startDraft(db, '2024');
    expect(await startDraft(db, '2024')).toBe(first);
    expect(await startDraft(db, '2014')).not.toBe(first);
    expect(await listDrafts(db)).toEqual([]);
    await saveDraft(db, first, { step: 'background', choices: named('Testeur') });
    expect(await startDraft(db, '2024')).not.toBe(first);
    expect(await listDrafts(db)).toHaveLength(1);
  });

  it('that cannot be read are listed, never deleted nor used again, and the others still work', async () => {
    const content = { mode: 'guided', edition: '2024', step: 'species', draftVersion: DRAFT_VERSION, json: serializeChoices(named('Bon')) } as const;
    const good = await createCharacterDraft(db, content);
    const damaged = await createCharacterDraft(db, { ...content, json: '{"name":' });
    const newer = await createCharacterDraft(db, { ...content, draftVersion: DRAFT_VERSION + 1 });
    const free = await createCharacterDraft(db, { ...content, mode: 'free' });
    const found = await listDrafts(db);
    const byId = new Map(found.map((d) => [d.status === 'ready' ? d.draft.id : d.id, d.status === 'ready' ? 'ready' : d.reason]));
    expect(byId).toEqual(new Map([[good, 'ready'], [damaged, 'damaged'], [newer, 'version'], [free, 'version']]));
    expect(await loadDraft(db, damaged)).toMatchObject({ status: 'unreadable', id: damaged, reason: 'damaged', edition: '2024' });
    const started = await startDraft(db, '2024');
    expect([good, damaged, newer, free]).not.toContain(started);
    expect(await listCharacterDrafts(db)).toHaveLength(5);
    expect((await getCharacterDraft(db, damaged))?.json).toBe('{"name":');
  });
});

describe('the flag', () => {
  it('shows the guided creation: "New character" lets the user choose guided or free', () => {
    expect(GUIDED_CREATION_ENABLED).toBe(true);
    expect(newCharacterRoute()).toBe('/character/new');
    expect(newCharacterRoute(false)).toBe('/character/free');
  });
});
