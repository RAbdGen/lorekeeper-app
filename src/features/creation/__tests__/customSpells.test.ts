import { createCharacterDraft, createCharacterFromDraft } from '../../../db/characterDrafts';
import { listCharacterSpells } from '../../../db/characterSpells';
import { migrateDatabase } from '../../../db/migrate';
import { createCustomSpell, listSpells } from '../../../db/spells';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { getOriginCatalog, makeLookup } from '../../origins/catalog';
import { chooseClass, emptyChoices, type GuidedChoices } from '../choices';
import { deriveSpells } from '../derive';
import { parseChoices, serializeChoices, DRAFT_VERSION } from '../draftJson';
import type { CustomSpell, StepContext } from '../plan';
import { reconcileChoices } from '../reconcile';
import { stepSpells } from '../spellStep';

const lookup = makeLookup(getOriginCatalog(), []);
const own = (slug: string, level: number, over: Partial<CustomSpell> = {}): CustomSpell => ({
  slug,
  name: slug.replace('custom-', 'Test '),
  level,
  school: 'evocation',
  classes: ['wizard'],
  ...over,
});
const mine = [own('custom-spark', 0), own('custom-orb', 1), own('custom-storm', 3), own('custom-hymn', 1, { classes: ['bard'] })];

const picked: GuidedChoices = { ...chooseClass(emptyChoices(), 'wizard'), cantrips: ['custom-spark'], spells: ['custom-orb'] };
const ctx = (choices: GuidedChoices, customSpells?: readonly CustomSpell[], edition: '2024' | '2014' = '2024'): StepContext => ({
  edition,
  choices,
  lookup,
  customSpells,
});

describe('the spells step with the user’s own spells', () => {
  it.each(['2024', '2014'] as const)('lists those of the class, at a level that can be picked (%s)', (edition) => {
    const list = stepSpells(ctx(picked, mine, edition), '', 'en');
    expect(list.cantrips.filter((s) => s.custom).map((s) => s.slug)).toEqual(['custom-spark']);
    expect(list.spells.filter((s) => s.custom).map((s) => s.slug)).toEqual(['custom-orb']);
    for (const group of [list.cantrips, list.spells]) {
      expect(group.map((s) => s.label)).toEqual(group.map((s) => s.label).sort((a, b) => a.localeCompare(b, 'en')));
    }
    expect(list.elsewhere).toEqual([]);
  });

  it('finds, for a 2014 wizard, the spell that only the 2024 rules have', () => {
    // Chromatic Orb is in the SRD 5.2.1, not in the SRD 5.1.
    for (const search of ['chromatic orb', 'orbe chromatique']) {
      const list = stepSpells(ctx(picked, mine, '2014'), search, 'fr');
      expect([...list.cantrips, ...list.spells]).toEqual([]);
      expect(list.elsewhere.map((s) => s.slug)).toEqual(['chromatic-orb']);
    }
  });

  it('says nothing about the other edition when this one, or the user’s own spells, have it', () => {
    expect(stepSpells(ctx(picked, mine, '2014'), 'magic missile', 'en').elsewhere).toEqual([]);
    const copied = [...mine, own('custom-chromatic-orb', 1, { name: 'Chromatic Orb' })];
    const list = stepSpells(ctx(picked, copied, '2014'), 'chromatic orb', 'en');
    expect(list.spells.map((s) => s.slug)).toEqual(['custom-chromatic-orb']);
    expect(list.elsewhere).toEqual([]);
    expect(stepSpells(ctx(picked, mine, '2014'), 'no such spell', 'en').elsewhere).toEqual([]);
  });
});

describe('reconcile with the user’s own spells', () => {
  it('keeps them, read or not', () => {
    expect(reconcileChoices(ctx(picked, mine))).toBe(picked);
    expect(reconcileChoices(ctx(picked))).toBe(picked);
  });

  it('drops one that was deleted, or moved to another class or level', () => {
    expect(reconcileChoices(ctx(picked, []))).toMatchObject({ cantrips: [], spells: [] });
    const moved = [own('custom-spark', 1), own('custom-orb', 1, { classes: ['bard'] })];
    expect(reconcileChoices(ctx(picked, moved))).toMatchObject({ cantrips: [], spells: [] });
  });

  it('needs no new draft version: a custom slug is a spell like any other', () => {
    expect(parseChoices(DRAFT_VERSION, serializeChoices(picked)).spells).toEqual(['custom-orb']);
    expect(DRAFT_VERSION).toBe(1);
  });
});

describe('the character of a draft with a spell of the user', () => {
  it('has it attached', async () => {
    const db = new NodeSqliteDatabase();
    try {
      await migrateDatabase(db);
      await createCustomSpell(db, {
        level: 1,
        school: 'evocation',
        ritual: false,
        concentration: false,
        components: { verbal: true, somatic: false, material: false },
        classes: ['wizard'],
        translations: { fr: { name: 'Orb', castingTime: 'Action', range: '9 m', material: null, duration: 'Instantanée', description: 'x', higherLevels: null } },
      });
      const customSpells = await listSpells(db, { locale: 'fr', source: 'custom' });
      const choices = reconcileChoices(ctx({ ...picked, cantrips: [] }, customSpells));
      expect(choices.spells).toEqual(['custom-orb']);
      const draftId = await createCharacterDraft(db, { mode: 'guided', edition: '2024', step: 'recap', draftVersion: DRAFT_VERSION, json: '{}' });
      const { id } = await createCharacterFromDraft(db, draftId, { name: 'Testeuse' }, deriveSpells(ctx(choices, customSpells)));
      const attached = await listCharacterSpells(db, id, 'fr');
      expect(attached.map((s) => [s.spell.slug, s.status, s.sourceClass])).toEqual([['custom-orb', 'prepared', 'wizard']]);
    } finally {
      db.close();
    }
  });
});
