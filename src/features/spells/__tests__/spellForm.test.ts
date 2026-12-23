import { migrateDatabase } from '../../../db/migrate';
import { createCustomSpell, getSpellBySlug, upsertSrdSpells } from '../../../db/spells';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { emptySpellDraft, saveSpellDraft, spellDraftErrors, spellToDraft, type SpellDraft } from '../spellForm';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});

afterEach(() => db.close());

const filled: SpellDraft = {
  ...emptySpellDraft('wizard'),
  name: '  Test Orb ',
  level: 1,
  school: 'evocation',
  verbal: true,
  material: true,
  materialText: 'a test pearl',
  castingTime: 'Action',
  range: '30 feet',
  duration: 'Instantaneous',
  description: 'Test text.',
};

const text = (name: string) => ({
  name,
  castingTime: 'Action',
  range: '30 feet',
  material: null,
  duration: 'Instantaneous',
  description: 'x',
  higherLevels: null,
});

const read = async (slug: string, locale: 'fr' | 'en') => (await getSpellBySlug(db, slug, locale))!;

describe('spellDraftErrors', () => {
  it('asks every required field of an empty form, and nothing of a filled one', () => {
    expect(spellDraftErrors(emptySpellDraft())).toEqual(['name', 'level', 'school', 'castingTime', 'range', 'duration', 'description']);
    expect(spellDraftErrors(filled)).toEqual([]);
  });

  it('takes a cantrip as a level, and blanks as nothing', () => {
    expect(spellDraftErrors({ ...filled, level: 0, name: '   ' })).toEqual(['name']);
  });

  it('writes nothing while the form is incomplete', async () => {
    await expect(saveSpellDraft(db, { ...filled, school: null }, { kind: 'new', locale: 'fr' })).rejects.toThrow('Incomplete');
    expect(await db.getAllAsync('SELECT id FROM spells', [])).toEqual([]);
  });
});

describe('saveSpellDraft', () => {
  it('creates a spell in the language of the interface only', async () => {
    const slug = await saveSpellDraft(db, filled, { kind: 'new', locale: 'fr' });
    expect(slug).toBe('custom-test-orb');
    expect(await read(slug, 'en')).toMatchObject({
      name: 'Test Orb',
      locale: 'fr',
      availableLocales: ['fr'],
      source: 'custom',
      classes: ['wizard'],
      material: 'a test pearl',
      higherLevels: null,
    });
  });

  it('keeps the other translation on an edit', async () => {
    await createCustomSpell(db, { ...base, translations: { fr: text('Orbe'), en: text('Orb') } });
    const spell = await read('custom-orb', 'fr');
    await saveSpellDraft(db, { ...spellToDraft(spell), name: 'Orbe neuve', level: 2, material: false }, { kind: 'edit', spell });
    expect(await read('custom-orb', 'fr')).toMatchObject({ name: 'Orbe neuve', level: 2, material: null });
    expect(await read('custom-orb', 'en')).toMatchObject({ name: 'Orb', level: 2 });
  });

  it('rewrites the language on screen when there is no translation in the one of the interface', async () => {
    await createCustomSpell(db, { ...base, translations: { en: text('Orb') } });
    const spell = await read('custom-orb', 'fr');
    await saveSpellDraft(db, { ...spellToDraft(spell), name: 'Orb two' }, { kind: 'edit', spell });
    expect(await read('custom-orb', 'fr')).toMatchObject({ name: 'Orb two', locale: 'en', availableLocales: ['en'] });
  });

  it('copies an SRD spell with both languages and a link to it, leaving it as it is', async () => {
    await upsertSrdSpells(db, [{ ...base, slug: 'test-orb', translations: { fr: text('Orbe'), en: text('Orb') } }]);
    const [spell, other] = [await read('test-orb', 'fr'), await read('test-orb', 'en')];
    const slug = await saveSpellDraft(db, { ...spellToDraft(spell), name: 'Orbe à moi' }, { kind: 'copy', spell, other });
    expect(await read(slug, 'fr')).toMatchObject({ name: 'Orbe à moi', source: 'custom', baseSpellId: spell.id });
    expect(await read(slug, 'en')).toMatchObject({ name: 'Orb' });
    expect(await read('test-orb', 'fr')).toEqual(spell);
  });
});

const base = {
  level: 1,
  school: 'evocation' as const,
  ritual: false,
  concentration: false,
  components: { verbal: true, somatic: false, material: false },
  classes: ['wizard' as const],
};
