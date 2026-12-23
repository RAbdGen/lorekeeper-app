import type { SpellBySlug } from '../../../db/characterSpells';
import { validateDraft } from '../../characters/form';
import { findSpecies, getOriginCatalog, makeLookup } from '../../origins/catalog';
import {
  chooseAbilityMethod,
  chooseBackground,
  chooseClass,
  chooseSpecies,
  chooseSubclass,
  emptyChoices,
  setClassLevel,
  toggled,
  type GuidedChoices,
} from '../choices';
import { acquiredSkills, speciesSkillChoice, boostBonuses, classChoiceSpecs, classTraining, classSpells, classSpellsByName, finalScores, spellCounts, spellName } from '../classData';
import { deriveCharacter, deriveSpells } from '../derive';
import { visibleSteps, type StepContext, type StepId } from '../plan';
import { reconcileChoices } from '../reconcile';
import { STEP_LOGIC, stepLogic, stepsWritten, type WrittenStepId } from '../steps';

const lookup = makeLookup(getOriginCatalog(), []);
const ctx = (choices: GuidedChoices): StepContext => ({ edition: '2024', choices, lookup });
const text = { t: ((key: string) => key) as never, locale: 'en' as const };
const errors = (id: WrittenStepId, c: GuidedChoices) => stepLogic(id).errors(ctx(c));
const summary = (id: WrittenStepId, c: GuidedChoices) => stepLogic(id).summary(ctx(c), text);
const make = (...changes: ((c: GuidedChoices) => GuidedChoices)[]) => changes.reduce((c, change) => change(c), emptyChoices());
const reconciled = (c: GuidedChoices) => reconcileChoices(ctx(c));

const sage = (c: GuidedChoices) => chooseBackground(c, 'srd:2024:sage', 'Sage');
const soldier = (c: GuidedChoices) => chooseBackground(c, 'srd:2024:soldier', 'Soldat');

/** A complete level 1 Wizard: Sage (Magic Initiate, Calligrapher's Supplies, Int/Con/Wis), standard array. */
function wizard(): GuidedChoices {
  return {
    ...make((c) => chooseClass(c, 'wizard'), sage, (c) => chooseSpecies(c, 'srd:2024:human', 'Humain'), (c) => chooseAbilityMethod(c, 'standard')),
    classSkills: ['investigation', 'medicine'],
    languages: ['elvish', 'draconic'],
    abilityScores: { strength: 8, dexterity: 13, constitution: 14, intelligence: 15, wisdom: 12, charisma: 10 },
    boost: { mode: 'twoOne', plusTwo: 'intelligence', plusOne: 'constitution' },
    cantrips: ['fire-bolt', 'light', 'mage-hand'],
    spells: ['magic-missile', 'shield', 'sleep', 'detect-magic'],
    name: 'Testeuse',
  };
}

/** A complete level 1 Fighter: Soldier (Savage Attacker, Str/Dex/Con), point buy. */
function fighter(): GuidedChoices {
  return {
    ...make((c) => chooseClass(c, 'fighter'), soldier, (c) => chooseSpecies(c, 'srd:2024:human', 'Humain'), (c) => chooseAbilityMethod(c, 'pointBuy')),
    classSkills: ['acrobatics', 'perception'],
    classOptions: { 'fighting-style': ['defense'] },
    backgroundTool: 'Jeu de dés',
    languages: ['dwarvish', 'orc'],
    abilityScores: { strength: 15, dexterity: 12, constitution: 14, intelligence: 8, wisdom: 10, charisma: 8 },
    boost: { mode: 'threeOnes', plusTwo: null, plusOne: null },
    name: 'Testeur',
  };
}

describe('steps written', () => {
  it('the 2014 plan gets none of the 2024 steps that have no 2014 data (feat, languages, equipment, boosts)', () => {
    expect([...stepsWritten('2014')].sort()).toEqual([
      'abilities', 'alignment', 'background', 'class', 'classChoices', 'identity', 'persona', 'raceBonuses', 'recap', 'species', 'spells', 'subclass',
    ]);
    expect(stepsWritten('2024').has('equipment' as StepId)).toBe(true);
    for (const id of ['featAndTool', 'languages', 'equipment', 'boosts'] as const) {
      expect(Object.hasOwn(STEP_LOGIC, id)).toBe(true);
      expect(stepsWritten('2014').has(id)).toBe(false);
    }
  });

  it('walks a Wizard to the recap, in the order of the rules', () => {
    expect(visibleSteps(ctx(wizard()), stepsWritten('2024'))).toEqual([
      'class', 'background', 'featAndTool', 'species', 'classChoices', 'languages', 'equipment', 'boosts', 'abilities', 'alignment', 'spells', 'identity', 'recap',
    ]);
    // A Fighter casts nothing; a level 3 one has its subclass step.
    expect(visibleSteps(ctx(fighter()), stepsWritten('2024'))).not.toContain('spells');
    expect(visibleSteps(ctx(setClassLevel(fighter(), 3)), stepsWritten('2024'))).toContain('subclass');
    expect(visibleSteps(ctx(fighter()), stepsWritten('2024'))).not.toContain('subclass');
  });
});

describe('class step', () => {
  it('asks for a class, and sums it up with its level', () => {
    expect(errors('class', emptyChoices())).toEqual(['classRequired']);
    expect(errors('class', chooseClass(emptyChoices(), 'bard'))).toEqual([]);
    expect(summary('class', emptyChoices())).toBeNull();
    expect(summary('class', setClassLevel(chooseClass(emptyChoices(), 'bard'), 2))).toBe('class.bard 2');
  });
});

describe('class choices step', () => {
  it('needs exactly the number of skills of the class', () => {
    const base = make((c) => chooseClass(c, 'rogue'));
    expect(errors('classChoices', base)).toEqual(['skillsIncomplete']);
    expect(errors('classChoices', { ...base, classSkills: ['stealth', 'acrobatics', 'insight'] })).toEqual(['skillsIncomplete']); // rogue: 4
    expect(errors('classChoices', { ...base, classSkills: ['stealth', 'acrobatics', 'insight', 'perception'] })).toEqual([]);
  });

  it('flags a skill the background already gives', () => {
    const c = { ...fighter(), classSkills: ['athletics', 'perception'] as GuidedChoices['classSkills'] };
    expect(errors('classChoices', c)).toEqual(['skillOverlap']);
  });

  it('asks the options the SRD data structures: Fighting Style, Divine Order, Primal Order, invocations', () => {
    expect(classChoiceSpecs('fighter', 1).map((s) => [s.id, s.kind, s.count])).toEqual([['fighting-style', 'feat', 1]]);
    expect(classChoiceSpecs('fighter', 1)[0].options.map((o) => o.id).sort()).toEqual(['archery', 'defense', 'great-weapon-fighting', 'two-weapon-fighting']);
    expect(classChoiceSpecs('cleric', 1).map((s) => [s.id, s.options.map((o) => o.id)])).toEqual([['divine-order', ['protector', 'thaumaturge']]]);
    expect(classChoiceSpecs('druid', 1).map((s) => s.id)).toEqual(['primal-order']);
    expect(classChoiceSpecs('warlock', 1).map((s) => [s.id, s.count])).toEqual([['eldritch-invocations', 1]]);
    expect(classChoiceSpecs('warlock', 2).map((s) => s.count)).toEqual([3]);
    // The invocations that need a level or another invocation are not offered yet.
    const ids = classChoiceSpecs('warlock', 1)[0].options.map((o) => o.id);
    expect(ids).toContain('pact-of-the-tome');
    expect(ids).not.toContain('thirsting-blade');
    expect(ids).not.toContain('ascendant-step');
    // Not structured: nothing to ask.
    expect(classChoiceSpecs('wizard', 1)).toEqual([]);
    expect(classChoiceSpecs('sorcerer', 3)).toEqual([]);
    expect(classChoiceSpecs('fighter', 2).map((s) => s.id)).toEqual(['fighting-style']);
  });

  it('is not done until the option is chosen', () => {
    const cleric = { ...make((c) => chooseClass(c, 'cleric')), classSkills: ['insight', 'medicine'] as GuidedChoices['classSkills'] };
    expect(errors('classChoices', cleric)).toEqual(['classOptionRequired']);
    expect(errors('classChoices', { ...cleric, classOptions: { 'divine-order': ['protector'] } })).toEqual([]);
    expect(summary('classChoices', { ...cleric, classOptions: { 'divine-order': ['protector'] } })).toBe('skill.insight, skill.medicine · Protector');
  });
});

describe('subclass step', () => {
  it('asks at the subclass level, and not before', () => {
    const level2 = setClassLevel(fighter(), 2);
    expect(visibleSteps(ctx(level2), stepsWritten('2024'))).not.toContain('subclass');
    const level3 = setClassLevel(fighter(), 3);
    expect(errors('subclass', level3)).toEqual(['subclassRequired']);
    const chosen = chooseSubclass(level3, 'srd:2024:champion', 'Champion');
    expect(errors('subclass', chosen)).toEqual([]);
    expect(summary('subclass', chosen)).toBe('Champion');
  });
});

describe('feat and tool step', () => {
  it('has nothing to type for a fixed tool, and shows the feat', () => {
    expect(errors('featAndTool', wizard())).toEqual([]);
    expect(summary('featAndTool', wizard())).toBe('Magic Initiate · Calligrapher’s Supplies');
  });

  it('asks for the tool the background lets pick', () => {
    expect(errors('featAndTool', { ...fighter(), backgroundTool: ' ' })).toEqual(['toolRequired']);
    expect(errors('featAndTool', fighter())).toEqual([]);
    expect(summary('featAndTool', fighter())).toBe('Savage Attacker · Jeu de dés');
  });

  it('asks nothing for a background that is not in the SRD (its tool is typed, optional)', () => {
    const custom = { ...fighter(), background: { ref: null, label: 'Mon historique' }, backgroundTool: '' };
    expect(errors('featAndTool', custom)).toEqual([]);
  });
});

describe('languages step', () => {
  it('is Common and two standard languages', () => {
    expect(errors('languages', emptyChoices())).toEqual(['languagesIncomplete']);
    expect(errors('languages', { ...emptyChoices(), languages: ['elvish'] })).toEqual(['languagesIncomplete']);
    expect(errors('languages', { ...emptyChoices(), languages: ['elvish', 'orc'] })).toEqual([]);
    expect(summary('languages', { ...emptyChoices(), languages: ['elvish', 'orc'] })).toBe('Common · Elvish · Orc');
    expect(toggled(['elvish', 'orc'], 'giant', 2)).toEqual(['elvish', 'orc']);
    expect(toggled(['elvish', 'orc'], 'orc', 2)).toEqual(['elvish']);
  });
});

describe('abilities step', () => {
  it('asks the method, then scores that follow it', () => {
    expect(errors('abilities', emptyChoices())).toEqual(['abilityMethodRequired']);
    expect(errors('abilities', chooseAbilityMethod(emptyChoices(), 'standard'))).toEqual(['scoresIncomplete']);
    expect(errors('abilities', wizard())).toEqual([]);
    expect(errors('abilities', { ...wizard(), abilityScores: { ...wizard().abilityScores, strength: 15 } })).toEqual(['scoresInvalid']);
    expect(errors('abilities', chooseAbilityMethod(emptyChoices(), 'pointBuy'))).toEqual([]); // 8 everywhere: 0 points
    expect(errors('abilities', { ...fighter(), abilityScores: { ...fighter().abilityScores, strength: 15, dexterity: 15, constitution: 15, intelligence: 9 } })).toEqual(['pointBuyOver']);
    expect(errors('abilities', { ...chooseAbilityMethod(emptyChoices(), 'manual'), abilityScores: { ...emptyChoices().abilityScores, strength: 19 } })).toEqual(['scoresIncomplete']);
  });

  it('starts the scores again when the method changes', () => {
    const changed = chooseAbilityMethod(wizard(), 'pointBuy');
    expect(Object.values(changed.abilityScores)).toEqual([8, 8, 8, 8, 8, 8]);
    const same = wizard();
    expect(chooseAbilityMethod(same, 'standard')).toBe(same);
  });

  it('sums up the final scores', () => {
    expect(summary('abilities', wizard())).toBe('ability.strength.abbr 8 · ability.dexterity.abbr 13 · ability.constitution.abbr 15 · ability.intelligence.abbr 17 · ability.wisdom.abbr 12 · ability.charisma.abbr 10');
  });
});

describe('boosts step', () => {
  it('is +2 and +1 on two of the three, or +1 on each of the three', () => {
    expect(errors('boosts', sage(emptyChoices()))).toEqual(['boostIncomplete']);
    expect(errors('boosts', wizard())).toEqual([]);
    expect(errors('boosts', { ...wizard(), boost: { mode: 'twoOne', plusTwo: 'intelligence', plusOne: null } })).toEqual(['boostIncomplete']);
    expect(errors('boosts', { ...wizard(), boost: { mode: 'twoOne', plusTwo: 'intelligence', plusOne: 'intelligence' } })).toEqual(['boostIncomplete']);
    // Strength is not one of the abilities of the Sage.
    expect(errors('boosts', { ...wizard(), boost: { mode: 'twoOne', plusTwo: 'strength', plusOne: 'wisdom' } })).toEqual(['boostIncomplete']);
    expect(errors('boosts', { ...wizard(), boost: { mode: 'threeOnes', plusTwo: null, plusOne: null } })).toEqual([]);
  });

  it('adds to the scores', () => {
    expect(boostBonuses(ctx(wizard()))).toMatchObject({ intelligence: 2, constitution: 1, wisdom: 0, strength: 0 });
    expect(boostBonuses(ctx(fighter()))).toMatchObject({ strength: 1, dexterity: 1, constitution: 1, intelligence: 0 });
    expect(finalScores(ctx(fighter()))).toMatchObject({ strength: 16, dexterity: 13, constitution: 15, intelligence: 8 });
  });
});

describe('spells step', () => {
  it('follows the class table', () => {
    expect(spellCounts('wizard', 1, {})).toEqual({ cantrips: 3, spells: 4, maxLevel: 1 });
    expect(spellCounts('wizard', 3, {})).toEqual({ cantrips: 3, spells: 6, maxLevel: 2 });
    expect(spellCounts('paladin', 1, {})).toEqual({ cantrips: 0, spells: 2, maxLevel: 1 });
    expect(spellCounts('warlock', 2, {})).toEqual({ cantrips: 2, spells: 3, maxLevel: 1 });
    expect(spellCounts('warlock', 3, {})).toEqual({ cantrips: 2, spells: 4, maxLevel: 2 });
    expect(spellCounts('cleric', 1, {})).toEqual({ cantrips: 3, spells: 4, maxLevel: 1 });
    expect(spellCounts('cleric', 1, { 'divine-order': ['thaumaturge'] }).cantrips).toBe(4);
    expect(spellCounts('cleric', 1, { 'divine-order': ['protector'] }).cantrips).toBe(3);
    expect(spellCounts('druid', 1, { 'primal-order': ['magician'] }).cantrips).toBe(3);
    expect(spellCounts('fighter', 1, {})).toEqual({ cantrips: 0, spells: 0, maxLevel: 0 });
  });

  it('asks the exact counts', () => {
    expect(errors('spells', wizard())).toEqual([]);
    expect(errors('spells', { ...wizard(), cantrips: ['light'] })).toEqual(['cantripsIncomplete']);
    expect(errors('spells', { ...wizard(), spells: [] })).toEqual(['spellsIncomplete']);
    expect(errors('spells', { ...wizard(), cantrips: [], spells: [] })).toEqual(['cantripsIncomplete', 'spellsIncomplete']);
    expect(summary('spells', wizard())).toBe('creation.guide.spells.summary');
    expect(summary('spells', emptyChoices())).toBeNull();
  });

  it('draws from the SRD list of the class', () => {
    const slugs = classSpells('wizard').map((s) => s.slug);
    expect(slugs).toContain('fire-bolt');
    expect(slugs).not.toContain('sacred-flame');
    expect(classSpells('wizard').every((s) => (s.edition ?? '2024') === '2024')).toBe(true);
  });

  it.each(['2024', '2014'] as const)('lists the spells by level, then by the name shown (%s)', (edition) => {
    for (const locale of ['fr', 'en'] as const) {
      const list = classSpellsByName('wizard', edition, locale);
      expect(list).toHaveLength(classSpells('wizard', edition).length);
      for (const level of [0, 1]) {
        const names = list.filter((s) => s.level === level).map((s) => spellName(s, locale));
        expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, locale)));
      }
      expect(list.map((s) => s.level)).toEqual(list.map((s) => s.level).sort((a, b) => a - b));
    }
  });
});

describe('the skill of the species', () => {
  const elf = (skill: GuidedChoices['speciesSkill']): GuidedChoices => ({ ...chooseSpecies(emptyChoices(), 'srd:2024:elf', 'Elfe'), speciesSkill: skill });

  it('is offered by the elf (3 skills) and the human (any), by nothing else, and not in 2014', () => {
    expect(speciesSkillChoice(ctx(elf(null)))).toEqual(['insight', 'perception', 'survival']);
    expect(speciesSkillChoice(ctx(chooseSpecies(emptyChoices(), 'srd:2024:human', 'Humain')))?.length).toBe(18);
    expect(speciesSkillChoice(ctx(chooseSpecies(emptyChoices(), 'srd:2024:dwarf', 'Nain')))).toBeNull();
    expect(speciesSkillChoice({ ...ctx(elf(null)), edition: '2014' })).toBeNull();
    // The traits of the data are still the ones this list comes from.
    for (const [id, trait] of [['elf', 'keen-senses'], ['human', 'skillful']]) {
      expect(findSpecies(getOriginCatalog(), `srd:2024:${id}`)?.traits.some((t) => t.id === trait)).toBe(true);
    }
  });

  it('is trained on the sheet, once, with those of the background and the class', () => {
    const skills = (c: GuidedChoices) =>
      Object.entries(deriveCharacter(ctx(c), 'ft').skills).flatMap(([skill, s]) => (s.rank > 0 ? [skill] : [])).sort();
    expect(skills(elf('survival'))).toEqual(['survival']);
    expect(skills({ ...wizard(), speciesSkill: 'perception' })).toEqual(['arcana', 'history', 'investigation', 'medicine', 'perception']);
    expect(acquiredSkills(ctx({ ...wizard(), speciesSkill: 'perception' }))).toEqual([
      { source: 'background', skills: ['arcana', 'history'] },
      { source: 'species', skills: ['perception'] },
    ]);
    expect(acquiredSkills(ctx(emptyChoices()))).toEqual([]);
  });

  it('is forgotten when the species changes, or when the background gives the same skill; the class never takes it away', () => {
    expect(chooseSpecies(elf('survival'), 'srd:2024:human', 'Humain').speciesSkill).toBeNull();
    expect(chooseSpecies(elf('survival'), 'srd:2024:elf', 'Elfe').speciesSkill).toBe('survival');
    expect(reconciled(elf('survival')).speciesSkill).toBe('survival');
    expect(reconciled(elf('arcana')).speciesSkill).toBeNull();
    expect(reconciled({ ...emptyChoices(), speciesSkill: 'arcana' }).speciesSkill).toBeNull();
    // Sage trains Arcana and History; the Wizard picks Investigation and Medicine.
    const human = (skill: GuidedChoices['speciesSkill']) => ({ ...wizard(), speciesSkill: skill });
    expect(reconciled(human('arcana')).speciesSkill).toBeNull();
    // The species is chosen before the class: its pick stays and the class step tells the overlap.
    expect(reconciled(human('investigation')).speciesSkill).toBe('investigation');
    expect(reconciled(human('investigation')).classSkills).toEqual(['investigation', 'medicine']);
    expect(errors('classChoices', human('investigation'))).toEqual(['skillOverlap']);
    expect(reconciled(human('stealth')).speciesSkill).toBe('stealth');
  });

  it('keeps the class from taking it again', () => {
    const c = { ...chooseClass(elf('survival'), 'ranger'), classSkills: ['survival', 'stealth', 'perception'] as GuidedChoices['classSkills'] };
    expect(errors('classChoices', c)).toContain('skillOverlap');
  });
});

describe('when an earlier choice changes', () => {
  it('another class clears what came from the first one, and keeps the origin and the abilities', () => {
    const changed = chooseClass(wizard(), 'cleric');
    expect(changed).toMatchObject({ classSkills: [], classOptions: {}, cantrips: [], spells: [], languages: ['elvish', 'draconic'], abilityMethod: 'standard' });
    expect(changed.background?.ref).toBe('srd:2024:sage');
    expect(changed.boost).toEqual(wizard().boost);
    const same = wizard();
    expect(chooseClass(same, 'wizard')).toBe(same);
    const sub = chooseSubclass(setClassLevel(wizard(), 3), 'srd:2024:evoker', 'Evoker');
    expect(chooseClass(sub, 'fighter').classes[0]).toMatchObject({ classId: 'fighter', level: 3, subclass: null });
  });

  it('a lower level loses the subclass and the spells it no longer reaches', () => {
    const level3 = { ...chooseSubclass(setClassLevel(wizard(), 3), 'srd:2024:evoker', 'Evoker'), spells: ['magic-missile', 'shield', 'sleep', 'detect-magic', 'acid-arrow', 'alter-self'] };
    expect(reconciled(level3)).toEqual(level3);
    const down = reconciled(setClassLevel(level3, 1));
    expect(down.classes[0].subclass).toBeNull();
    expect(down.spells).toEqual(['magic-missile', 'shield', 'sleep', 'detect-magic']);
  });

  it('a spell of another class or a skill the class does not offer does not stay', () => {
    const c = { ...wizard(), cantrips: ['fire-bolt', 'sacred-flame', 'light', 'mage-hand'], classSkills: ['investigation', 'athletics', 'medicine'] as GuidedChoices['classSkills'] };
    expect(reconciled(c)).toMatchObject({ cantrips: ['fire-bolt', 'light', 'mage-hand'], classSkills: ['investigation', 'medicine'] });
  });

  it('an order that gave an extra cantrip takes it back when it changes', () => {
    const cleric = { ...make((c) => chooseClass(c, 'cleric')), classOptions: { 'divine-order': ['thaumaturge'] }, cantrips: ['guidance', 'light', 'mending', 'resistance'] };
    expect(reconciled(cleric).cantrips).toHaveLength(4);
    expect(reconciled({ ...cleric, classOptions: { 'divine-order': ['protector'] } }).cantrips).toEqual(['guidance', 'light', 'mending']);
  });

  it('an option of another class is dropped', () => {
    const c = { ...make((c) => chooseClass(c, 'cleric')), classOptions: { 'fighting-style': ['defense'], 'divine-order': ['wizard'] } };
    expect(reconciled(c).classOptions).toEqual({});
  });

  it('another background clears a boost on an ability it does not name, and a typed tool it does not ask', () => {
    const c = { ...fighter(), boost: { mode: 'twoOne' as const, plusTwo: 'strength' as const, plusOne: 'dexterity' as const } };
    expect(reconciled(c).boost).toEqual(c.boost);
    const sageFighter = reconciled(sage(c));
    expect(sageFighter.boost).toEqual({ mode: 'twoOne', plusTwo: null, plusOne: null });
    expect(sageFighter.backgroundTool).toBe('');
  });

  it('a skill that the new background gives is flagged, not removed', () => {
    const c = reconciled({ ...fighter(), classSkills: ['acrobatics', 'persuasion'] });
    expect(c.classSkills).toEqual(['acrobatics', 'persuasion']);
    const other = chooseBackground(c, 'srd:2024:criminal', 'Criminel'); // stealth, sleight of hand: no overlap
    expect(errors('classChoices', other)).toEqual([]);
    const clash = { ...other, classSkills: ['acrobatics', 'persuasion'] as GuidedChoices['classSkills'] };
    expect(errors('classChoices', { ...clash, background: { ref: 'srd:2024:soldier', label: 'Soldat' }, classSkills: ['athletics', 'persuasion'] })).toEqual(['skillOverlap']);
  });

  it('is the same object when nothing goes, and runs twice to the same result', () => {
    for (const c of [wizard(), fighter(), emptyChoices()]) {
      expect(reconciled(c)).toBe(c);
      expect(reconciled(reconciled(c))).toBe(reconciled(c));
    }
  });
});

describe('the saved character', () => {
  const saved = (c: GuidedChoices) => {
    const result = validateDraft(deriveCharacter(ctx(c), 'ft', 'en'), 'ft');
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    return result.patch;
  };
  const trained = (patch: ReturnType<typeof saved>) =>
    Object.entries(patch.skills ?? {}).flatMap(([skill, s]) => ((s?.rank ?? 0) > 0 ? [skill] : [])).sort();
  const proficientSaves = (patch: ReturnType<typeof saved>) =>
    Object.entries(patch.savingThrows ?? {}).flatMap(([a, s]) => (s?.proficient ? [a] : []));

  it('a level 1 Wizard', () => {
    const patch = saved(wizard());
    expect(patch).toMatchObject({
      name: 'Testeuse',
      edition: '2024',
      spellRuleset: '2024',
      species: 'Humain',
      speciesRef: 'srd:2024:human',
      background: 'Sage',
      backgroundRef: 'srd:2024:sage',
      abilities: { strength: 8, dexterity: 13, constitution: 15, intelligence: 17, wisdom: 12, charisma: 10 },
      // d6 at its maximum + the Constitution modifier of 15 (+2).
      hpMax: 8,
      classes: [{ classId: 'wizard', level: 1, subclass: null, subclassRef: null }],
    });
    expect(trained(patch)).toEqual(['arcana', 'history', 'investigation', 'medicine']);
    expect(proficientSaves(patch)).toEqual(['intelligence', 'wisdom']);
    expect(patch.proficiencies).toEqual({ language: ['Common', 'Elvish', 'Draconic'], weapon: ['Simple weapons'], armor: [], tool: ['Calligrapher’s Supplies'] });
    expect(patch.features?.map((f) => [f.name, f.source])).toEqual([['Magic Initiate (wizard)', 'feat']]);
    expect(patch.features?.[0].description).not.toBe('');
  });

  it('the spells of the Wizard: cantrips known, the others prepared, through the class', () => {
    const spells: SpellBySlug[] = deriveSpells(ctx(wizard()));
    expect(spells).toEqual([
      { slug: 'fire-bolt', status: 'known', sourceClass: 'wizard' },
      { slug: 'light', status: 'known', sourceClass: 'wizard' },
      { slug: 'mage-hand', status: 'known', sourceClass: 'wizard' },
      { slug: 'magic-missile', status: 'prepared', sourceClass: 'wizard' },
      { slug: 'shield', status: 'prepared', sourceClass: 'wizard' },
      { slug: 'sleep', status: 'prepared', sourceClass: 'wizard' },
      { slug: 'detect-magic', status: 'prepared', sourceClass: 'wizard' },
    ]);
    expect(deriveSpells(ctx(fighter()))).toEqual([]);
  });

  it('a level 1 Fighter', () => {
    const patch = saved(fighter());
    expect(patch).toMatchObject({
      name: 'Testeur',
      // Point buy 15 12 14 8 10 8, +1 on Strength, Dexterity and Constitution (the Soldier's three).
      abilities: { strength: 16, dexterity: 13, constitution: 15, intelligence: 8, wisdom: 10, charisma: 8 },
      // d10 at its maximum + the Constitution modifier (+2).
      hpMax: 12,
      classes: [{ classId: 'fighter', level: 1 }],
    });
    expect(trained(patch)).toEqual(['acrobatics', 'athletics', 'intimidation', 'perception']);
    expect(proficientSaves(patch)).toEqual(['strength', 'constitution']);
    expect(patch.proficiencies).toEqual({ language: ['Common', 'Dwarvish', 'Orc'], weapon: ['Simple weapons', 'Martial weapons'], armor: ['Light armor', 'Medium armor', 'Heavy armor', 'Shields'], tool: ['Jeu de dés'] });
    expect(patch.features?.map((f) => [f.name, f.source])).toEqual([
      ['Savage Attacker', 'feat'],
      ['Defense', 'feat'],
    ]);
  });

  it('a Fighter of level 3 has the hit points of three levels and its subclass', () => {
    const c = chooseSubclass(setClassLevel(fighter(), 3), 'srd:2024:champion', 'Champion');
    // 10 + 2, then 2 x (6 + 2).
    expect(saved(c)).toMatchObject({ hpMax: 28, classes: [{ classId: 'fighter', level: 3, subclass: 'Champion', subclassRef: 'srd:2024:champion' }] });
  });

  it('is the same however many times it is worked out, and in French', () => {
    const c = wizard();
    expect(deriveCharacter(ctx(c), 'ft', 'fr')).toEqual(deriveCharacter(ctx(c), 'ft', 'fr'));
    expect(deriveCharacter(ctx(c), 'ft', 'fr').proficiencies.language).toBe('Commun, Elfique, Draconique');
  });

  it('writes the weapon and armor training of the class, in the language, and none for the 2014 character', () => {
    const fr = (c: GuidedChoices) => deriveCharacter(ctx(c), 'ft', 'fr').proficiencies;
    expect(fr(fighter())).toMatchObject({ weapon: 'Armes courantes, Armes de guerre', armor: 'Armures légères, Armures intermédiaires, Armures lourdes, Boucliers' });
    expect(fr(wizard())).toMatchObject({ weapon: 'Armes courantes', armor: '' });
    expect(classTraining('monk', 'en')).toEqual({ weapon: ['Simple weapons', 'Martial weapons that have the Light property'], armor: [] });
    expect(classTraining('rogue', 'fr').weapon[1]).toBe('Armes de guerre dotées de la propriété Finesse ou Légère');
    expect(classTraining('druid', 'en').armor).toEqual(['Light armor', 'Shields']);
    for (const id of ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'] as const) {
      for (const locale of ['en', 'fr'] as const) {
        const { weapon, armor } = classTraining(id, locale);
        expect([...weapon, ...armor].every((x) => x !== '' && !/[,;]/.test(x))).toBe(true);
      }
    }
    const old = deriveCharacter({ edition: '2014', choices: fighter(), lookup }, 'ft');
    expect(old.proficiencies).toMatchObject({ weapon: '', armor: '' });
  });

  it('leaves the 2014 character as it was: nothing of the class steps', () => {
    const before = deriveCharacter({ edition: '2014', choices: emptyChoices(), lookup }, 'ft');
    expect(before).toMatchObject({ abilities: { strength: '10' }, hpMax: '', features: [], proficiencies: { language: '', tool: '' } });
  });
});
