import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { CLASS_IDS, CLASS_SPELLCASTING, CLASS_HIT_DIE, isSkillId, maxSpellSlots, proficiencyBonus, SKILL_IDS } from '../../rules';
import {
  cardAbilities,
  loadSrdClass,
  loadSrdClassesIndex,
  loadSrdFeatRules,
  loadSrdFeatText,
  loadSrdSubclassesOf,
  SRD_CLASSES_VERSION,
  type ClassFeature,
  type SrdClass,
} from '../classes';
import { loadSrdOrigins, type LocalizedText } from '../origins';
import meta from '../srd-classes.meta.json';

const DATA = join(__dirname, '..');
const index = loadSrdClassesIndex();
const classes = CLASS_IDS.map((id) => loadSrdClass(id));

const featureOf = (c: SrdClass, id: string): ClassFeature => {
  const f = c.features.find((x) => x.id === id);
  if (!f) throw new Error(`${c.id}/${id} missing`);
  return f;
};

/** Every LocalizedText below a value, with its path. */
function* localized(value: unknown, path: string): Generator<[string, LocalizedText]> {
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) yield* localized(v, `${path}[${i}]`);
    return;
  }
  if (Object.keys(value).sort().join() === 'en,fr') {
    yield [path, value as LocalizedText];
    return;
  }
  for (const [k, v] of Object.entries(value)) yield* localized(v, `${path}.${k}`);
}

const lines = (text: string, start: string) => text.split('\n').filter((l) => l.startsWith(start));

describe('embedded SRD classes: files', () => {
  it('are the twelve classes, and nothing else', () => {
    expect(index.classes.map((c) => c.id)).toEqual([...CLASS_IDS]);
    expect(readdirSync(join(DATA, 'srd-classes')).sort()).toEqual(CLASS_IDS.map((id) => `${id}.json`).sort());
  });

  it('all carry the version of the metadata, which is the hash of their content', () => {
    const names = ['srd-classes.index.json', ...CLASS_IDS.map((id) => `srd-classes/${id}.json`), 'srd-feats.json'];
    const hash = createHash('sha256');
    for (const name of names) {
      const { version, ...body } = JSON.parse(readFileSync(join(DATA, name), 'utf8')) as { version: string };
      expect(version).toBe(SRD_CLASSES_VERSION);
      hash.update(`${name}\n${JSON.stringify(body)}\n`);
    }
    expect(SRD_CLASSES_VERSION).toBe(`5.2.1+${hash.digest('hex').slice(0, 12)}`);
  });

  it('match the counts of the metadata', () => {
    const sum = (f: (c: SrdClass) => number) => classes.reduce((n, c) => n + f(c), 0);
    expect(meta.counts).toEqual({
      classes: 12,
      levels: 240,
      features: sum((c) => c.features.length),
      featureOptions: sum((c) => c.features.reduce((n, f) => n + (f.options?.list.length ?? 0), 0)),
      optionLists: 2,
      listedOptions: 38,
      sidebars: 2,
      feats: 17,
      featsByCategory: { origin: 4, general: 2, 'fighting-style': 4, 'epic-boon': 7 },
    });
  });

  it('keep the index light: names and figures of the class files, no text', () => {
    for (const entry of index.classes) {
      const c = loadSrdClass(entry.id);
      expect(entry).toMatchObject({ name: c.name, hitDie: c.hitDie, savingThrows: c.savingThrows, subclasses: c.subclasses, subclassLevel: c.subclassLevel });
      expect(entry.features.map((f) => [f.id, f.name, f.levels])).toEqual(c.features.map((f) => [f.id, f.name, f.levels]));
      expect(entry.optionLists.map((l) => [l.id, l.options.length])).toEqual(c.optionLists.map((l) => [l.id, l.options.length]));
    }
    expect([...localized(index, '$')].filter(([, t]) => t.en.length > 120 || t.en.includes('\n'))).toEqual([]);
    expect(readFileSync(join(DATA, 'srd-classes.index.json')).length).toBeLessThan(40_000);
  });

  it('are only read when their loader is called', () => {
    jest.isolateModules(() => {
      const read: string[] = [];
      for (const id of CLASS_IDS) {
        const file = `../srd-classes/${id}.json`;
        jest.doMock(file, () => {
          read.push(id);
          return jest.requireActual(file);
        });
      }
      const fresh = jest.requireActual('../classes') as typeof import('../classes');
      expect(read).toEqual([]);
      fresh.loadSrdClassesIndex();
      expect(read).toEqual([]);
      fresh.loadSrdClass('monk');
      expect(read).toEqual(['monk']);
      for (const id of CLASS_IDS) jest.dontMock(`../srd-classes/${id}.json`);
    });
  });
});

describe.each(classes.map((c) => [c.id, c] as const))('class %s', (id, c) => {
  it('agrees with src/rules', () => {
    expect(c.hitDie).toBe(CLASS_HIT_DIE[id]);
    expect(c.spellcasting).toEqual(CLASS_SPELLCASTING[id]);
    expect(c.skills.from.every(isSkillId)).toBe(true);
    expect(new Set(c.savingThrows).size).toBe(2);
  });

  it('has 20 levels with the proficiency bonus and the slots of src/rules', () => {
    expect(c.levels.map((r) => r.level)).toEqual(Array.from({ length: 20 }, (_, k) => k + 1));
    for (const r of c.levels) {
      const max = maxSpellSlots([{ classId: id, level: r.level }], '2024');
      expect(r.proficiencyBonus).toBe(proficiencyBonus(r.level));
      expect(r.slots ?? [0, 0, 0, 0, 0, 0, 0, 0, 0]).toEqual(max.slots);
      expect(r.pact && { max: r.pact.slots, slotLevel: r.pact.slotLevel }).toEqual(max.pact);
      expect(Object.keys(r.values)).toEqual(c.columns.map((x) => x.id));
    }
  });

  it('ties every feature to the table and back', () => {
    const ids = c.features.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of c.features) {
      expect(f.level).toBe(f.levels[0]);
      expect(c.levels.filter((r) => r.features.some((x) => x.id === f.id)).map((r) => r.level)).toEqual(f.levels);
    }
    for (const r of c.levels) for (const x of r.features) expect(ids).toContain(x.id);
  });

  it('links its SRD subclass, whose features come at the levels of the table', () => {
    const [sub, ...others] = loadSrdSubclassesOf(c);
    expect(others).toEqual([]);
    expect(sub.classId).toBe(id);
    expect([...new Set(sub.features.map((f) => f.level))]).toEqual(c.subclassLevels);
    expect(c.subclassLevel).toBe(3);
    expect(featureOf(c, `${id}-subclass`).level).toBe(3);
  });

  it('has equipment packages, the last one being gold only', () => {
    expect(c.equipment.packages.map((p) => p.id)).toEqual(id === 'fighter' ? ['a', 'b', 'c'] : ['a', 'b']);
    const last = c.equipment.packages[c.equipment.packages.length - 1];
    expect(last.items).toEqual([]);
    for (const p of c.equipment.packages) {
      expect(p.gold).toBeGreaterThan(0);
      for (const i of p.items) expect(i.quantity).toBeGreaterThan(0);
    }
  });

  it('has the same shape in both languages and no reading accident', () => {
    const all = [...localized(c, id)];
    expect(all.length).toBeGreaterThan(30);
    for (const [path, t] of all) {
      for (const lang of ['en', 'fr'] as const) {
        expect([path, t[lang].trim()]).toEqual([path, t[lang]]);
        expect([path, t[lang]]).not.toEqual([path, '']);
        expect([path, /[­‐‑  �]| {2}|\n\n|\p{L}-\n|\p{Ll}\p{Lu}/u.exec(t[lang])]).toEqual([path, null]);
      }
      for (const start of ['', '• ', '| ']) expect([path, lines(t.fr, start).length]).toEqual([path, lines(t.en, start).length]);
      const widths = (text: string) => lines(text, '| ').map((l) => l.split(' | ').length);
      expect([path, widths(t.fr)]).toEqual([path, widths(t.en)]);
    }
  });
});

describe('Standard Array by Class', () => {
  const entry = (id: string) => loadSrdClassesIndex().classes.find((c) => c.id === id)!;

  it('names the abilities a class card advises, two at most except for the Paladin', () => {
    const line = (id: string) => {
      const { main, then } = cardAbilities(entry(id));
      return [main.abilities.join(main.mode === 'all' ? '+' : '/'), ...then].join(' > ');
    };
    expect(Object.fromEntries(CLASS_IDS.map((id) => [id, line(id)]))).toEqual({
      barbarian: 'strength > constitution',
      bard: 'charisma > dexterity',
      cleric: 'wisdom > strength',
      druid: 'wisdom > constitution',
      fighter: 'strength/dexterity > constitution',
      monk: 'dexterity+wisdom',
      paladin: 'strength > charisma > constitution',
      ranger: 'dexterity+wisdom',
      rogue: 'dexterity',
      sorcerer: 'charisma > constitution',
      warlock: 'charisma',
      wizard: 'intelligence',
    });
  });

  it('is a permutation of 15, 14, 13, 12, 10, 8 for every class', () => {
    for (const c of loadSrdClassesIndex().classes) expect(Object.values(c.standardArray).sort((a, b) => b - a)).toEqual([15, 14, 13, 12, 10, 8]);
  });
});

describe('values read from the PDFs', () => {
  const get = (id: (typeof CLASS_IDS)[number]) => loadSrdClass(id);

  it('reads saving throws, skills, proficiencies and primary abilities', () => {
    expect(classes.map((c) => c.savingThrows.map((a) => a.slice(0, 3)).join('/'))).toEqual([
      'str/con', 'dex/cha', 'wis/cha', 'int/wis', 'str/con', 'str/dex', 'wis/cha', 'str/dex', 'dex/int', 'con/cha', 'wis/cha', 'int/wis',
    ]);
    expect(classes.map((c) => c.skills.count)).toEqual([2, 3, 2, 2, 2, 2, 2, 3, 4, 2, 2, 2]);
    expect(get('bard').skills.from).toEqual(SKILL_IDS);
    expect(get('fighter').primaryAbility).toEqual({ abilities: ['strength', 'dexterity'], mode: 'any' });
    expect(get('monk').primaryAbility).toEqual({ abilities: ['dexterity', 'wisdom'], mode: 'all' });
    expect(get('rogue').weapons).toMatchObject({ simple: true, martial: 'limited', martialProperties: ['finesse', 'light'] });
    expect(get('sorcerer').armor.training).toEqual([]);
    expect(get('monk').tools).toMatchObject({ fixed: [], choice: { count: 1, from: ['artisans-tools', 'musical-instrument'] } });
  });

  it('reads the equipment, and "Shortsword" that the text layer cuts in two', () => {
    const [, b, c] = get('fighter').equipment.packages;
    expect(b.items.map((i) => `${i.quantity} ${i.name.en}`)).toEqual([
      '1 Studded Leather Armor', '1 Scimitar', '1 Shortsword', '1 Longbow', '20 Arrows', '1 Quiver', '1 Dungeoneer’s Pack',
    ]);
    expect([b.gold, c.gold]).toEqual([11, 155]);
    expect(get('fighter').equipment.text.en).toContain('Shortsword');
    expect(get('warlock').equipment.packages[0].items[3]).toMatchObject({ id: 'arcane-focus', detail: { en: 'orb', fr: 'orbe' } });
    expect(get('monk').equipment.packages[0].items[2]).toMatchObject({ choice: 'tool-proficiency' });
  });

  it('reads the multiclass traits', () => {
    expect(get('wizard').multiclass).toMatchObject({ weapons: null, armor: [], skill: null, tools: [], toolChoice: null });
    expect(get('rogue').multiclass).toMatchObject({ armor: ['light'], skill: 'class', tools: ['thieves-tools'] });
    expect(get('bard').multiclass).toMatchObject({ armor: ['light'], skill: 'any', toolChoice: { count: 1, from: ['musical-instrument'] } });
    expect(get('ranger').multiclass).toMatchObject({ weapons: 'martial', armor: ['light', 'medium', 'shield'], skill: 'class' });
  });

  it('reads the columns of each class', () => {
    const column = (id: (typeof CLASS_IDS)[number], key: string, levels: number[]) => levels.map((l) => get(id).levels[l - 1].values[key]);
    expect(column('barbarian', 'rages', [1, 3, 6, 12, 17, 20])).toEqual([2, 3, 4, 5, 6, 6]);
    expect(column('barbarian', 'rage-damage', [1, 9, 16])).toEqual([2, 3, 4]);
    expect(column('bard', 'bardic-die', [1, 5, 10, 15])).toEqual([6, 8, 10, 12]);
    expect(column('monk', 'unarmored-movement', [1, 2, 6, 10, 14, 18])).toEqual([null, 10, 15, 20, 25, 30]);
    expect(column('rogue', 'sneak-attack', [1, 11, 20])).toEqual(['1d6', '6d6', '10d6']);
    expect(column('sorcerer', 'sorcery-points', [1, 2, 20])).toEqual([null, 2, 20]);
    expect(get('wizard').levels.map((r) => r.preparedSpells)).toEqual([4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25]);
    expect(get('warlock').levels.map((r) => r.cantrips)).toEqual([2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
  });

  it('keeps repeated features, notes and homonyms apart', () => {
    expect(featureOf(get('fighter'), 'ability-score-improvement').levels).toEqual([4, 6, 8, 12, 14, 16]);
    expect(featureOf(get('warlock'), 'mystic-arcanum').levels).toEqual([11, 13, 15, 17]);
    expect(get('warlock').levels[12].features).toEqual([{ id: 'mystic-arcanum', note: { en: 'level 7 spell', fr: 'sort du 7e niveau' } }]);
    expect(featureOf(get('barbarian'), 'improved-brutal-strike').levels).toEqual([13]);
    expect(featureOf(get('barbarian'), 'improved-brutal-strike-17').levels).toEqual([17]);
    // The French table prints "Bond agressif" where the text says "Bond instinctif".
    expect(featureOf(get('barbarian'), 'instinctive-pounce')).toMatchObject({ levels: [7], name: { fr: 'Bond instinctif' } });
  });

  it('keeps tables in the texts', () => {
    expect(lines(featureOf(get('druid'), 'wild-shape').text.en, '| ')).toEqual([
      '| Druid Level | Known Forms | Max CR | Fly Speed', '| 2 | 4 | 1/4 | No', '| 4 | 6 | 1/2 | No', '| 8 | 8 | 1 | Yes',
    ]);
    const slots = featureOf(get('sorcerer'), 'font-of-magic').options?.list.find((o) => o.id === 'creating-spell-slots');
    expect(lines(slots?.text.fr ?? '', '| ')[0]).toBe('| Niveau d’emplacement de sort | Coût en points de Sorcellerie | Niveau d’Ensorceleur minimum');
  });

  it('gives the options of the features', () => {
    expect(featureOf(get('cleric'), 'divine-order').options).toMatchObject({ kind: 'choice', list: [{ id: 'protector' }, { id: 'thaumaturge' }] });
    expect(featureOf(get('rogue'), 'devious-strikes').options?.list.map((o) => [o.id, o.cost, o.name.fr])).toEqual([
      ['daze', '2d6', 'Hébéter'], ['knock-out', '6d6', 'Assommer'], ['obscure', '3d6', 'Aveugler'],
    ]);
    expect(featureOf(get('paladin'), 'fighting-style')).toMatchObject({ feat: { category: 'fighting-style' }, options: { kind: 'alternative', list: [{ id: 'blessed-warrior' }] } });
    // An option and its upgrade have the same id.
    for (const [c, base, up] of [['cleric', 'blessed-strikes', 'improved-blessed-strikes'], ['druid', 'elemental-fury', 'improved-elemental-fury'], ['monk', 'monks-focus', 'heightened-focus']] as const) {
      const ids = (id: string) => featureOf(get(c), id).options?.list.map((o) => o.id);
      expect(ids(up)).toEqual(ids(base));
    }
  });

  it('gives Metamagic and the Eldritch Invocations', () => {
    const [metamagic] = get('sorcerer').optionLists;
    expect(metamagic.options.map((o) => o.cost)).toEqual([1, 1, 1, 1, 2, 2, 1, 1, 1, 1]);
    expect(featureOf(get('sorcerer'), 'metamagic').optionList).toBe(metamagic.id);
    const [invocations] = get('warlock').optionLists;
    expect(invocations.options).toHaveLength(28);
    const ids = new Set(invocations.options.map((o) => o.id));
    for (const o of invocations.options) if (o.prerequisite?.option) expect(ids).toContain(o.prerequisite.option);
    expect(invocations.options.filter((o) => o.prerequisite === null).map((o) => o.id)).toEqual([
      'armor-of-shadows', 'eldritch-mind', 'pact-of-the-blade', 'pact-of-the-chain', 'pact-of-the-tome',
    ]);
    expect(invocations.options.filter((o) => o.repeatable).map((o) => o.id)).toEqual(['agonizing-blast', 'eldritch-spear', 'lessons-of-the-first-ones', 'repelling-blast']);
    expect(invocations.options.find((o) => o.id === 'devouring-blade')).toMatchObject({ name: { fr: 'Lame dévorante' }, prerequisite: { level: 12, option: 'thirsting-blade' } });
  });

  it('keeps the sidebars out of the paragraphs they float over', () => {
    expect(get('wizard').sidebars.map((s) => s.name.fr)).toEqual(['Étoffer et remplacer son grimoire']);
    expect(get('paladin').sidebars.map((s) => s.name.en)).toEqual(['Breaking Your Oath']);
    expect(featureOf(get('paladin'), 'channel-divinity').text.fr).toContain('octroient des effets supplémentaires de Conduit divin.');
    expect(featureOf(get('wizard'), 'arcane-recovery').text.fr).toContain('souhaitez récupérer. La somme des niveaux');
  });
});

describe('feats', () => {
  it('are the 17 feats of the SRD, in four categories', () => {
    const of = (category: string) => index.feats.filter((f) => f.category === category).map((f) => f.id);
    expect(of('origin')).toEqual(['alert', 'magic-initiate', 'savage-attacker', 'skilled']);
    expect(of('general')).toEqual(['ability-score-improvement', 'grappler']);
    expect(of('fighting-style')).toEqual(['archery', 'defense', 'great-weapon-fighting', 'two-weapon-fighting']);
    expect(of('epic-boon')).toHaveLength(7);
  });

  it('read the text of the Origin feats in srd-origins.json, without a copy', () => {
    const file = JSON.parse(readFileSync(join(DATA, 'srd-feats.json'), 'utf8')) as { texts: Record<string, LocalizedText> };
    const origin = index.feats.filter((f) => f.source === 'origins');
    expect(origin.map((f) => f.id)).toEqual(loadSrdOrigins().originFeats.map((f) => f.id));
    for (const f of origin) expect(file.texts[f.id]).toBeUndefined();
    expect(Object.keys(file.texts)).toEqual(index.feats.filter((f) => f.source === 'feats').map((f) => f.id));
    for (const f of index.feats) expect(loadSrdFeatText(f.id)?.fr).toBeTruthy();
    expect(loadSrdFeatText('unknown')).toBeNull();
  });

  it('have their prerequisites and say whether they are repeatable', () => {
    const feat = (id: string) => index.feats.find((f) => f.id === id);
    expect(feat('grappler')?.prerequisite).toMatchObject({ level: 4, abilities: { anyOf: ['strength', 'dexterity'], min: 13 }, feature: null });
    expect(feat('boon-of-spell-recall')?.prerequisite).toMatchObject({ level: 19, feature: 'spellcasting' });
    expect(feat('archery')?.prerequisite).toMatchObject({ level: null, feature: 'fighting-style' });
    expect(feat('alert')?.prerequisite).toBeNull();
    expect(index.feats.filter((f) => f.repeatable).map((f) => f.id)).toEqual(['magic-initiate', 'skilled', 'ability-score-improvement']);
    expect(loadSrdFeatRules().en.split('\n')).toHaveLength(5);
  });

  it('are the ones the classes recommend', () => {
    const ids = new Set(index.feats.map((f) => f.id));
    for (const c of classes) {
      const boon = featureOf(c, 'epic-boon').feat;
      expect(boon?.category).toBe('epic-boon');
      expect(ids).toContain(boon?.recommended);
    }
  });
});
