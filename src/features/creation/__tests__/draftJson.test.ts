import { emptyChoices, isPristine, type GuidedChoices } from '../choices';
import { DRAFT_VERSION, DraftReadError, parseChoices, serializeChoices } from '../draftJson';

const full = (): GuidedChoices => ({
  classes: [
    { key: 'class-1', classId: 'wizard', level: 3, subclass: { ref: 'custom:4', label: 'École test' } },
    { key: 'class-2', classId: 'fighter', level: 1, subclass: null },
  ],
  species: { ref: 'srd:2024:elf', optionRef: 'srd:2024:elf/drow', label: 'Elfe (Drow)' },
  background: { ref: null, label: 'Historique supprimé' },
  alignment: 'neutral-good',
  speciesSkill: 'perception',
  raceSkills: ['arcana', 'history'],
  classSkills: ['arcana', 'history'],
  classOptions: { 'divine-order': ['protector'], 'eldritch-invocations': ['armor-of-shadows', 'eldritch-mind'] },
  backgroundTool: 'Jeu de dés',
  languages: ['elvish', 'orc'],
  abilityMethod: 'pointBuy',
  abilityScores: { strength: 8, dexterity: 13, constitution: 14, intelligence: 15, wisdom: 12, charisma: 10 },
  boost: { mode: 'twoOne', plusTwo: 'intelligence', plusOne: 'constitution' },
  raceBonus: { wisdom: 1, strength: 1 },
  cantrips: ['fire-bolt', 'light'],
  spells: ['magic-missile'],
  equipment: { class: 'b', background: 'a' },
  weapons: ['dagger', 'longbow'],
  name: 'Testeuse « é » 🜁',
  appearance: '',
  personality: 'Ligne 1\nLigne 2',
  backstory: '',
});

const withoutKeys = (c: GuidedChoices) => ({ ...c, classes: c.classes.map(({ key: _, ...row }) => row) });

describe('stored choices', () => {
  it('come back as they were, the keys of the rows apart', () => {
    for (const choices of [full(), emptyChoices()]) {
      const back = parseChoices(DRAFT_VERSION, serializeChoices(choices));
      expect(withoutKeys(back)).toEqual(withoutKeys(choices));
    }
    expect(serializeChoices(full())).not.toContain('class-1');
  });

  it('give new keys to the rows: no two rows of the session share one', () => {
    const json = serializeChoices(full());
    const keys = [...parseChoices(1, json).classes, ...parseChoices(1, json).classes, ...emptyChoices().classes].map((row) => row.key);
    expect(new Set(keys).size).toBe(5);
  });

  it('a reload that starts the counter again does not collide either', () => {
    const json = serializeChoices(full());
    jest.isolateModules(() => {
      const draftJson = jest.requireActual<typeof import('../draftJson')>('../draftJson');
      const choices = jest.requireActual<typeof import('../choices')>('../choices');
      const rows = [...draftJson.parseChoices(1, json).classes, choices.emptyClass(), choices.emptyClass()];
      expect(new Set(rows.map((row) => row.key)).size).toBe(4);
    });
  });

  const reason = (version: number, json: string) => {
    try {
      parseChoices(version, json);
      return null;
    } catch (e) {
      if (e instanceof DraftReadError) return e.reason;
      throw e;
    }
  };

  it('tells another version from a damaged draft', () => {
    expect(reason(DRAFT_VERSION + 1, serializeChoices(full()))).toBe('version');
    expect(reason(0, 'x')).toBe('version');
    const json = serializeChoices(full());
    for (let i = 0; i < json.length; i += 7) expect(reason(1, json.slice(0, i))).toBe('damaged');
    for (const other of ['', 'null', '[]', '3', '"x"', '{}', '['.repeat(50_000)]) expect(reason(1, other)).toBe('damaged');
  });

  const cases: [string, (c: any) => void][] = [
    ['an unknown key', (c) => (c.extra = 1)],
    ['a missing key', (c) => delete c.backstory],
    ['an unknown species skill', (c) => (c.speciesSkill = 'juggling')],
    ['a species skill as a list', (c) => (c.speciesSkill = ['arcana'])],
    ['an unknown race skill', (c) => (c.raceSkills = ['juggling'])],
    ['a race skill listed twice', (c) => (c.raceSkills = ['arcana', 'arcana'])],
    ['an unknown class skill', (c) => (c.classSkills = ['arcana', 'juggling'])],
    ['a skill twice', (c) => (c.classSkills = ['arcana', 'arcana'])],
    ['skills as a text', (c) => (c.classSkills = 'arcana')],
    ['an unknown language', (c) => (c.languages = ['klingon'])],
    ['class options as a list', (c) => (c.classOptions = ['x'])],
    ['an option list as a text', (c) => (c.classOptions = { 'divine-order': 'protector' })],
    ['an empty slug', (c) => (c.spells = [''])],
    ['a slug as a number', (c) => (c.cantrips = [3])],
    ['an unknown method', (c) => (c.abilityMethod = 'dice')],
    ['a score of 0', (c) => (c.abilityScores.strength = 0)],
    ['a decimal score', (c) => (c.abilityScores.strength = 10.5)],
    ['a missing score', (c) => delete c.abilityScores.charisma],
    ['an unknown ability in the scores', (c) => (c.abilityScores.luck = 10)],
    ['an unknown boost mode', (c) => (c.boost.mode = 'fourOnes')],
    ['a boost on an unknown ability', (c) => (c.boost.plusTwo = 'luck')],
    ['a tool as a number', (c) => (c.backgroundTool = 3)],
    ['a number as text', (c) => (c.name = 3)],
    ['a null text', (c) => (c.personality = null)],
    ['an unknown alignment', (c) => (c.alignment = 'toString')],
    ['classes as an object', (c) => (c.classes = { length: 1 })],
    ['no class row', (c) => (c.classes = [])],
    ['a null class row', (c) => (c.classes = [null])],
    ['a key in a class row', (c) => (c.classes[0].key = 'class-1')],
    ['an unknown class', (c) => (c.classes[0].classId = 'constructor')],
    ['the same class twice', (c) => (c.classes[1].classId = 'wizard')],
    ['a level as text', (c) => (c.classes[0].level = '3')],
    ['a level of 0', (c) => (c.classes[0].level = 0)],
    ['a decimal level', (c) => (c.classes[0].level = 1.5)],
    ['more than 20 levels', (c) => (c.classes[0].level = 20)],
    ['a subclass without a class', (c) => (c.classes[0].classId = null)],
    ['a malformed ref', (c) => (c.species.ref = "custom:1' OR 1=1")],
    ['an option ref as a species', (c) => (c.species.ref = 'srd:2024:elf/drow')],
    ['a species ref as an option', (c) => (c.species.optionRef = 'srd:2024:elf')],
    ['the option of another species', (c) => (c.species.optionRef = 'srd:2024:gnome/forest-gnome')],
    ['an option without a species', (c) => (c.species.ref = null)],
    ['a choice without a ref nor a name', (c) => (c.background.label = ' ')],
    ['a choice as text', (c) => (c.background = 'srd:2024:sage')],
    ['an unknown package', (c) => (c.equipment.class = 'z')],
    ['a package as a number', (c) => (c.equipment.background = 1)],
    ['an upper-case package', (c) => (c.equipment.class = 'A')],
    ['equipment as a text', (c) => (c.equipment = 'a')],
    ['an unknown key in the equipment', (c) => (c.equipment.gold = 5)],
    ['a missing key in the equipment', (c) => delete c.equipment.background],
    ['an unknown key in a choice', (c) => (c.background.edition = '2024')],
  ];

  it.each(cases)('refuse %s', (_name, change) => {
    const raw = JSON.parse(serializeChoices(full()));
    change(raw);
    expect(reason(1, JSON.stringify(raw))).toBe('damaged');
  });

  it('never read a key from the prototype', () => {
    expect(reason(1, '{"__proto__":' + serializeChoices(full()) + '}')).toBe('damaged');
  });
});

describe('isPristine', () => {
  it('is true until something is chosen', () => {
    expect(isPristine(emptyChoices())).toBe(true);
    expect(isPristine({ ...emptyChoices(), name: '  ' })).toBe(true);
    const { classes, species, background, alignment, name, personality, languages, abilityMethod, boost, backgroundTool } = full();
    for (const change of [{ classes }, { species }, { background }, { alignment }, { name }, { personality }, { languages }, { abilityMethod }, { boost }, { backgroundTool }]) {
      expect(isPristine({ ...emptyChoices(), ...change })).toBe(false);
    }
  });
});

describe('drafts written before the class steps', () => {
  const oldJson = () => {
    const raw = JSON.parse(serializeChoices(full()));
    for (const key of ['speciesSkill', 'raceSkills', 'classSkills', 'classOptions', 'backgroundTool', 'languages', 'abilityMethod', 'abilityScores', 'boost', 'cantrips', 'spells', 'equipment']) delete raw[key];
    return JSON.stringify(raw);
  };

  it('are still read, the new choices empty', () => {
    const back = parseChoices(DRAFT_VERSION, oldJson());
    expect(back).toMatchObject({ name: 'Testeuse « é » 🜁', speciesSkill: null, raceSkills: [], classSkills: [], classOptions: {}, backgroundTool: '', languages: [], abilityMethod: null, boost: null, cantrips: [], spells: [], equipment: { class: null, background: null } });
    expect(back.abilityScores).toEqual(emptyChoices().abilityScores);
    expect(back.classes.map((r) => r.classId)).toEqual(['wizard', 'fighter']);
    expect(DRAFT_VERSION).toBe(1);
  });

  it('keep an unknown key refused', () => {
    expect(reasonOf(JSON.stringify({ ...JSON.parse(oldJson()), extra: 1 }))).toBe('damaged');
  });
});

function reasonOf(json: string) {
  try {
    parseChoices(DRAFT_VERSION, json);
    return null;
  } catch (e) {
    return e instanceof DraftReadError ? e.reason : 'other';
  }
}
