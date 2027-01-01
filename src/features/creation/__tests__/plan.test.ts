import { catalogs } from '../../../i18n/catalogs';
import { getOriginCatalog, makeLookup } from '../../origins/catalog';
import { emptyChoices, emptyClass, type GuidedChoices, type SpeciesChoice } from '../choices';
import { STEP_IDS, STEP_PLANS, resumeStep, visibleSteps, type StepContext, type StepId } from '../plan';
import { stepLogic, stepsWritten, type WrittenStepId } from '../steps';
import { bonusEquation } from '../classData';

const lookup = makeLookup(getOriginCatalog(), []);
const ctx = (edition: '2024' | '2014', choices: Partial<GuidedChoices> = {}): StepContext => ({
  edition,
  choices: { ...emptyChoices(), ...choices },
  lookup,
});
const all = new Set<StepId>(STEP_IDS);
const written = stepsWritten('2024');
const written2014 = stepsWritten('2014');
const row = (classId: GuidedChoices['classes'][number]['classId'], level = 1) => ({ ...emptyClass(), classId, level });
const species = (ref: string | null, optionRef: string | null = null): SpeciesChoice => ({ ref, optionRef, label: 'Nom' });

describe('plans', () => {
  it('follow the order of each edition', () => {
    expect(STEP_PLANS['2024'].map((s) => s.id)).toEqual([
      'class', 'subclass', 'background', 'featAndTool', 'species', 'classChoices', 'languages', 'equipment', 'attacks', 'boosts', 'abilities',
      'alignment', 'spells', 'identity', 'recap',
    ]);
    expect(STEP_PLANS['2014'].map((s) => s.id)).toEqual([
      'species', 'class', 'subclass', 'background', 'classChoices', 'raceBonuses', 'abilities', 'languagesAndTools', 'equipment', 'attacks',
      'spells', 'persona', 'recap',
    ]);
  });

  it('show only the steps that have a screen', () => {
    // No class yet: the class is asked first; equipment needs a class and a background, so it does not show yet.
    expect(visibleSteps(ctx('2024'), written)).toEqual(['class', 'background', 'species', 'languages', 'abilities', 'alignment', 'identity', 'recap']);
    // 2014: no step of 2024 leaks into it (feat and tool, languages, equipment, boosts); languagesAndTools and equipment have no 2014 data yet.
    expect(visibleSteps(ctx('2014'), written2014)).toEqual(['species', 'class', 'background', 'abilities', 'persona', 'recap']);
    expect(visibleSteps(ctx('2014', { classes: [row('wizard')], species: species('srd:2014:half-elf') }), written2014)).toEqual([
      'species', 'class', 'background', 'classChoices', 'raceBonuses', 'abilities', 'attacks', 'spells', 'persona', 'recap',
    ]);
    expect(visibleSteps(ctx('2014', { classes: [row('cleric')], species: species('srd:2014:dwarf', 'srd:2014:dwarf/hill-dwarf') }), written2014)).toEqual([
      'species', 'class', 'subclass', 'background', 'classChoices', 'raceBonuses', 'abilities', 'attacks', 'spells', 'persona', 'recap',
    ]);
    // A fighter casts nothing at level 1.
    expect(visibleSteps(ctx('2014', { classes: [row('fighter')] }), written2014)).not.toContain('spells');
  });

  it('have a title for every step, in both languages', () => {
    for (const { creation } of [catalogs.fr, catalogs.en]) {
      expect(Object.keys(creation.step).sort()).toEqual([...STEP_IDS].sort());
    }
  });
});

describe('skipped steps', () => {
  const asked = (id: StepId, c: StepContext) => visibleSteps(c, all).includes(id);

  it('class choices: once there is a class', () => {
    expect(asked('classChoices', ctx('2024'))).toBe(false);
    expect(asked('classChoices', ctx('2024', { classes: [row('fighter')] }))).toBe(true);
  });

  it('subclass: at the level of the class and the edition', () => {
    const at = (edition: '2024' | '2014', classId: 'cleric' | 'wizard' | 'fighter', level: number) =>
      asked('subclass', ctx(edition, { classes: [row(classId, level)] }));
    expect([at('2024', 'cleric', 1), at('2024', 'cleric', 2), at('2024', 'cleric', 3)]).toEqual([false, false, true]);
    expect([at('2014', 'cleric', 1), at('2014', 'wizard', 1), at('2014', 'wizard', 2), at('2014', 'fighter', 2), at('2014', 'fighter', 3)]).toEqual(
      [true, false, true, false, true],
    );
    expect(asked('subclass', ctx('2014'))).toBe(false);
    expect(asked('subclass', ctx('2014', { classes: [row('fighter', 1), row('cleric', 1)] }))).toBe(true);
  });

  it('spells: only for who casts some at that level', () => {
    const at = (edition: '2024' | '2014', classId: 'wizard' | 'fighter' | 'paladin' | 'warlock', level = 1) =>
      asked('spells', ctx(edition, { classes: [row(classId, level)] }));
    expect([at('2024', 'wizard'), at('2024', 'fighter', 20), at('2024', 'paladin'), at('2024', 'warlock')]).toEqual([true, false, true, true]);
    expect([at('2014', 'wizard'), at('2014', 'paladin'), at('2014', 'paladin', 2), at('2014', 'warlock')]).toEqual([true, false, true, true]);
    expect(asked('spells', ctx('2024'))).toBe(false);
  });

  it('feat and bonuses (2024): what the background gives', () => {
    for (const id of ['featAndTool', 'boosts'] as const) {
      expect(asked(id, ctx('2024'))).toBe(false);
      expect(asked(id, ctx('2024', { background: { ref: 'srd:2024:sage', label: '' } }))).toBe(true);
      // Nothing to spread in a 2014 background, nothing known of the user's own options.
      expect(asked(id, ctx('2024', { background: { ref: 'srd:2014:acolyte', label: '' } }))).toBe(false);
      expect(asked(id, ctx('2024', { background: { ref: 'custom:3', label: '' } }))).toBe(true);
      expect(asked(id, ctx('2024', { background: { ref: null, label: 'X' } }))).toBe(true);
    }
  });

  it('race bonuses (2014): what the race gives', () => {
    const has = (c: SpeciesChoice | null) => asked('raceBonuses', ctx('2014', { species: c }));
    expect(has(null)).toBe(false);
    expect(has(species('srd:2014:elf'))).toBe(true);
    expect(has(species('srd:2024:elf'))).toBe(false);
    expect(has(species('srd:2024:elf', 'srd:2024:elf/drow'))).toBe(false);
    expect(has(species('srd:2024:elf', 'custom:9'))).toBe(true);
    expect(has(species('custom:3'))).toBe(true);
    expect(has(species(null))).toBe(true);
  });

  it('never change what they are asked about', () => {
    const c = ctx('2014', { species: species('srd:2014:elf'), classes: [row('cleric')] });
    const before = JSON.stringify(c.choices);
    expect(visibleSteps(c, all)).toEqual(visibleSteps(c, all));
    expect(JSON.stringify(c.choices)).toBe(before);
  });
});

describe('resumeStep', () => {
  it('is the step of the draft when it is still asked', () => {
    expect(resumeStep(ctx('2024'), written, 'alignment')).toBe('alignment');
  });

  it('is the closest one before, else the first one', () => {
    expect(resumeStep(ctx('2024'), written, 'boosts')).toBe('languages');
    expect(resumeStep(ctx('2024'), written, 'class')).toBe('class');
    expect(resumeStep(ctx('2014'), written2014, 'spells')).toBe('abilities');
    for (const unknown of ['', 'gone', 'toString']) expect(resumeStep(ctx('2014'), written2014, unknown)).toBe('species');
    // A step of the other edition.
    expect(resumeStep(ctx('2014'), written2014, 'identity')).toBe('species');
  });
});

describe('step logic', () => {
  const errors = (id: WrittenStepId, c: StepContext) => stepLogic(id).errors(c);
  const text = { t: ((key: string) => key) as never, locale: 'fr' as const };
  const summary = (id: WrittenStepId, c: StepContext) => stepLogic(id).summary(c, text);

  it('species', () => {
    expect(errors('species', ctx('2024'))).toEqual(['speciesRequired']);
    expect(errors('species', ctx('2014'))).toEqual(['raceRequired']);
    expect(errors('species', ctx('2024', { species: species('srd:2024:elf') }))).toEqual(['optionRequired', 'speciesSkillRequired']);
    // The elf and the human also pick a skill (Keen Senses, Skillful).
    expect(errors('species', ctx('2024', { species: species('srd:2024:elf', 'srd:2024:elf/drow') }))).toEqual(['speciesSkillRequired']);
    expect(errors('species', ctx('2024', { species: species('srd:2024:elf', 'srd:2024:elf/drow'), speciesSkill: 'survival' }))).toEqual([]);
    expect(errors('species', ctx('2024', { species: species('srd:2024:elf', 'custom:2'), speciesSkill: 'survival' }))).toEqual([]);
    expect(errors('species', ctx('2024', { species: species('srd:2024:human') }))).toEqual(['speciesSkillRequired']);
    expect(errors('species', ctx('2024', { species: species('srd:2024:human'), speciesSkill: 'arcana' }))).toEqual([]);
    expect(errors('species', ctx('2024', { species: species('srd:2024:dwarf') }))).toEqual([]);
    expect(errors('species', ctx('2014', { species: species('srd:2014:elf', 'srd:2014:elf/high-elf') }))).toEqual([]);
    expect(errors('species', ctx('2024', { species: species('custom:1') }))).toEqual([]);
    expect(errors('species', ctx('2024', { species: species(null) }))).toEqual([]);
    expect(summary('species', ctx('2024'))).toBeNull();
    expect(summary('species', ctx('2024', { species: species('srd:2024:elf', 'srd:2024:elf/drow') }))).toBe('Elfe (Drow)');
    expect(summary('species', ctx('2024', { species: species(null) }))).toBe('Nom');
  });

  it('background', () => {
    expect(errors('background', ctx('2024'))).toEqual(['backgroundRequired']);
    const chosen = ctx('2024', { background: { ref: 'srd:2024:sage', label: 'Sage' } });
    expect(errors('background', chosen)).toEqual([]);
    expect(summary('background', chosen)).toBe('Sage');
    expect(summary('background', ctx('2024'))).toBeNull();
  });

  it('alignment, name', () => {
    expect(errors('alignment', ctx('2024'))).toEqual([]);
    expect(summary('alignment', ctx('2024'))).toBeNull();
    for (const id of ['identity', 'persona'] as const) {
      expect(errors(id, ctx('2014', { name: '  ' }))).toEqual(['nameRequired']);
      expect(errors(id, ctx('2014', { name: 'Testeur' }))).toEqual([]);
    }
    expect(summary('persona', ctx('2014', { name: ' Testeur ', alignment: 'neutral' }))).toBe('Testeur · alignment.neutral');
    expect(summary('persona', ctx('2014'))).toBeNull();
  });
});

describe('bonusEquation', () => {
  it('shows base, bonus and total, and nothing without a bonus or a score', () => {
    expect(bonusEquation(14, 2)).toBe('14 + 2 = 16');
    expect(bonusEquation(14, 0)).toBeNull();
    expect(bonusEquation(null, 2)).toBeNull();
  });
});
