import type { Character, CharacterFeature } from '../../../db/characters';
import type { CustomOrigin } from '../../../db/customOrigins';
import { getOriginCatalog, makeLookup } from '../../origins';
import { setCustomClasses } from '../../../rules/customClasses';
import type { CustomClass } from '../../../db/customClasses';
import { customClassInput } from '../../../test-utils/backupFixture';
import { CLASS_IDS } from '../../../rules/classes';
import { DEFAULT_ABILITY_SCORES } from '../../../rules/abilities';
import { featureLimit, limitedFeatureKeys } from '../../../rules/featureLimits';
import { toggleMetamagic } from '../../play/logic';
import { autoFeatures, limitedFeatures, metamagicChoices, metamagicCost, metamagicOf, resourcePowers } from '../autoFeatures';

const custom = (id: number, kind: CustomOrigin['kind'], extra: Partial<CustomOrigin> = {}): CustomOrigin => ({
  id, ref: `custom:${id}`, kind, classId: null, parentRef: null, edition: null,
  name: { fr: `Option ${id}`, en: '' }, description: { fr: '', en: '' }, skills: [], spells: [], spellcasting: null, abilityBonuses: {}, createdAt: '', updatedAt: '',
  features: [3, 6].map((level) => ({ id: `f${level}`, level, name: { fr: `Don ${level}`, en: '' }, description: { fr: 'Texte.', en: '' } })),
  ...extra,
});
const lookup = makeLookup(getOriginCatalog(), [custom(1, 'subclass', { classId: 'monk' }), custom(2, 'species')]);

type Row = { classId: Character['classes'][number]['classId']; level: number; subclassRef?: string; subclass?: string };
const sheet = (classes: Row[], extra: Partial<Character> = {}) => ({
  edition: '2024' as const, abilities: DEFAULT_ABILITY_SCORES, species: '', speciesRef: null, speciesOptionRef: null, features: [] as CharacterFeature[], metamagic: [] as string[],
  ...extra,
  level: classes.reduce((sum, c) => sum + c.level, 0),
  classes: classes.map((c, id) => ({ id, subclass: null, subclassRef: null, hitDiceUsed: 0, spellSaveDcOverride: null, spellAttackOverride: null, ...c })),
});
const own = (name: string, extra: Partial<CharacterFeature> = {}): CharacterFeature => ({
  id: 7, name, description: 'À moi.', source: 'class', maxUses: null, usesSpent: 0, recovery: null, pinned: false, cost: null, bonus: null, ...extra,
});
const keys = (character: ReturnType<typeof sheet>) => autoFeatures(character, lookup, 'fr').flatMap((g) => g.features.map((f) => f.key));

it('follows the level of each class', () => {
  expect(keys(sheet([{ classId: 'monk', level: 1 }]))).toEqual(['class:monk#martial-arts', 'class:monk#unarmored-defense']);
  expect(keys(sheet([{ classId: 'monk', level: 2 }]))).toContain('class:monk#monks-focus');
  const both = keys(sheet([{ classId: 'monk', level: 1 }, { classId: 'barbarian', level: 2 }]));
  expect(both).toContain('class:barbarian#reckless-attack');
  expect(both).not.toContain('class:monk#monks-focus');
  expect(both.some((k) => k.endsWith('-subclass'))).toBe(false);
});

it('gives the subclass features at the level of the class, SRD and custom', () => {
  const srd = 'srd:2024:warrior-of-the-open-hand';
  expect(keys(sheet([{ classId: 'monk', level: 3, subclassRef: srd }]))).toContain(`${srd}#open-hand-technique`);
  expect(keys(sheet([{ classId: 'monk', level: 3, subclassRef: srd }]))).not.toContain(`${srd}#wholeness-of-body`);
  const mine = sheet([{ classId: 'monk', level: 5, subclassRef: 'custom:1' }, { classId: 'bard', level: 5 }]);
  expect(keys(mine).filter((k) => k.startsWith('custom:'))).toEqual(['custom:1#f3']);
  expect(autoFeatures(mine, lookup, 'fr').find((g) => g.key === 'class:monk/subclass')?.title).toBe('Option 1');
});

describe('a class of the user', () => {
  const cls: CustomClass = { ...customClassInput(), id: 3, classId: 'custom-3', createdAt: '', updatedAt: '' };
  beforeEach(() => setCustomClasses([cls]));
  afterEach(() => setCustomClasses([]));

  it.each(['2024', '2014'] as const)('gives its features at its level, with its subclass and an SRD class (%s)', (edition) => {
    const path = makeLookup(getOriginCatalog(), [custom(4, 'subclass', { classId: 'custom-3' })]);
    const character = sheet([{ classId: 'custom-3', level: 4, subclassRef: 'custom:4' }, { classId: 'monk', level: 1 }], { edition });
    const groups = autoFeatures(character, path, 'en');
    expect(groups.slice(0, 2).map((g) => [g.key, g.title, g.features.map((f) => f.key)])).toEqual([
      ['class:custom-3', 'Classe test', ['class:custom-3#f1']],
      ['class:custom-3/subclass', 'Option 4', ['custom:4#f3']],
    ]);
    expect(groups[0].features[0]).toMatchObject({ name: 'Capacité 1', level: 1, text: 'Texte.', custom: true });
    expect(keys(sheet([{ classId: 'custom-3', level: 5 }]))).toEqual(['class:custom-3#f1', 'class:custom-3#f5']);
  });

  it('pays for its features and those of its subclass with its own points, while it has some', () => {
    const resource = { name: { fr: 'Élan', en: '' }, amount: 1, perLevel: true, level: 1, recovery: 'long_rest' } as const;
    const paid = (id: string) => ({ id, level: 1, name: { fr: `Coup ${id}`, en: '' }, description: { fr: '', en: '' }, cost: { resource: 'own', amount: 2 } as const });
    const path = makeLookup(getOriginCatalog(), [custom(4, 'subclass', { classId: 'custom-3', features: [paid('s')] })]);
    const character = { ...sheet([{ classId: 'custom-3', level: 1, subclassRef: 'custom:4' }]), features: [], metamagic: [] };
    const powers = () => resourcePowers(character as never, path, 'fr').map((p) => [p.key, p.resource, p.cost]);
    setCustomClasses([{ ...cls, features: [paid('c')], resource }]);
    expect(powers()).toEqual([['class:custom-3#c', 'custom-3', 2], ['custom:4#s', 'custom-3', 2]]);
    setCustomClasses([{ ...cls, features: [paid('c')] }]);
    expect(powers()).toEqual([]);
  });

  it('that no longer exists gives nothing', () => {
    expect(keys(sheet([{ classId: 'custom-9', level: 5 }]))).toEqual([]);
  });
});

it('gives the traits of the species, custom ones at the level of the character', () => {
  const elf = keys(sheet([{ classId: 'bard', level: 1 }], { edition: '2014', speciesRef: 'srd:2014:elf', speciesOptionRef: 'srd:2014:elf/high-elf' }));
  expect(elf).toContain('srd:2014:elf#trance');
  expect(elf).not.toContain('srd:2014:elf#age');
  expect(elf.some((k) => k.startsWith('srd:2014:elf/high-elf#'))).toBe(true);
  expect(keys(sheet([{ classId: 'bard', level: 2 }, { classId: 'monk', level: 4 }], { speciesRef: 'custom:2' })).filter((k) => k.startsWith('custom:'))).toHaveLength(2);
});

it('reads the 2014 classes, without the lines that only say to choose a subclass', () => {
  const monk = keys(sheet([{ classId: 'monk', level: 3 }], { edition: '2014' }));
  expect(monk).toEqual(expect.arrayContaining(['class:monk#ki', 'class:monk#deflect-missiles']));
  expect(monk).not.toContain('class:monk#monastic-tradition');
  const others = (['barbarian', 'bard', 'druid', 'fighter', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'] as const).map((classId) => ({ classId, level: 3 }));
  expect(keys(sheet(others, { edition: '2014' })).some((k) => /path|college|circle|archetype|origin|patron|tradition$/.test(k))).toBe(false);
});

it('leaves out what the sheet already has, in either language', () => {
  const character = sheet([{ classId: 'monk', level: 1 }], { features: [own('ARTS martiaux'), own('Unarmored Defense')] });
  expect(keys(character)).toEqual([]);
});

describe('limited features', () => {
  const limitOf = (edition: '2024' | '2014', key: string, level: number, abilities = DEFAULT_ABILITY_SCORES) => {
    const [owner] = key.split('#');
    const classId = owner.startsWith('class:') ? owner.slice(6) : 'bard';
    return featureLimit({ edition, level, abilities, classes: [{ classId, level, subclassRef: owner }], speciesRef: owner, speciesOptionRef: owner }, key);
  };

  it('all exist in the data, and say how they come back in their text', () => {
    const file = getOriginCatalog().file;
    for (const edition of ['2024', '2014'] as const) {
      const classes = CLASS_IDS.map((classId, id) => ({ classId, level: 20, id }));
      const everything = [
        ...autoFeatures(sheet(classes, { edition }), lookup, 'en'),
        ...file.subclasses.filter((s) => s.edition === edition).flatMap((s) => autoFeatures(sheet([{ classId: s.classId, level: 20, subclassRef: `srd:${edition}:${s.id}` }], { edition }), lookup, 'en')),
        ...file.species.filter((s) => s.edition === edition).flatMap((s) =>
          [null, ...s.options.map((o) => `srd:${edition}:${s.id}/${o.id}`)].flatMap((speciesOptionRef) =>
            autoFeatures(sheet([{ classId: 'bard', level: 20 }], { edition, speciesRef: `srd:${edition}:${s.id}`, speciesOptionRef }), lookup, 'en'),
          ),
        ),
      ].flatMap((g) => g.features);
      for (const key of limitedFeatureKeys(edition)) {
        const found = everything.find((f) => f.key === key);
        expect([key, (found?.limits?.maxUses ?? 0) > 0]).toEqual([key, true]);
        expect([key, /rest/i.test(found?.text ?? '')]).toEqual([key, true]);
      }
    }
  });

  it('follow the level, the abilities and the proficiency bonus', () => {
    const uses = (edition: '2024' | '2014', key: string, levels: number[], abilities = DEFAULT_ABILITY_SCORES) => levels.map((l) => limitOf(edition, key, l, abilities)?.maxUses ?? 0);
    expect(uses('2024', 'class:fighter#second-wind', [1, 3, 4, 9, 10, 20])).toEqual([2, 2, 3, 3, 4, 4]);
    expect(uses('2014', 'class:fighter#second-wind', [1, 20])).toEqual([1, 1]);
    expect(uses('2014', 'class:fighter#action-surge', [2, 16, 17])).toEqual([1, 1, 2]);
    expect(uses('2024', 'class:fighter#indomitable', [9, 13, 17])).toEqual([1, 2, 3]);
    expect(uses('2024', 'class:ranger#favored-enemy', [1, 5, 9, 13, 17])).toEqual([2, 3, 4, 5, 6]);
    expect(uses('2014', 'class:warlock#mystic-arcanum', [11, 13, 15, 17])).toEqual([1, 2, 3, 4]);
    expect(uses('2024', 'srd:2024:dwarf#stonecunning', [1, 5, 17])).toEqual([2, 3, 6]);
    expect(uses('2014', 'srd:2014:tiefling#infernal-legacy', [2, 3, 5])).toEqual([0, 1, 2]);
    const charming = { ...DEFAULT_ABILITY_SCORES, charisma: 18 };
    expect(uses('2014', 'class:bard#bardic-inspiration', [1], charming)).toEqual([4]);
    expect(uses('2014', 'class:bard#bardic-inspiration', [1], { ...charming, charisma: 8 })).toEqual([1]);
    expect(uses('2014', 'class:paladin#divine-sense', [1], charming)).toEqual([5]);
    expect([4, 5].map((l) => limitOf('2014', 'class:bard#bardic-inspiration', l)?.recovery)).toEqual(['long_rest', 'short_rest']);
  });

  it('stay when the sheet has a note of the same name, unless that one counts its uses', () => {
    const fighter = (features: CharacterFeature[]) => limitedFeatures(sheet([{ classId: 'fighter', level: 1 }], { features }), lookup, 'fr').map((f) => f.key);
    expect(fighter([])).toEqual(['class:fighter#second-wind']);
    expect(fighter([own('Second souffle')])).toEqual(['class:fighter#second-wind']);
    expect(fighter([own('Second souffle', { maxUses: 1 })])).toEqual([]);
  });
});

describe('powers', () => {
  const costs = (character: ReturnType<typeof sheet>) => resourcePowers(character, lookup, 'fr').map((p) => [p.name, p.cost]);

  it('lists what the monk can pay for at its level', () => {
    expect(costs(sheet([{ classId: 'monk', level: 1 }]))).toEqual([]);
    expect(costs(sheet([{ classId: 'monk', level: 2 }]))).toEqual([['Déluge de coups', 1], ['Patience défensive', 1], ['Porté par le vent', 1]]);
    const high = resourcePowers(sheet([{ classId: 'monk', level: 20, subclassRef: 'srd:2024:warrior-of-the-open-hand' }]), lookup, 'fr');
    expect(high).toHaveLength(8);
    expect(high.every((p) => p.text.length > 40)).toBe(true);
    expect(high[0].text.split('\n')).toHaveLength(2);
  });

  it.each(['fr', 'en'] as const)('knows the 2014 ones (%s)', (locale) => {
    const ki = (level: number) =>
      resourcePowers(sheet([{ classId: 'monk', level, subclassRef: 'srd:2014:way-of-the-open-hand' }], { edition: '2014' }), lookup, locale);
    expect(ki(2).map((p) => p.cost)).toEqual([1, 1, 1]);
    expect(ki(2).every((p) => p.text.length > 40 && !p.text.startsWith(p.name))).toBe(true);
    expect(ki(20)).toHaveLength(8);
  });

  it.each(['fr', 'en'] as const)('lists the effects of Channel Divinity (%s)', (locale) => {
    const of = (edition: '2014' | '2024', classId: 'cleric' | 'paladin', level: number, subclass: string) =>
      resourcePowers(sheet([{ classId, level, subclassRef: `srd:${edition}:${subclass}` }], { edition }), lookup, locale);
    const names = (powers: ReturnType<typeof of>) => powers.map((p) => p.name);
    const fr = locale === 'fr';
    const cleric14 = of('2014', 'cleric', 2, 'life-domain');
    expect(names(cleric14)).toEqual(fr ? ['Renvoi des morts-vivants', 'Survivance'] : ['Turn Undead', 'Preserve Life']);
    // Its second paragraph as well.
    expect(cleric14[0].text.split('\n')).toHaveLength(2);
    expect(of('2014', 'cleric', 1, 'life-domain')).toEqual([]);
    expect(names(of('2024', 'cleric', 3, 'life-domain'))).toEqual(
      fr ? ['Étincelle divine', 'Renvoi des morts-vivants', 'Survivance'] : ['Divine Spark', 'Turn Undead', 'Preserve Life'],
    );
    const paladin14 = of('2014', 'paladin', 3, 'oath-of-devotion');
    expect(names(paladin14)).toEqual(fr ? ['Arme sacrée', 'Renvoi des impies'] : ['Sacred Weapon', 'Turn the Unholy']);
    expect(paladin14.map((p) => p.text.split('\n').length)).toEqual([2, 2]);
    expect(of('2024', 'paladin', 9, 'oath-of-devotion')).toHaveLength(3);
    expect([...cleric14, ...paladin14].every((p) => p.cost === 1 && p.resource.endsWith('channel_divinity'))).toBe(true);
  });

  it('adds the features of a custom subclass that cost points, unless the sheet has its own with a cost', () => {
    const strike = {
      id: 'f1', level: 3, name: { fr: 'Frappe test', en: '' }, description: { fr: 'Texte.', en: '' }, maxUses: 2, recovery: 'short_rest' as const,
      cost: { resource: 'sorcery_points' as const, amount: 2 },
    };
    const mine = makeLookup(getOriginCatalog(), [custom(5, 'subclass', { classId: 'sorcerer', features: [strike] })]);
    const at = (level: number, features: CharacterFeature[] = []) => sheet([{ classId: 'sorcerer', level, subclassRef: 'custom:5' }], { features });
    // Not a Metamagic option: it stands on its own.
    expect(resourcePowers(at(3), mine, 'fr')).toEqual([
      { key: 'custom:5#f1', resource: 'sorcery_points', name: 'Frappe test', cost: 2, text: 'Texte.', custom: true },
    ]);
    expect(resourcePowers(at(2), mine, 'fr')).toEqual([]);
    expect(resourcePowers(at(3, [own('Frappe test')]), mine, 'fr')).toHaveLength(1);
    const typed = own('Frappe test', { cost: { resource: 'sorcery_points', amount: 1 } });
    expect(resourcePowers(at(3, [typed]), mine, 'fr').map((p) => p.key)).toEqual(['own:7']);
    const [group] = autoFeatures(at(3), mine, 'fr').slice(-1);
    expect(group.features[0].limits).toEqual({ maxUses: 2, recovery: 'short_rest', cost: strike.cost });
  });

  it('adds the features of the sheet that cost points', () => {
    const character = sheet([{ classId: 'sorcerer', level: 3 }], { features: [own('Sort jumeau', { cost: { resource: 'sorcery_points', amount: 1 } }), own('Note')] });
    expect(resourcePowers(character, lookup, 'fr')).toEqual([
      { key: 'own:7', resource: 'sorcery_points', name: 'Sort jumeau', cost: 1, text: 'À moi.', custom: true, metamagic: { combines: false } },
    ]);
  });

  it('gives Metamagic to a Sorcerer of the level that has it', () => {
    const of = (level: number, extra: Partial<Character> = {}) => metamagicOf(sheet([{ classId: 'sorcerer', level }], extra), 'fr');
    expect(of(1)).toBeNull();
    expect(of(2, { edition: '2014' })).toBeNull();
    expect(metamagicOf(sheet([{ classId: 'wizard', level: 9 }], { metamagic: ['subtle-spell'] }), 'fr')).toBeNull();
    expect([2, 10, 17].map((level) => of(level)?.allowed)).toEqual([2, 4, 6]);
    expect([3, 10, 17].map((level) => of(level, { edition: '2014' })?.allowed)).toEqual([2, 3, 4]);
    expect([6, 7].map((level) => of(level)?.perSpell)).toEqual([1, 2]);
    expect(costs(sheet([{ classId: 'sorcerer', level: 3 }], { metamagic: ['quickened-spell', 'twinned-spell'] }))).toEqual([['Sort accéléré', 2], ['Sort jumeau', 1]]);
  });

  it('shows once an option also typed on the sheet, and prices the 2014 Twinned Spell by the spell', () => {
    const typed = own('Sort Accéléré', { cost: { resource: 'sorcery_points', amount: 2 } });
    const known = metamagicOf(sheet([{ classId: 'sorcerer', level: 3 }], { edition: '2014', features: [typed], metamagic: ['quickened-spell', 'twinned-spell', 'seeking-spell'] }), 'fr')!.known;
    expect(known.map((p) => [p.name, p.cost, p.custom])).toEqual([['Sort jumeau', null, false], ['Sort Accéléré', 2, true]]);
    expect([0, 1, 3].map((level) => metamagicCost(known[0], level))).toEqual([1, 1, 3]);
  });

  it('allows one option per spell, and the ones that combine', () => {
    const { options } = metamagicChoices('2024', 3, 'en')!;
    const [subtle, quickened, empowered] = ['subtle-spell', 'quickened-spell', 'empowered-spell'].map((id) => options.find((o) => o.id === id)!.power);
    expect(toggleMetamagic([subtle], quickened, 1)).toEqual([quickened]);
    expect(toggleMetamagic([subtle], quickened, 2)).toEqual([subtle, quickened]);
    expect(toggleMetamagic([subtle], empowered, 1)).toEqual([subtle, empowered]);
    expect(toggleMetamagic([empowered], quickened, 1)).toEqual([empowered, quickened]);
    expect(toggleMetamagic([subtle, empowered], subtle, 1)).toEqual([empowered]);
  });
});
