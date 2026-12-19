import { NodeSqliteDatabase } from '../../test-utils/nodeSqlite';
import {
  createCharacterDraft,
  createCharacterFromDraft,
  deleteCharacterDraft,
  getCharacterDraft,
  listCharacterDrafts,
  saveCharacterDraft,
  type NewCharacterDraft,
} from '../characterDrafts';
import { listCharacterSpells } from '../characterSpells';
import { createCharacter, listCharacters } from '../characters';
import { migrateDatabase } from '../migrate';
import { upsertSrdSpells, type SrdSpellInput } from '../spells';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});

afterEach(() => db.close());

const draft = (over: Partial<NewCharacterDraft> = {}): NewCharacterDraft => ({
  mode: 'guided',
  edition: '2024',
  step: 'species',
  draftVersion: 1,
  json: '{}',
  ...over,
});

describe('character drafts', () => {
  it('stores, replaces, lists and deletes', async () => {
    const a = await createCharacterDraft(db, draft());
    const b = await createCharacterDraft(db, draft({ edition: '2014', json: 'not json' }));
    expect(await getCharacterDraft(db, b)).toMatchObject({ id: b, mode: 'guided', edition: '2014', step: 'species', draftVersion: 1, json: 'not json' });
    await db.runAsync("UPDATE character_drafts SET updated_at = '2020-01-01T00:00:00.000Z'", []);
    await saveCharacterDraft(db, a, { step: 'recap', draftVersion: 2, json: '{"a":1}' });
    const list = await listCharacterDrafts(db);
    expect(list.map((d) => [d.id, d.step, d.draftVersion, d.json])).toEqual([
      [a, 'recap', 2, '{"a":1}'],
      [b, 'species', 1, 'not json'],
    ]);
    expect(list[0].updatedAt > list[1].updatedAt).toBe(true);
    expect(await deleteCharacterDraft(db, a)).toBe(true);
    expect(await deleteCharacterDraft(db, a)).toBe(false);
    expect(await getCharacterDraft(db, a)).toBeNull();
  });

  it('refuses a bad shape, and a write on a deleted draft does not bring it back', async () => {
    await expect(createCharacterDraft(db, draft({ mode: 'x' as 'guided' }))).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(createCharacterDraft(db, draft({ edition: '2020' as '2024' }))).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(createCharacterDraft(db, draft({ step: '' }))).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(createCharacterDraft(db, draft({ draftVersion: 0 }))).rejects.toMatchObject({ code: 'invalid_input' });
    const id = await createCharacterDraft(db, draft());
    await deleteCharacterDraft(db, id);
    await expect(saveCharacterDraft(db, id, { step: 'recap', draftVersion: 1, json: '{}' })).rejects.toMatchObject({ code: 'not_found' });
    expect(await listCharacterDrafts(db)).toEqual([]);
  });
});

describe('createCharacterFromDraft', () => {
  it('creates the character and deletes that draft only', async () => {
    const id = await createCharacterDraft(db, draft());
    const other = await createCharacterDraft(db, draft());
    const created = await createCharacterFromDraft(db, id, { name: 'Testeur' });
    expect(created.name).toBe('Testeur');
    expect((await listCharacterDrafts(db)).map((d) => d.id)).toEqual([other]);
  });

  it('makes one character for a double tap, and none for a call that comes after', async () => {
    const id = await createCharacterDraft(db, draft());
    const [a, b] = await Promise.all([
      createCharacterFromDraft(db, id, { name: 'Testeur' }),
      createCharacterFromDraft(db, id, { name: 'Testeur' }),
    ]);
    expect(a.id).toBe(b.id);
    await expect(createCharacterFromDraft(db, id, { name: 'Testeur' })).rejects.toMatchObject({ code: 'not_found' });
    expect(await listCharacters(db)).toHaveLength(1);
  });

  it('keeps the draft when the character is refused, and the next try works', async () => {
    const id = await createCharacterDraft(db, draft());
    await expect(createCharacterFromDraft(db, id, { name: ' ' })).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(createCharacterFromDraft(db, id, { name: 'Testeur', speciesRef: 'custom:99' })).rejects.toThrow('No custom species');
    expect(await listCharacterDrafts(db)).toHaveLength(1);
    expect(await listCharacters(db)).toEqual([]);
    await createCharacterFromDraft(db, id, { name: 'Testeur' });
    expect(await listCharacterDrafts(db)).toEqual([]);
  });

  it('creates nothing when the draft cannot be deleted', async () => {
    const id = await createCharacterDraft(db, draft());
    const run = db.runAsync.bind(db);
    const spy = jest.spyOn(db, 'runAsync').mockImplementation(async (sql, params) => {
      if (sql.startsWith('DELETE FROM character_drafts')) throw new Error('disk I/O error');
      return run(sql, params);
    });
    await expect(createCharacterFromDraft(db, id, { name: 'Testeur' })).rejects.toThrow('disk I/O error');
    spy.mockRestore();
    expect(await listCharacters(db)).toEqual([]);
    expect(await listCharacterDrafts(db)).toHaveLength(1);
  });
});

describe('createCharacterFromDraft, with spells', () => {
  const spell = (slug: string, level: number): SrdSpellInput => ({
    slug,
    level,
    school: 'evocation',
    ritual: false,
    concentration: false,
    components: { verbal: true, somatic: true, material: false },
    classes: ['wizard'],
    translations: { en: { name: slug, castingTime: 'Action', range: '30 feet', material: null, duration: 'Instantaneous', description: 'x', higherLevels: null } },
  });
  const input = { name: 'Testeuse', classes: [{ classId: 'wizard' as const, level: 1, subclass: null, subclassRef: null }] };

  it('attaches the spells by slug to the new character, in the same transaction', async () => {
    await upsertSrdSpells(db, [spell('fire-bolt', 0), spell('shield', 1)]);
    const id = await createCharacterDraft(db, draft());
    const created = await createCharacterFromDraft(db, id, input, [
      { slug: 'fire-bolt', status: 'known', sourceClass: 'wizard' },
      { slug: 'shield', status: 'prepared', sourceClass: 'wizard' },
    ]);
    const spells = await listCharacterSpells(db, created.id, 'en');
    expect(spells.map((s) => [s.spell.slug, s.status, s.sourceClass])).toEqual([
      ['fire-bolt', 'known', 'wizard'],
      ['shield', 'prepared', 'wizard'],
    ]);
    expect(await listCharacterDrafts(db)).toEqual([]);
  });

  it('creates nothing, and keeps the draft, when a spell is not in the database', async () => {
    await upsertSrdSpells(db, [spell('fire-bolt', 0)]);
    const id = await createCharacterDraft(db, draft());
    await expect(
      createCharacterFromDraft(db, id, input, [
        { slug: 'fire-bolt', status: 'known', sourceClass: 'wizard' },
        { slug: 'nope', status: 'prepared', sourceClass: 'wizard' },
      ]),
    ).rejects.toMatchObject({ code: 'not_found' });
    expect(await listCharacters(db)).toEqual([]);
    expect(await listCharacterDrafts(db)).toHaveLength(1);
    expect(await db.getAllAsync('SELECT * FROM character_spells', [])).toEqual([]);
  });

  it('refuses a status or a class it does not know', async () => {
    await upsertSrdSpells(db, [spell('fire-bolt', 0)]);
    const id = await createCharacterDraft(db, draft());
    await expect(createCharacterFromDraft(db, id, input, [{ slug: 'fire-bolt', status: 'x' as 'known', sourceClass: 'wizard' }])).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(createCharacterFromDraft(db, id, input, [{ slug: 'fire-bolt', status: 'known', sourceClass: 'x' as 'wizard' }])).rejects.toMatchObject({ code: 'invalid_input' });
    expect(await listCharacters(db)).toEqual([]);
  });
});

describe('createCharacter, alongside', () => {
  it('runs with the new character in the same transaction, and undoes it when it fails', async () => {
    let seen = 0;
    const created = await createCharacter(db, { name: 'Testeur' }, {
      alongside: async (id) => {
        seen = id;
        expect(await db.getFirstAsync('SELECT name FROM characters WHERE id = ?', [id])).toMatchObject({ name: 'Testeur' });
      },
    });
    expect(seen).toBe(created.id);
    await expect(
      createCharacter(db, { name: 'Autre' }, { alongside: () => Promise.reject(new Error('no')) }),
    ).rejects.toThrow('no');
    expect((await listCharacters(db)).map((c) => c.name)).toEqual(['Testeur']);
  });
});
