import type { CustomOrigin } from '../../../db/customOrigins';
import { validateDraft } from '../../characters/form';
import { getOriginCatalog, makeLookup } from '../../origins/catalog';
import { chooseBackground, chooseSpecies, chooseSpeciesOption, emptyChoices, emptyClass, type GuidedChoices } from '../choices';
import { deriveCharacter, dropMissingChoices } from '../derive';
import type { StepContext } from '../plan';

const origin = (id: number, over: Partial<CustomOrigin>): CustomOrigin => ({
  id,
  ref: `custom:${id}`,
  kind: 'species',
  classId: null,
  parentRef: null,
  edition: null,
  name: { fr: `Option ${id}`, en: '' },
  description: { fr: '', en: '' },
  features: [],
  skills: [],
  spells: [],
  spellcasting: null,
  abilityBonuses: {},
  createdAt: '',
  updatedAt: '',
  ...over,
});

const lookup = makeLookup(getOriginCatalog(), [origin(1, {}), origin(2, { kind: 'background' })]);
const ctx = (choices: GuidedChoices, edition: '2024' | '2014' = '2024'): StepContext => ({ edition, choices, lookup });
const trained = (c: StepContext) =>
  Object.entries(deriveCharacter(c, 'ft').skills).flatMap(([skill, s]) => (s.rank > 0 ? [skill] : [])).sort();

describe('deriveCharacter', () => {
  it('gives the same character however many times it runs, and changes nothing', () => {
    let choices = chooseSpeciesOption(emptyChoices(), 'srd:2024:elf', 'srd:2024:elf/wood-elf', 'Elfe (Elfe sylvestre)');
    choices = { ...chooseBackground(choices, 'srd:2024:sage', 'Sage'), name: 'Testeuse', alignment: 'neutral' };
    const before = JSON.stringify(choices);
    const first = deriveCharacter(ctx(choices), 'ft');
    expect(deriveCharacter(ctx(choices), 'ft')).toEqual(first);
    expect(JSON.stringify(choices)).toBe(before);
    expect(first).toMatchObject({
      name: 'Testeuse',
      edition: '2024',
      spellRuleset: '2024',
      alignment: 'neutral',
      species: 'Elfe (Elfe sylvestre)',
      speciesRef: 'srd:2024:elf',
      speciesOptionRef: 'srd:2024:elf/wood-elf',
      background: 'Sage',
      backgroundRef: 'srd:2024:sage',
      originals: { species: null, background: null, subclasses: {} },
      speed: '35',
    });
    expect(trained(ctx(choices))).toEqual(['arcana', 'history']);
  });

  it('leaves no trace of a choice that was changed: any path to the same choices gives the same character', () => {
    const start = emptyChoices();
    let wander = chooseSpecies(start, 'srd:2024:dwarf', 'Nain');
    wander = chooseBackground(wander, 'srd:2024:soldier', 'Soldat');
    wander = chooseSpeciesOption(wander, 'srd:2024:elf', 'srd:2024:elf/wood-elf', 'Elfe');
    wander = chooseBackground(wander, 'srd:2024:sage', 'Sage');
    wander = chooseSpecies(wander, 'srd:2024:human', 'Humain');
    const direct = chooseBackground(chooseSpecies(start, 'srd:2024:human', 'Humain'), 'srd:2024:sage', 'Sage');
    expect(wander).toEqual(direct);
    expect(deriveCharacter(ctx(wander), 'ft')).toEqual(deriveCharacter(ctx(direct), 'ft'));
    expect(trained(ctx(wander))).toEqual(['arcana', 'history']);
    expect(deriveCharacter(ctx(wander), 'ft').speed).toBe('30');
  });

  it('choosing the same species again keeps its option, another one forgets it', () => {
    const elf = chooseSpeciesOption(emptyChoices(), 'srd:2024:elf', 'srd:2024:elf/drow', 'Elfe (Drow)');
    expect(chooseSpecies(elf, 'srd:2024:elf', 'Elfe')).toBe(elf);
    expect(chooseSpecies(elf, 'srd:2024:human', 'Humain').species).toEqual({ ref: 'srd:2024:human', optionRef: null, label: 'Humain' });
  });

  it('follows the edition and the unit', () => {
    const choices = chooseSpecies(emptyChoices(), 'srd:2014:dwarf', 'Nain');
    expect(deriveCharacter(ctx(choices, '2014'), 'm')).toMatchObject({ edition: '2014', spellRuleset: '2014', speed: '7.5' });
    expect(deriveCharacter(ctx(emptyChoices(), '2014'), 'ft').speed).toBe('30');
  });

  it('says what is still missing until the steps of the rules exist, then makes a sheet', () => {
    const choices = { ...chooseSpecies(emptyChoices(), 'srd:2024:human', 'Humain'), name: 'Testeur' };
    const result = validateDraft(deriveCharacter(ctx(choices), 'ft'), 'ft');
    expect(result.ok ? [] : Object.keys(result.errors).sort()).toEqual(['classes.0.classId', 'hpMax']);
    const withClass = { ...choices, classes: [{ ...emptyClass(), classId: 'fighter' as const }] };
    expect(validateDraft({ ...deriveCharacter(ctx(withClass), 'ft'), hpMax: '12' }, 'ft').ok).toBe(true);
  });

  it('keeps as original the name left alone by a deleted option', () => {
    const choices: GuidedChoices = { ...emptyChoices(), species: { ref: null, optionRef: null, label: 'Peuple parti' } };
    expect(deriveCharacter(ctx(choices), 'ft')).toMatchObject({
      species: 'Peuple parti',
      speciesRef: null,
      originals: { species: 'Peuple parti', background: null },
    });
  });
});

describe('dropMissingChoices', () => {
  const choices: GuidedChoices = {
    ...emptyChoices(),
    classes: [{ ...emptyClass(), classId: 'wizard', level: 3, subclass: { ref: 'custom:3', label: 'École test' } }],
    species: { ref: 'custom:1', optionRef: 'custom:4', label: 'Peuple test (Lignée)' },
    background: { ref: 'custom:2', label: 'Historique test' },
    name: 'Testeur',
  };

  it('changes nothing when every option is there, or newer than the list', () => {
    expect(dropMissingChoices(ctx(choices), new Set([1, 2, 3, 4]))).toBe(choices);
    expect(dropMissingChoices(ctx(choices), new Set(), { newest: 0 })).toBe(choices);
    const srd = chooseSpecies(emptyChoices(), 'srd:2024:human', 'Humain');
    expect(dropMissingChoices(ctx(srd), new Set())).toBe(srd);
  });

  it('keeps the name of what was deleted, and the rest as it is', () => {
    const next = dropMissingChoices(ctx(choices), new Set([1, 3, 4]));
    expect(next.background).toEqual({ ref: null, label: 'Historique test' });
    expect(next).toEqual({ ...choices, background: next.background });

    const bare = dropMissingChoices(ctx(choices), new Set());
    expect(bare).toEqual({
      ...choices,
      species: { ref: null, optionRef: null, label: 'Peuple test (Lignée)' },
      background: { ref: null, label: 'Historique test' },
      classes: [{ ...choices.classes[0], subclass: { ref: null, label: 'École test' } }],
    });
    // Converges: nothing left to drop.
    expect(dropMissingChoices(ctx(bare), new Set())).toBe(bare);
  });

  it('frees the species of a deleted option of it', () => {
    expect(dropMissingChoices(ctx(choices), new Set([1, 2, 3])).species).toEqual({ ref: null, optionRef: null, label: 'Peuple test (Lignée)' });
  });

  it('takes the name the deletion kept, and asks again when there is none at all', () => {
    expect(dropMissingChoices(ctx(choices), new Set([1, 3, 4]), { label: () => 'Nouveau nom' }).background?.label).toBe('Nouveau nom');
    const nameless = { ...choices, background: { ref: 'custom:2', label: '' } };
    expect(dropMissingChoices(ctx(nameless), new Set([1, 3, 4])).background).toBeNull();
  });
});

