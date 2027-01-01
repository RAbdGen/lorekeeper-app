import { getCharacter } from '../../../db/characters';
import { createCharacterDraft, createCharacterFromDraft } from '../../../db/characterDrafts';
import { listCharacterSpells } from '../../../db/characterSpells';
import { createCustomClass, type CustomClassInput } from '../../../db/customClasses';
import { createCustomOrigin, listCustomOrigins } from '../../../db/customOrigins';
import { migrateDatabase } from '../../../db/migrate';
import { createCustomSpell, listSpells } from '../../../db/spells';
import { setCustomClasses } from '../../../rules/customClasses';
import { SKILL_IDS } from '../../../rules/skills';
import { defaultSlotTable } from '../../../rules/spellcasting';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { validateDraft } from '../../characters/form';
import { getOriginCatalog, makeLookup } from '../../origins/catalog';
import { chooseBackground, chooseClass, emptyChoices, setClassLevel, type GuidedChoices } from '../choices';
import { classSkillChoice, requiredClassSkills, spellCountsFor } from '../classData';
import { deriveCharacter, deriveSpells } from '../derive';
import { DRAFT_VERSION, parseChoices, serializeChoices } from '../draftJson';
import { visibleSteps, type CustomSpell, type StepContext } from '../plan';
import { reconcileChoices } from '../reconcile';
import { classPackages } from '../startingEquipment';
import { stepLogic, stepsWritten } from '../steps';
import { stepSpells } from '../spellStep';

const input: CustomClassInput = {
  name: { fr: 'Testeur', en: 'Tester' },
  description: { fr: 'x', en: 'x' },
  hitDie: 12,
  primaryAbilities: [],
  savingThrows: ['constitution', 'charisma'],
  skills: { count: 2, from: ['athletics', 'arcana', 'stealth'] },
  weapons: 'Testing blades',
  armor: 'Testing plates',
  tools: 'Testing kit',
  spellcasting: { progression: 'none', ability: null },
  subclassLevel: 3,
  features: [],
};
const caster: CustomClassInput = { ...input, spellcasting: { progression: 'full', ability: 'charisma' }, skills: { count: 0, from: [] } };

let db: NodeSqliteDatabase;
beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});
afterEach(() => {
  db.close();
  setCustomClasses([]);
});

const lookup = makeLookup(getOriginCatalog(), []);
const ctx = (choices: GuidedChoices, edition: '2024' | '2014' = '2024', customSpells?: readonly CustomSpell[]): StepContext => ({
  edition,
  choices,
  lookup,
  customSpells,
});

const make = async (over: CustomClassInput = input, level = 1) => {
  const { classId } = await createCustomClass(db, over);
  const choices: GuidedChoices = {
    ...setClassLevel(chooseClass(emptyChoices(), classId), level),
    abilityMethod: 'standard',
    abilityScores: { strength: 15, dexterity: 13, constitution: 14, intelligence: 8, wisdom: 12, charisma: 10 },
    name: 'Testeur',
  };
  return { classId, choices };
};

describe('one of the user’s own classes', () => {
  it('offers cantrips and spells from level 1 in 2014 when its own slots start there', async () => {
    const half = { progression: 'half', ability: 'intelligence' } as const;
    const at1 = async (spellcasting: CustomClassInput['spellcasting']) => spellCountsFor(ctx((await make({ ...caster, spellcasting })).choices, '2014'));
    expect(await at1(half)).toMatchObject({ cantrips: 0, maxLevel: 0 });
    const own = await at1({ ...half, slots: defaultSlotTable('half') });
    expect(own).toMatchObject({ maxLevel: 1, open: true });
    expect(own.cantrips).toBeGreaterThan(0);
  });

  it.each(['2024', '2014'] as const)('gives the character its hit die, saves, skills and proficiencies (%s)', async (edition) => {
    const { classId, choices } = await make();
    const picked = reconcileChoices(ctx({ ...choices, classSkills: ['arcana', 'stealth'] }, edition));
    expect(stepLogic('classChoices').errors(ctx(picked, edition))).toEqual([]);
    const draft = deriveCharacter(ctx(picked, edition), 'ft', 'en');
    expect(draft.classes[0].classId).toBe(classId);
    expect(draft.hpMax).toBe('14'); // d12 + Constitution 2
    expect(Object.entries(draft.savingThrows).filter(([, s]) => s.proficient).map(([a]) => a)).toEqual(['constitution', 'charisma']);
    expect([draft.skills.arcana.rank, draft.skills.stealth.rank, draft.skills.athletics.rank]).toEqual([1, 1, 0]);
    expect(draft.proficiencies).toMatchObject({ weapon: 'Testing blades', armor: 'Testing plates', tool: 'Testing kit' });
    expect(draft.features).toEqual([]);
    expect(validateDraft(draft, 'ft').ok).toBe(true);
    expect(classPackages(ctx(picked, edition))).toEqual([]);
    expect(stepLogic('equipment').errors(ctx(picked, edition))).toEqual([]);
  });

  it('offers any skill without a list, and asks no more than the list still has', async () => {
    const any = await make({ ...input, skills: { count: 2, from: [] } });
    expect(classSkillChoice('2024', any.classId).from).toEqual(SKILL_IDS);
    // The Soldier gives Athletics: only one of the two skills of this list is left.
    const short = await make({ ...input, name: { fr: 'Testeur 2', en: 'Tester 2' }, skills: { count: 2, from: ['athletics', 'arcana'] } });
    const soldier = chooseBackground(short.choices, 'srd:2024:soldier', 'Soldat');
    expect(requiredClassSkills(ctx(soldier))).toBe(1);
    expect(stepLogic('classChoices').errors(ctx({ ...soldier, classSkills: ['arcana'] }))).toEqual([]);
  });

  it('has a spells step only when its progression gives slots, with no number asked', async () => {
    const plain = await make();
    expect(visibleSteps(ctx(plain.choices), stepsWritten('2024'))).not.toContain('spells');

    const { classId, choices } = await make({ ...caster, name: { fr: 'Mage test', en: 'Test mage' } });
    expect(visibleSteps(ctx(choices), stepsWritten('2024'))).toContain('spells');
    expect(spellCountsFor(ctx(choices))).toMatchObject({ open: true, maxLevel: 1 });
    expect(stepLogic('spells').errors(ctx(choices))).toEqual([]);
    const own: CustomSpell[] = [{ slug: 'custom-orb', name: 'Orb', level: 1, school: 'evocation', classes: [classId] }];
    expect(stepSpells(ctx(choices, '2024', own), '', 'en').spells.map((s) => s.slug)).toEqual(['custom-orb']);
    expect(reconcileChoices(ctx({ ...choices, spells: ['custom-orb'] }, '2024', own)).spells).toEqual(['custom-orb']);
    // Nothing to choose: still passable.
    expect(stepSpells(ctx(choices, '2024', []), '', 'en').spells).toEqual([]);
    // A half caster has no slots at level 1 in 2014.
    const half = await make({ ...input, name: { fr: 'Demi', en: 'Half' }, spellcasting: { progression: 'half', ability: 'wisdom' } });
    expect(visibleSteps(ctx(half.choices, '2014'), stepsWritten('2014'))).not.toContain('spells');
  });

  it('asks for a subclass from its own level, only when there is one', async () => {
    const low = await make(input, 2);
    expect(visibleSteps(ctx(low.choices), stepsWritten('2024'))).not.toContain('subclass');
    const { classId, choices } = await make({ ...input, name: { fr: 'Autre', en: 'Other' } }, 3);
    expect(visibleSteps(ctx(choices), stepsWritten('2024'))).toContain('subclass');
    expect(stepLogic('subclass').errors(ctx(choices))).toEqual([]);

    const sub = await createCustomOrigin(db, { kind: 'subclass', name: { fr: 'Voie test', en: 'Test path' }, description: { fr: 'x', en: 'x' }, edition: '2024', classId });
    const known = { ...ctx(choices), lookup: makeLookup(getOriginCatalog(), await listCustomOrigins(db)) };
    expect(stepLogic('subclass').errors(known)).toEqual(['subclassRequired']);
    const chosen = { ...choices, classes: [{ ...choices.classes[0], subclass: { ref: `custom:${sub.id}`, label: 'Test path' } }] };
    expect(reconcileChoices({ ...known, choices: chosen }).classes[0].subclass).not.toBeNull();
    expect(reconcileChoices({ ...known, choices: setClassLevel(chosen, 2) }).classes[0].subclass).toBeNull();
  });

  it('is cleared from a draft once deleted, and the draft stays readable', async () => {
    const { classId, choices } = await make();
    const stored = parseChoices(DRAFT_VERSION, serializeChoices({ ...choices, classSkills: ['arcana'] }));
    expect(stored.classes[0].classId).toBe(classId);
    expect(DRAFT_VERSION).toBe(1);

    setCustomClasses([]);
    expect(stepLogic('class').errors(ctx(stored))).toEqual(['classRequired']);
    expect(() => deriveCharacter(ctx(stored), 'ft')).not.toThrow();
    const next = reconcileChoices(ctx(stored));
    expect(next.classes[0]).toMatchObject({ classId: null, subclass: null });
    expect(next.classSkills).toEqual([]);
  });

  it('is saved on the character, with its spells', async () => {
    const { classId, choices } = await make(caster);
    await createCustomSpell(db, {
      level: 1,
      school: 'evocation',
      ritual: false,
      concentration: false,
      components: { verbal: true, somatic: false, material: false },
      classes: [classId],
      translations: { fr: { name: 'Orb', castingTime: 'Action', range: '9 m', material: null, duration: 'Instantanée', description: 'x', higherLevels: null } },
    });
    const customSpells = await listSpells(db, { locale: 'fr', source: 'custom' });
    const context = ctx(reconcileChoices(ctx({ ...choices, spells: ['custom-orb'] }, '2024', customSpells)), '2024', customSpells);
    const result = validateDraft(deriveCharacter(context, 'ft', 'fr'), 'ft');
    if (!result.ok) throw new Error('invalid character');
    const draftId = await createCharacterDraft(db, { mode: 'guided', edition: '2024', step: 'recap', draftVersion: DRAFT_VERSION, json: '{}' });
    const { id } = await createCharacterFromDraft(db, draftId, result.patch, deriveSpells(context));
    expect((await getCharacter(db, id))?.classes.map((c) => c.classId)).toEqual([classId]);
    expect((await listCharacterSpells(db, id, 'fr')).map((s) => [s.spell.slug, s.status, s.sourceClass])).toEqual([['custom-orb', 'prepared', classId]]);
  });

  it('offers the spell list of a subclass that gives spellcasting, in 2024 from level 3, and forgets the spells with it', async () => {
    const sub = await createCustomOrigin(db, { kind: 'subclass', classId: 'fighter', name: { fr: 'Voie test', en: '' }, spellcasting: { ability: 'intelligence', list: 'wizard' } });
    const base = setClassLevel(chooseClass(emptyChoices(), 'fighter'), 3);
    const plain = ctx(base);
    const chosen = ctx({ ...base, classes: [{ ...base.classes[0], subclass: { ref: sub.ref, label: 'Voie test' } }] });
    expect(visibleSteps(plain, stepsWritten('2024'))).not.toContain('spells');
    expect(visibleSteps(chosen, stepsWritten('2024'))).toContain('spells');
    expect(spellCountsFor(chosen)).toMatchObject({ open: true, maxLevel: 1 });
    expect(stepLogic('spells').errors(chosen)).toEqual([]);
    const { cantrips, spells } = stepSpells(chosen, '', 'en');
    expect([cantrips, spells].map((list) => list.length > 5)).toEqual([true, true]);
    const picked = { ...chosen.choices, cantrips: [cantrips[0].slug], spells: [spells[0].slug] };
    expect(reconcileChoices(ctx(picked))).toBe(picked);
    expect(deriveSpells(ctx(picked)).map((s) => s.sourceClass)).toEqual(['fighter', 'fighter']);
    for (const gone of [setClassLevel(picked, 2), { ...picked, classes: base.classes }]) {
      expect(reconcileChoices(ctx(gone))).toMatchObject({ cantrips: [], spells: [] });
    }
  });
});
