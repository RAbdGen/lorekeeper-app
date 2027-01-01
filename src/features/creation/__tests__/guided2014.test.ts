import { loadSrd51Spells } from '../../../data/srd51Spells';
import { loadSrdOrigins } from '../../../data/origins';
import { createCharacterDraft, createCharacterFromDraft } from '../../../db/characterDrafts';
import { listCharacterSpells } from '../../../db/characterSpells';
import { getCharacter } from '../../../db/characters';
import { migrateDatabase } from '../../../db/migrate';
import { upsertSrdSpells } from '../../../db/spells';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { CLASS_IDS } from '../../../rules/classes';
import { validateDraft } from '../../characters/form';
import { getOriginCatalog, makeLookup } from '../../origins/catalog';
import { chooseBackground, chooseClass, chooseSpecies, chooseSpeciesOption, emptyChoices, setClassLevel, type GuidedChoices } from '../choices';
import { classSkillChoice, classSpells, finalScores, spellCountsFor, srdClass } from '../classData';
import { deriveCharacter, deriveSpells } from '../derive';
import { DRAFT_VERSION, DraftReadError, parseChoices, serializeChoices } from '../draftJson';
import { visibleSteps, type StepContext } from '../plan';
import { raceBonusSpec, raceBonuses, validRaceBonus } from '../raceBonuses';
import { reconcileChoices } from '../reconcile';
import { stepLogic, stepsWritten, type WrittenStepId } from '../steps';

const lookup = makeLookup(getOriginCatalog(), []);
const ctx = (choices: GuidedChoices, edition: '2014' | '2024' = '2014'): StepContext => ({ edition, choices, lookup });
const make = (...changes: ((c: GuidedChoices) => GuidedChoices)[]) => changes.reduce((c, change) => change(c), emptyChoices());
const reconciled = (c: GuidedChoices) => reconcileChoices(ctx(c));
const errors = (id: WrittenStepId, c: GuidedChoices) => stepLogic(id).errors(ctx(c));
const text = { t: ((key: string) => key) as never, locale: 'en' as const };

const hillDwarf = (c: GuidedChoices) => chooseSpeciesOption(chooseSpecies(c, 'srd:2014:dwarf', 'Nain'), 'srd:2014:dwarf', 'srd:2014:dwarf/hill-dwarf', 'Nain (Nain des collines)');
const highElf = (c: GuidedChoices) => chooseSpeciesOption(chooseSpecies(c, 'srd:2014:elf', 'Elfe'), 'srd:2014:elf', 'srd:2014:elf/high-elf', 'Elfe (Haut-elfe)');
const halfElf = (c: GuidedChoices) => chooseSpecies(c, 'srd:2014:half-elf', 'Demi-elfe');
const acolyte = (c: GuidedChoices) => chooseBackground(c, 'srd:2014:acolyte', 'Acolyte');

/** A complete level 1 Hill Dwarf Cleric (Life Domain), Acolyte, standard array. */
function dwarfCleric(): GuidedChoices {
  return {
    ...make((c) => chooseClass(c, 'cleric'), hillDwarf, acolyte),
    classes: [{ ...emptyChoices().classes[0], classId: 'cleric', level: 1, subclass: { ref: 'srd:2014:life-domain', label: 'Domaine de la Vie' } }],
    classSkills: ['history', 'medicine'],
    abilityMethod: 'standard',
    abilityScores: { strength: 13, dexterity: 10, constitution: 14, intelligence: 8, wisdom: 15, charisma: 12 },
    cantrips: ['srd51-guidance', 'srd51-light', 'srd51-sacred-flame'],
    spells: ['srd51-bless', 'srd51-cure-wounds', 'srd51-healing-word', 'srd51-shield-of-faith'],
    alignment: 'lawful-good',
    name: 'Testeur',
  };
}

/** A complete level 1 High Elf Wizard, Acolyte, standard array. */
function elfWizard(): GuidedChoices {
  return {
    ...make((c) => chooseClass(c, 'wizard'), highElf, acolyte),
    classSkills: ['arcana', 'investigation'],
    abilityMethod: 'standard',
    abilityScores: { strength: 8, dexterity: 14, constitution: 13, intelligence: 15, wisdom: 12, charisma: 10 },
    cantrips: ['srd51-fire-bolt', 'srd51-light', 'srd51-mage-hand'],
    spells: ['srd51-burning-hands', 'srd51-mage-armor', 'srd51-magic-missile', 'srd51-shield', 'srd51-sleep', 'srd51-detect-magic'],
    name: 'Testeuse',
  };
}

describe('2014 steps', () => {
  it('walk a level 1 character to the recap, with the steps that have 2014 data', () => {
    const c = dwarfCleric();
    expect(visibleSteps(ctx(c), stepsWritten('2014'))).toEqual([
      'species', 'class', 'subclass', 'background', 'classChoices', 'raceBonuses', 'abilities', 'attacks', 'spells', 'persona', 'recap',
    ]);
    // Nothing is asked that the character cannot use: no 2024 step, and nothing the data does not have.
    expect(stepsWritten('2014').has('equipment')).toBe(false);
    expect(stepsWritten('2014').has('languagesAndTools')).toBe(false);
    for (const id of visibleSteps(ctx(c), stepsWritten('2014'))) {
      expect(stepLogic(id as WrittenStepId).errors(ctx(c))).toEqual([]);
    }
  });

  it('tell what is missing', () => {
    expect(errors('class', emptyChoices())).toEqual(['classRequired']);
    expect(errors('classChoices', { ...dwarfCleric(), classSkills: ['history'] })).toEqual(['skillsIncomplete']);
    // 2014 Cleric: no Divine Order, no class option to choose.
    expect(errors('classChoices', dwarfCleric())).toEqual([]);
    expect(errors('abilities', { ...dwarfCleric(), abilityMethod: null })).toEqual(['abilityMethodRequired']);
    expect(errors('spells', { ...dwarfCleric(), spells: ['srd51-bless'] })).toEqual(['spellsIncomplete']);
    expect(errors('spells', { ...dwarfCleric(), cantrips: [] })).toEqual(['cantripsIncomplete']);
  });
});

describe('class data of 2014', () => {
  it('hit die, saving throws and number of skills are the 2024 SRD ones for the 12 classes (checked against the SRD 5.1)', () => {
    expect(
      CLASS_IDS.map((id) => [id, srdClass(id).hitDie, srdClass(id).savingThrows, classSkillChoice('2014', id).count]),
    ).toEqual([
      ['barbarian', 12, ['strength', 'constitution'], 2],
      ['bard', 8, ['dexterity', 'charisma'], 3],
      ['cleric', 8, ['wisdom', 'charisma'], 2],
      ['druid', 8, ['intelligence', 'wisdom'], 2],
      ['fighter', 10, ['strength', 'constitution'], 2],
      ['monk', 8, ['strength', 'dexterity'], 2],
      ['paladin', 10, ['wisdom', 'charisma'], 2],
      ['ranger', 10, ['strength', 'dexterity'], 3],
      ['rogue', 8, ['dexterity', 'intelligence'], 4],
      ['sorcerer', 6, ['constitution', 'charisma'], 2],
      ['warlock', 8, ['wisdom', 'charisma'], 2],
      ['wizard', 6, ['intelligence', 'wisdom'], 2],
    ]);
  });

  it('the skill lists differ for three classes only', () => {
    const differ = CLASS_IDS.filter((id) => JSON.stringify([...classSkillChoice('2014', id).from].sort()) !== JSON.stringify([...classSkillChoice('2024', id).from].sort()));
    expect(differ).toEqual(['fighter', 'rogue', 'wizard']);
    expect(classSkillChoice('2014', 'wizard').from).not.toContain('nature');
    expect(classSkillChoice('2014', 'fighter').from).not.toContain('persuasion');
    expect(classSkillChoice('2014', 'rogue').from).toContain('performance');
    expect(classSkillChoice('2024', 'wizard').from).toContain('nature');
  });

  it('the spells are the SRD 5.1 ones, by class', () => {
    const wizard = classSpells('wizard', '2014');
    expect(wizard.every((s) => s.edition === '2014' && s.slug.startsWith('srd51-'))).toBe(true);
    expect(wizard.map((s) => s.slug)).toContain('srd51-fire-bolt');
    expect(classSpells('wizard').map((s) => s.slug)).not.toContain('srd51-fire-bolt');
  });

  it('count the spells of a first level (SRD 5.1): known, spellbook, or prepared from the ability', () => {
    const counts = (classId: Parameters<typeof chooseClass>[1], scores: Partial<GuidedChoices['abilityScores']> = {}) =>
      spellCountsFor(ctx({ ...make((c) => chooseClass(c, classId)), abilityScores: { ...emptyChoices().abilityScores, ...scores } }));
    expect(counts('bard')).toEqual({ cantrips: 2, spells: 4, maxLevel: 1 });
    expect(counts('sorcerer')).toEqual({ cantrips: 4, spells: 2, maxLevel: 1 });
    expect(counts('warlock')).toEqual({ cantrips: 2, spells: 2, maxLevel: 1 });
    expect(counts('wizard', { intelligence: 8 })).toEqual({ cantrips: 3, spells: 6, maxLevel: 1 });
    expect(counts('fighter')).toEqual({ cantrips: 0, spells: 0, maxLevel: 0 });
    expect(counts('paladin')).toEqual({ cantrips: 0, spells: 0, maxLevel: 0 });
    // Wisdom modifier + level, at least one: a score of 8 (-1) still prepares one spell.
    expect(counts('cleric', { wisdom: 15 }).spells).toBe(3);
    expect(counts('cleric', { wisdom: 8 }).spells).toBe(1);
    expect(counts('druid', { wisdom: 10 })).toEqual({ cantrips: 2, spells: 1, maxLevel: 1 });
    // The racial increase counts: Wisdom 15 + 1 = 16.
    expect(spellCountsFor(ctx(dwarfCleric())).spells).toBe(4);
  });
});

describe('racial increases', () => {
  const spec = (c: GuidedChoices) => raceBonusSpec(ctx(c));

  it('the SRD data holds at most one choice among the increases of a race and its subrace (the Half-Elf one)', () => {
    const races = loadSrdOrigins().species.filter((s) => s.edition === '2014');
    const choices = races.flatMap((r) => [r.abilityBonuses, ...r.options.map((o) => o.abilityBonuses)].flatMap((b) => b?.choices ?? []).map(() => r.id));
    expect(choices).toEqual(['half-elf']);
  });

  it('are the fixed ones of the race and of its subrace', () => {
    expect(spec(hillDwarf(emptyChoices())).fixed).toEqual({ strength: 0, dexterity: 0, constitution: 2, intelligence: 0, wisdom: 1, charisma: 0 });
    expect(spec(highElf(emptyChoices())).fixed).toMatchObject({ dexterity: 2, intelligence: 1 });
    // A race with a subrace, the subrace not chosen yet: the race alone.
    expect(spec(chooseSpecies(emptyChoices(), 'srd:2014:dwarf', 'Nain')).fixed.constitution).toBe(2);
    expect(spec(chooseSpecies(emptyChoices(), 'srd:2014:human', 'Humain')).fixed).toEqual({ strength: 1, dexterity: 1, constitution: 1, intelligence: 1, wisdom: 1, charisma: 1 });
    expect(spec(chooseSpecies(emptyChoices(), 'srd:2014:dragonborn', 'Drakéide')).fixed).toMatchObject({ strength: 2, charisma: 1 });
    expect(Object.values(spec(emptyChoices()).fixed).every((n) => n === 0)).toBe(true);
    // 2024 species give none.
    expect(raceBonusSpec(ctx(chooseSpecies(emptyChoices(), 'srd:2024:elf', 'Elfe'), '2024')).fixed.dexterity).toBe(0);
  });

  it('Half-Elf: Charisma +2, then two other abilities +1', () => {
    const s = spec(halfElf(emptyChoices()));
    expect(s.fixed.charisma).toBe(2);
    expect(s.pick).toEqual({ count: 2, amount: 1, except: ['charisma'] });
    expect(s.free).toBeNull();
    expect(errors('raceBonuses', halfElf(emptyChoices()))).toEqual(['raceBonusIncomplete']);
    expect(errors('raceBonuses', { ...halfElf(emptyChoices()), raceBonus: { wisdom: 1 } })).toEqual(['raceBonusIncomplete']);
    const done = { ...halfElf(emptyChoices()), raceBonus: { dexterity: 1, wisdom: 1 } };
    expect(errors('raceBonuses', done)).toEqual([]);
    expect(raceBonuses(ctx(done))).toEqual({ strength: 0, dexterity: 1, constitution: 0, intelligence: 0, wisdom: 1, charisma: 2 });
    expect(stepLogic('raceBonuses').summary(ctx(done), text)).toBe('ability.dexterity.abbr +1\nability.wisdom.abbr +1\nability.charisma.abbr +2');
  });

  it('only what the race allows is valid', () => {
    const s = spec(halfElf(emptyChoices()));
    expect(validRaceBonus(s, { charisma: 1, dexterity: 1, wisdom: 1, strength: 1 })).toEqual({ strength: 1, dexterity: 1 });
    expect(validRaceBonus(s, { dexterity: 2 })).toEqual({});
    expect(validRaceBonus(spec(hillDwarf(emptyChoices())), { dexterity: 1 })).toEqual({});
  });

  it('a race the SRD does not know is typed, and never required', () => {
    const custom = { ...emptyChoices(), species: { ref: 'custom:3', optionRef: null, label: 'Peuple test' } };
    expect(spec(custom).free).toBe('race');
    expect(errors('raceBonuses', custom)).toEqual([]);
    expect(raceBonuses(ctx({ ...custom, raceBonus: { strength: 2, wisdom: 1 } })).strength).toBe(2);
    expect(validRaceBonus(spec(custom), { strength: 5, wisdom: 1, dexterity: 0 })).toEqual({ wisdom: 1 });
    // An own subrace of an SRD race: the race's increases stay, the rest is typed.
    const own = { ...emptyChoices(), species: { ref: 'srd:2014:dwarf', optionRef: 'custom:9', label: 'Nain (X)' } };
    expect(spec(own)).toMatchObject({ free: 'subrace', fixed: { constitution: 2 } });
  });

  it('an own race or subrace with its increases applies them, and nothing is typed', () => {
    const own = (id: number, abilityBonuses: object) => ({ id, ref: `custom:${id}`, abilityBonuses }) as never;
    const at = (species: GuidedChoices['species'], raceBonus = {}) => ({ edition: '2014' as const, choices: { ...emptyChoices(), species, raceBonus }, lookup: makeLookup(getOriginCatalog(), [own(3, { strength: 2 }), own(9, { wisdom: 1 }), own(4, {})]) });
    const both = at({ ref: 'custom:3', optionRef: 'custom:9', label: 'X' });
    expect(raceBonusSpec(both)).toMatchObject({ free: null, pick: null });
    expect(raceBonuses(both)).toMatchObject({ strength: 2, wisdom: 1, dexterity: 0 });
    expect(raceBonuses(at({ ref: 'srd:2014:dwarf', optionRef: 'custom:9', label: 'X' }))).toMatchObject({ constitution: 2, wisdom: 1 });
    expect(reconcileChoices(at({ ref: 'custom:3', optionRef: null, label: 'X' }, { charisma: 2 })).raceBonus).toEqual({});
    expect(raceBonusSpec(at({ ref: 'custom:4', optionRef: null, label: 'X' })).free).toBe('race');
    expect(raceBonusSpec(at({ ref: 'custom:3', optionRef: 'custom:4', label: 'X' })).free).toBe('subrace');
  });

  it('go when the race changes, and when it stays the same they stay', () => {
    const picked = { ...halfElf(emptyChoices()), raceBonus: { dexterity: 1, wisdom: 1 } as GuidedChoices['raceBonus'] };
    expect(chooseSpecies(picked, 'srd:2014:half-elf', 'Demi-elfe')).toBe(picked);
    expect(chooseSpecies(picked, 'srd:2014:human', 'Humain').raceBonus).toEqual({});
    expect(chooseSpeciesOption(picked, 'srd:2014:half-elf', 'custom:2', 'X').raceBonus).toEqual({});
    // A choice made around the helpers (an old draft, a species set directly): the reconcile drops what the race does not give.
    const elf = { ...picked, species: { ref: 'srd:2014:elf', optionRef: null, label: 'Elfe' } };
    expect(reconciled(elf).raceBonus).toEqual({});
    expect(reconciled(picked)).toBe(picked);
  });
});

describe('deriveCharacter in 2014', () => {
  it('makes a complete Hill Dwarf Cleric with the saved fields', () => {
    const c = ctx(dwarfCleric());
    expect(reconciled(c.choices)).toBe(c.choices);
    expect(finalScores(c)).toEqual({ strength: 13, dexterity: 10, constitution: 16, intelligence: 8, wisdom: 16, charisma: 12 });
    const draft = deriveCharacter(c, 'ft', 'en');
    expect(draft).toMatchObject({
      name: 'Testeur',
      edition: '2014',
      spellRuleset: '2014',
      alignment: 'lawful-good',
      species: 'Nain (Nain des collines)',
      speciesRef: 'srd:2014:dwarf',
      speciesOptionRef: 'srd:2014:dwarf/hill-dwarf',
      background: 'Acolyte',
      backgroundRef: 'srd:2014:acolyte',
      speed: '25',
      abilities: { strength: '13', dexterity: '10', constitution: '16', intelligence: '8', wisdom: '16', charisma: '12' },
      hpMax: '11',
      equipment: '',
      features: [],
    });
    expect(draft.classes).toMatchObject([{ classId: 'cleric', level: '1', subclass: 'Domaine de la Vie', subclassRef: 'srd:2014:life-domain' }]);
    expect(Object.entries(draft.savingThrows).flatMap(([a, s]) => (s.proficient ? [a] : []))).toEqual(['wisdom', 'charisma']);
    expect(Object.entries(draft.skills).flatMap(([k, s]) => (s.rank > 0 ? [k] : [])).sort()).toEqual(['history', 'insight', 'medicine', 'religion']);
    expect(deriveSpells(c)).toEqual([
      ...['guidance', 'light', 'sacred-flame'].map((s) => ({ slug: `srd51-${s}`, status: 'known', sourceClass: 'cleric' })),
      ...['bless', 'cure-wounds', 'healing-word', 'shield-of-faith'].map((s) => ({ slug: `srd51-${s}`, status: 'prepared', sourceClass: 'cleric' })),
    ]);
    const result = validateDraft(draft, 'ft');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.patch).toMatchObject({ edition: '2014', hpMax: 11, abilities: { constitution: 16, wisdom: 16 } });
  });

  it('makes a High Elf Wizard: +2 Dexterity, +1 Intelligence, a spellbook of six', () => {
    const c = ctx(elfWizard());
    expect(reconciled(c.choices)).toBe(c.choices);
    const draft = deriveCharacter(c, 'm', 'en');
    expect(draft).toMatchObject({
      abilities: { strength: '8', dexterity: '16', constitution: '13', intelligence: '16', wisdom: '12', charisma: '10' },
      hpMax: '7',
      speed: '9',
    });
    expect(Object.entries(draft.savingThrows).flatMap(([a, s]) => (s.proficient ? [a] : []))).toEqual(['intelligence', 'wisdom']);
    expect(Object.entries(draft.skills).flatMap(([k, s]) => (s.rank > 0 ? [k] : [])).sort()).toEqual(['arcana', 'insight', 'investigation', 'perception', 'religion']); // Perception: the elf's Keen Senses
    expect(deriveSpells(c).map((s) => s.status)).toEqual(['known', 'known', 'known', 'known', 'known', 'known', 'known', 'known', 'known']);
    expect(deriveSpells(c).map((s) => s.slug).slice(0, 4)).toEqual(['srd51-fire-bolt', 'srd51-light', 'srd51-mage-hand', 'srd51-burning-hands']);
    // No subclass at level 1 for a 2014 Wizard: the step is not asked.
    expect(visibleSteps(c, stepsWritten('2014'))).not.toContain('subclass');
  });

  it('is the same however many times it runs, and leaves the choices alone', () => {
    const c = dwarfCleric();
    const before = JSON.stringify(c);
    expect(deriveCharacter(ctx(c), 'ft', 'fr')).toEqual(deriveCharacter(ctx(c), 'ft', 'fr'));
    expect(JSON.stringify(c)).toBe(before);
  });
});

describe('reconcile in 2014', () => {
  it('a new class clears what came from the old one', () => {
    const changed = reconciled(chooseClass(dwarfCleric(), 'wizard'));
    expect(changed).toMatchObject({ classSkills: [], cantrips: [], spells: [] });
    expect(changed.classes[0]).toMatchObject({ classId: 'wizard', subclass: null });
    expect(changed.species?.optionRef).toBe('srd:2014:dwarf/hill-dwarf');
    expect(changed.abilityScores).toEqual(dwarfCleric().abilityScores);
  });

  it('a spell of another class, a 2024 spell, a skill the 2014 class does not offer do not stay', () => {
    const c = { ...elfWizard(), cantrips: ['srd51-fire-bolt', 'fire-bolt', 'srd51-sacred-flame', 'srd51-light', 'srd51-mage-hand'], classSkills: ['arcana', 'nature', 'medicine'] as GuidedChoices['classSkills'] };
    expect(reconciled(c)).toMatchObject({ cantrips: ['srd51-fire-bolt', 'srd51-light', 'srd51-mage-hand'], classSkills: ['arcana', 'medicine'] });
  });

  it('a lower Wisdom prepares fewer spells', () => {
    const lower = { ...dwarfCleric(), abilityScores: { ...dwarfCleric().abilityScores, wisdom: 8 }, raceBonus: {} };
    // Wisdom 8 + 1 (hill dwarf) = 9 (-1): one spell.
    expect(reconciled(lower).spells).toEqual(['srd51-bless']);
    expect(errors('spells', reconciled(lower))).toEqual([]);
  });

  it('keeps a 2014 character at level 1 without 2024 choices', () => {
    const c: GuidedChoices = {
      ...setClassLevel(dwarfCleric(), 3),
      boost: { mode: 'twoOne', plusTwo: 'wisdom', plusOne: 'constitution' },
      classOptions: { 'divine-order': ['protector'] },
      languages: ['elvish', 'orc'],
      backgroundTool: 'Jeu de dés',
    };
    const next = reconciled(c);
    expect(next.classes[0].level).toBe(1);
    expect(next).toMatchObject({ boost: null, classOptions: {}, languages: [], backgroundTool: '' });
    expect(next.classes[0].subclass?.ref).toBe('srd:2014:life-domain');
  });

  it('leaves 2024 alone', () => {
    const c = { ...make((c) => chooseClass(c, 'wizard')), raceBonus: { strength: 1 } as GuidedChoices['raceBonus'] };
    expect(reconcileChoices({ edition: '2024', choices: c, lookup }).raceBonus).toEqual({});
  });
});

describe('stored 2014 drafts', () => {
  it('come back as they were, the racial increases included', () => {
    const c = { ...halfElf(emptyChoices()), raceBonus: { dexterity: 1, wisdom: 1 } as GuidedChoices['raceBonus'], name: 'Test' };
    const back = parseChoices(DRAFT_VERSION, serializeChoices(c));
    expect(back.raceBonus).toEqual({ dexterity: 1, wisdom: 1 });
    expect(back.species).toEqual(c.species);
    expect(parseChoices(DRAFT_VERSION, serializeChoices(dwarfCleric())).spells).toEqual(dwarfCleric().spells);
  });

  it('written before the racial increases still read, with none', () => {
    const { raceBonus: _, ...old } = JSON.parse(serializeChoices(dwarfCleric())) as Record<string, unknown>;
    expect(parseChoices(DRAFT_VERSION, JSON.stringify(old)).raceBonus).toEqual({});
  });

  it('are refused when the increases are not valid', () => {
    const bad = (raceBonus: unknown) => () => parseChoices(DRAFT_VERSION, JSON.stringify({ ...JSON.parse(serializeChoices(emptyChoices())), raceBonus }));
    for (const value of [{ luck: 1 }, { wisdom: 0 }, { wisdom: 9 }, { wisdom: 1.5 }, { wisdom: '1' }, [], 3, null]) {
      expect(bad(value)).toThrow(DraftReadError);
    }
    expect(bad({})).not.toThrow();
  });
});

describe('a 2014 draft becomes a character', () => {
  it('saves the sheet and the SRD 5.1 spells of the guide, and deletes the draft', async () => {
    const db = new NodeSqliteDatabase();
    try {
      await migrateDatabase(db);
      await upsertSrdSpells(db, loadSrd51Spells());
      const c = ctx(dwarfCleric());
      const result = validateDraft(deriveCharacter(c, 'ft', 'en'), 'ft');
      if (!result.ok) throw new Error(JSON.stringify(result.errors));
      const draftId = await createCharacterDraft(db, { mode: 'guided', edition: '2014', step: 'recap', draftVersion: 1, json: serializeChoices(c.choices) });
      const { id } = await createCharacterFromDraft(db, draftId, result.patch, deriveSpells(c));
      const sheet = await getCharacter(db, id);
      expect(sheet).toMatchObject({ edition: '2014', hpMax: 11, speedFt: 25, speciesRef: 'srd:2014:dwarf', backgroundRef: 'srd:2014:acolyte' });
      expect(sheet?.abilities).toMatchObject({ constitution: 16, wisdom: 16 });
      const spells = await listCharacterSpells(db, id, 'en');
      expect(spells.map((s) => [s.spell.slug, s.status, s.sourceClass])).toEqual([
        ['srd51-guidance', 'known', 'cleric'],
        ['srd51-light', 'known', 'cleric'],
        ['srd51-sacred-flame', 'known', 'cleric'],
        ['srd51-bless', 'prepared', 'cleric'],
        ['srd51-cure-wounds', 'prepared', 'cleric'],
        ['srd51-healing-word', 'prepared', 'cleric'],
        ['srd51-shield-of-faith', 'prepared', 'cleric'],
      ]);
    } finally {
      db.close();
    }
  });
});
