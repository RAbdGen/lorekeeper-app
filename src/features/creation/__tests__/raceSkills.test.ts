import type { CustomOrigin } from '../../../db/customOrigins';
import { getOriginCatalog, findSpecies, makeLookup } from '../../origins/catalog';
import { chooseBackground, chooseClass, chooseSpecies, chooseSpeciesOption, emptyChoices, type GuidedChoices } from '../choices';
import { acquiredSkills, originSkills, raceSkillSpec } from '../classData';
import { deriveCharacter } from '../derive';
import { DRAFT_VERSION, parseChoices, serializeChoices } from '../draftJson';
import { rewindDraft, type GuidedDraft } from '../drafts';
import { STEP_PLANS, visibleSteps, type StepContext } from '../plan';
import { reconcileChoices } from '../reconcile';
import { stepLogic, stepsWritten, type WrittenStepId } from '../steps';

const lookup = makeLookup(getOriginCatalog(), []);
const ctx = (choices: GuidedChoices, edition: '2014' | '2024' = '2014'): StepContext => ({ edition, choices, lookup });
const make = (...changes: ((c: GuidedChoices) => GuidedChoices)[]) => changes.reduce((c, change) => change(c), emptyChoices());
const reconciled = (c: GuidedChoices, edition: '2014' | '2024' = '2014') => reconcileChoices(ctx(c, edition));
const errors = (id: WrittenStepId, c: GuidedChoices, edition: '2014' | '2024' = '2014') => stepLogic(id).errors(ctx(c, edition));
const text = { t: ((key: string) => key) as never, locale: 'en' as const };
const trained = (c: GuidedChoices) =>
  Object.entries(deriveCharacter(ctx(c), 'ft').skills).flatMap(([skill, s]) => (s.rank > 0 ? [skill] : [])).sort();

const elf = (c: GuidedChoices) => chooseSpecies(c, 'srd:2014:elf', 'Elfe');
const halfOrc = (c: GuidedChoices) => chooseSpecies(c, 'srd:2014:half-orc', 'Demi-orc');
const halfElf = (c: GuidedChoices) => chooseSpecies(c, 'srd:2014:half-elf', 'Demi-elfe');
const dwarf = (c: GuidedChoices) => chooseSpecies(c, 'srd:2014:dwarf', 'Nain');
// Acolyte trains Insight and Religion.
const acolyte = (c: GuidedChoices) => chooseBackground(c, 'srd:2014:acolyte', 'Acolyte');
const wizard = (c: GuidedChoices) => chooseClass(c, 'wizard');
const ranger = (c: GuidedChoices) => chooseClass(c, 'ranger');
const barbarian = (c: GuidedChoices) => chooseClass(c, 'barbarian');
const picks = (c: GuidedChoices, raceSkills: GuidedChoices['raceSkills'], classSkills: GuidedChoices['classSkills'] = []): GuidedChoices => ({ ...c, raceSkills, classSkills });

describe('the skills of a 2014 race', () => {
  it('Elf and Half-Orc give theirs with no action; the Half-Elf picks two; the others nothing', () => {
    expect(raceSkillSpec(ctx(elf(emptyChoices())))).toEqual({ fixed: ['perception'], pick: 0 });
    expect(raceSkillSpec(ctx(halfOrc(emptyChoices())))).toEqual({ fixed: ['intimidation'], pick: 0 });
    expect(raceSkillSpec(ctx(halfElf(emptyChoices())))).toEqual({ fixed: [], pick: 2 });
    expect(raceSkillSpec(ctx(dwarf(emptyChoices())))).toEqual({ fixed: [], pick: 0 });
    expect(raceSkillSpec(ctx(emptyChoices()))).toEqual({ fixed: [], pick: 0 });
    expect(raceSkillSpec(ctx(chooseSpecies(emptyChoices(), 'custom:3', 'Autre')))).toEqual({ fixed: [], pick: 0 });
    // Not for a 2024 character, whose Elf has its own rule (`speciesSkillChoice`).
    expect(raceSkillSpec(ctx(elf(emptyChoices()), '2024'))).toEqual({ fixed: [], pick: 0 });
  });

  it('a custom background gives its skills like an SRD one', () => {
    const own: CustomOrigin = {
      id: 4, ref: 'custom:4', kind: 'background', classId: null, parentRef: null, edition: null, name: { fr: 'Passé', en: '' },
      description: { fr: '', en: '' }, features: [], skills: ['arcana', 'history'], spells: [], spellcasting: null, abilityBonuses: {}, createdAt: '', updatedAt: '',
    };
    const choices = make((c) => chooseBackground(c, 'custom:4', 'Passé'), wizard);
    const with4 = { ...ctx(choices), lookup: makeLookup(getOriginCatalog(), [own]) };
    expect(acquiredSkills(with4)).toEqual([{ source: 'background', skills: ['arcana', 'history'] }]);
    const { skills } = deriveCharacter(with4, 'ft');
    expect([skills.arcana.rank, skills.history.rank, skills.medicine.rank]).toEqual([1, 1, 0]);
  });

  it('are still the traits of the SRD 5.1 data', () => {
    for (const [id, trait] of [['elf', 'keen-senses'], ['half-orc', 'menacing'], ['half-elf', 'skill-versatility']]) {
      expect(findSpecies(getOriginCatalog(), `srd:2014:${id}`)?.traits.some((t) => t.id === trait)).toBe(true);
    }
  });

  it('count in the skills of the origin, and are trained on the character', () => {
    expect(originSkills(ctx(make(elf, acolyte)))).toEqual(['insight', 'religion', 'perception']);
    expect(acquiredSkills(ctx(make(elf, acolyte)))).toEqual([
      { source: 'background', skills: ['insight', 'religion'] },
      { source: 'race', skills: ['perception'] },
    ]);
    expect(trained(make(elf, acolyte, wizard))).toEqual(['insight', 'perception', 'religion']);
    expect(trained(make(halfOrc))).toEqual(['intimidation']);
    expect(trained(picks(make(halfElf, acolyte, wizard), ['stealth', 'arcana'], ['history', 'medicine']))).toEqual(
      ['arcana', 'history', 'insight', 'medicine', 'religion', 'stealth'],
    );
  });

  it('are shown in the recap', () => {
    const summary = (id: WrittenStepId, c: GuidedChoices) => stepLogic(id).summary(ctx(c), text);
    expect(summary('species', make(elf))).toBe('Elf · skill.perception');
    expect(summary('species', make(halfOrc))).toBe('Half-Orc · skill.intimidation');
    expect(summary('classChoices', picks(make(halfElf, wizard), ['stealth', 'arcana'], ['history']))).toBe('skill.stealth\nskill.arcana\nskill.history');
  });
});

describe('the Half-Elf picks two skills', () => {
  const half = make(halfElf, acolyte, wizard);

  it('asks for two different ones, on the class choices step, with the class skills', () => {
    const classSkills: GuidedChoices['classSkills'] = ['history', 'medicine'];
    expect(errors('classChoices', picks(half, [], classSkills))).toEqual(['raceSkillsIncomplete']);
    expect(errors('classChoices', picks(half, ['stealth'], classSkills))).toEqual(['raceSkillsIncomplete']);
    expect(errors('classChoices', picks(half, ['stealth', 'arcana'], classSkills))).toEqual([]);
    // The class skills are still asked on their own.
    expect(errors('classChoices', picks(half, ['stealth', 'arcana'], ['history']))).toEqual(['skillsIncomplete']);
    // The other races ask nothing of the kind.
    expect(errors('classChoices', picks(make(elf, acolyte, wizard), [], ['history', 'medicine']))).toEqual([]);
  });

  it('cannot take twice a skill of the background, of the race or of the class', () => {
    // Insight and Religion come from the Acolyte.
    expect(reconciled(picks(half, ['insight', 'stealth'])).raceSkills).toEqual(['stealth']);
    expect(errors('classChoices', picks(half, ['insight'], ['history', 'medicine']))).toContain('raceSkillsIncomplete');
    expect(reconciled(picks(half, ['stealth', 'stealth', 'arcana'])).raceSkills).toEqual(['stealth', 'arcana']);
    expect(reconciled(picks(half, ['stealth', 'arcana', 'athletics'])).raceSkills).toEqual(['stealth', 'arcana']);
    // A class skill that the race took is flagged, not removed.
    const clash = picks(half, ['arcana', 'stealth'], ['arcana', 'medicine']);
    expect(reconciled(clash).classSkills).toEqual(['arcana', 'medicine']);
    expect(errors('classChoices', clash)).toContain('skillOverlap');
  });

  it('are forgotten when the race changes, kept when it does not', () => {
    const chosen = picks(half, ['stealth', 'arcana']);
    expect(chooseSpecies(chosen, 'srd:2014:elf', 'Elfe').raceSkills).toEqual([]);
    expect(chooseSpecies(chosen, 'srd:2014:half-elf', 'Demi-elfe')).toBe(chosen);
    expect(chooseSpeciesOption(chosen, 'srd:2014:half-elf', 'srd:2014:half-elf/none', 'x').raceSkills).toEqual(['stealth', 'arcana']);
    expect(chooseSpeciesOption(chosen, 'srd:2014:elf', 'srd:2014:elf/high-elf', 'x').raceSkills).toEqual([]);
    // A stale pick of another race, or in 2024, goes at the next reconcile.
    expect(reconciled(picks(make(dwarf, wizard), ['stealth'])).raceSkills).toEqual([]);
    expect(reconciled(picks(make(halfElf, wizard), ['stealth']), '2024').raceSkills).toEqual([]);
  });

  it('stay flagged when the background changes under them: the step tells, nothing is lost silently', () => {
    const chosen = picks(make(halfElf, wizard), ['religion', 'stealth'], ['history', 'medicine']);
    expect(errors('classChoices', reconciled(chosen))).toEqual([]);
    const later = reconciled(acolyte(chosen));
    expect(later.raceSkills).toEqual(['stealth']);
    expect(errors('classChoices', later)).toEqual(['raceSkillsIncomplete']);
  });

  it('and the Elf or Half-Orc skill stops the class from taking it again', () => {
    expect(errors('classChoices', picks(make(elf, wizard), [], ['arcana', 'history']))).toEqual([]);
    expect(errors('classChoices', { ...make(elf, ranger), classSkills: ['perception', 'stealth', 'survival'] })).toEqual(['skillOverlap']);
    expect(errors('classChoices', { ...make(halfOrc, barbarian), classSkills: ['intimidation', 'athletics'] })).toEqual(['skillOverlap']);
  });
});

describe('the order of the steps', () => {
  const indexOf = (edition: '2014' | '2024', id: string) => STEP_PLANS[edition].findIndex((s) => s.id === id);

  it('has the origin before the class skills, in both editions', () => {
    for (const edition of ['2014', '2024'] as const) {
      for (const before of ['species', 'background', 'class', 'subclass']) expect(indexOf(edition, before)).toBeLessThan(indexOf(edition, 'classChoices'));
      expect(indexOf(edition, 'classChoices')).toBeLessThan(indexOf(edition, 'spells'));
      expect(indexOf(edition, 'classChoices')).toBeLessThan(indexOf(edition, 'abilities'));
    }
    expect(indexOf('2014', 'species')).toBeLessThan(indexOf('2014', 'class'));
  });
});

describe('a draft written in the old order', () => {
  it('is read as it was, with no race skills', () => {
    const { raceSkills: _, ...old } = JSON.parse(serializeChoices(picks(make(halfElf), ['stealth', 'arcana']))) as Record<string, unknown>;
    expect(parseChoices(DRAFT_VERSION, JSON.stringify(old)).raceSkills).toEqual([]);
    const back = parseChoices(DRAFT_VERSION, serializeChoices(picks(make(halfElf), ['stealth', 'arcana'])));
    expect(back.raceSkills).toEqual(['stealth', 'arcana']);
    // The shape did not need a new version: the older drafts are read, as for the racial increases.
    expect(DRAFT_VERSION).toBe(1);
  });

  const draft = (edition: '2014' | '2024', step: string, choices: GuidedChoices): GuidedDraft => ({ id: 1, edition, step, choices, updatedAt: '' });
  const resumes = (d: GuidedDraft) => {
    const rewound = rewindDraft(d);
    return visibleSteps(ctx(rewound.choices, d.edition), stepsWritten(d.edition)).includes(rewound.step as never) ? rewound.step : null;
  };

  it('resumes at the first step it never did, on a step that exists', () => {
    // 2014, old order: race, class, class choices, then the abilities, the background last.
    const old2014 = { ...make(halfElf, wizard), classSkills: ['history', 'medicine'] as GuidedChoices['classSkills'] };
    expect(resumes(draft('2014', 'classChoices', old2014))).toBe('background');
    expect(resumes(draft('2014', 'abilities', old2014))).toBe('background');
    expect(resumes(draft('2014', 'raceBonuses', old2014))).toBe('background');
    // The background is there, the Half-Elf skills are not: the step that asks them.
    expect(resumes(draft('2014', 'abilities', acolyte(old2014)))).toBe('classChoices');
    // Done, but the racial increases now come before the abilities: the step that asks them.
    expect(resumes(draft('2014', 'abilities', picks(acolyte(old2014), ['stealth', 'arcana'], ['history', 'medicine'])))).toBe('raceBonuses');
    // 2024, old order: class, class choices, subclass, background, species.
    const old2024 = { ...chooseClass(emptyChoices(), 'fighter'), classSkills: ['acrobatics', 'perception'] as GuidedChoices['classSkills'] };
    expect(resumes(draft('2024', 'classChoices', old2024))).toBe('background');
    // The recap, an unknown step and a draft not ahead of anything stay where they are.
    expect(rewindDraft(draft('2024', 'recap', old2024)).step).toBe('recap');
    expect(rewindDraft(draft('2024', 'gone', old2024)).step).toBe('gone');
    expect(rewindDraft(draft('2024', 'class', emptyChoices())).step).toBe('class');
  });
});
