import { loadSrdClass } from '../../data/classes';
import { loadSrd51Class } from '../../data/classes51';
import { loadSrdOrigins, type LocalizedText } from '../../data/origins';
import index from '../../data/srd-classes.index.json';
import spells24 from '../../data/srd-spells.json';
import spells14 from '../../data/srd51-spells.json';
import { DEFAULT_ABILITY_SCORES } from '../abilities';
import { attackBonuses, criticalFormula, type BonusSource, type BonusTarget } from '../attackBonuses';
import { CLASS_IDS } from '../classes';
import { formatFormula, parseBonus, rollD20, rollFormula } from '../dice';
import { bonusFormula, DEFAULT_BONUS, isFeatureBonus, parseFeatureBonus } from '../featureBonus';
import { weaponBuild, weaponsOf } from '../weapons';

const scores = { ...DEFAULT_ABILITY_SCORES, strength: 16, dexterity: 14, wisdom: 16, charisma: 18, intelligence: 12 };
type Edition = BonusSource['edition'];
const BOTH = ['2024', '2014'] as const;

const source = (edition: Edition, classes: [string, number, string?][], extra: Partial<BonusSource> & { features?: string[]; spells?: Record<string, Edition> } = {}): BonusSource => ({
  edition,
  level: Math.max(1, classes.reduce((sum, c) => sum + c[1], 0)),
  classes: classes.map(([classId, level, sub]) => ({ classId, level, subclassRef: sub ? `srd:${edition}:${sub}` : null })),
  scores,
  speciesRef: null,
  speciesOptionRef: null,
  has: (name) => (extra.features ?? []).some((f) => f === name.en || f === name.fr),
  spell: (slug) => extra.spells?.[slug] ?? null,
  ...extra,
});
const target = (id: string | null, edition: Edition = '2024'): BonusTarget => {
  const weapon = weaponsOf(edition).find((w) => w.id === id) ?? null;
  if (!weapon) return { weapon: null, ability: undefined, dice: { count: 1, sides: 8 } };
  const build = weaponBuild(weapon, scores);
  return { weapon, ability: build.ability, dice: build.dice };
};
const beast: BonusTarget = { weapon: null, ability: undefined, dice: null, beast: 'melee' };
const show = (f: { terms: never[] } | object | undefined) => (f ? formatFormula(f as never) : undefined);
const mine = (s: BonusSource, t: BonusTarget) => attackBonuses(s, t).bonuses.filter((b) => b.mine);
const ids = (s: BonusSource, t: BonusTarget) => mine(s, t).map((b) => b.id);
const one = (id: string, s: BonusSource, t: BonusTarget) => attackBonuses(s, t).bonuses.find((b) => b.id === id);
const damages = (id: string, edition: Edition, classId: string, levels: number[], t: BonusTarget, sub?: string) =>
  levels.map((level) => show(one(id, source(edition, [[classId, level, sub]]), t)?.damage));

it('uses the names of the SRD, in both languages', () => {
  const official = new Set<string>();
  const add = (n: LocalizedText) => official.add(`${n.en.replace(/'/g, '’')}|${n.fr.replace(/'/g, '’')}`);
  const inText = (text: LocalizedText, name: LocalizedText) => text.en.includes(`${name.en}. `) && text.fr.includes(`${name.fr}. `);
  const origins = loadSrdOrigins();
  const texts: LocalizedText[] = [];
  for (const load of [loadSrdClass, loadSrd51Class]) {
    for (const id of CLASS_IDS) {
      const c = load(id);
      for (const f of c.features) {
        add(f.name);
        f.options?.list.forEach((o) => add(o.name));
      }
      for (const l of c.optionLists) l.options.forEach((o) => add(o.name));
    }
  }
  for (const s of origins.subclasses) for (const f of s.features) { add(f.name); texts.push(f.text); }
  for (const s of origins.species) { s.traits.forEach((x) => add(x.name)); s.options.forEach((o) => add(o.name)); }
  for (const f of (index as unknown as { feats: { name: LocalizedText }[] }).feats) add(f.name);
  for (const file of [spells24, spells14] as unknown as { spells: { translations: Record<'en' | 'fr', { name: string }> }[] }[]) {
    for (const { translations } of file.spells) {
      const halves = [translations.en.name.split('/'), translations.fr.name.split('/')];
      add({ en: translations.en.name, fr: translations.fr.name });
      halves[0].forEach((en, i) => halves[1][i] && add({ en, fr: halves[1][i][0].toUpperCase() + halves[1][i].slice(1) }));
    }
  }
  // Ours: two hands, and the extra attack of a Light weapon.
  const ours = new Set(['two_hands', 'off_hand']);
  const subs = (edition: Edition) => origins.subclasses.filter((s) => s.edition === edition);
  const everySpell = ['hex', 'hunters-mark', 'bestow-curse', 'divine-favor', 'true-strike', 'conjure-minor-elementals', 'bless', 'magic-weapon', 'enlarge-reduce', 'divine-smite', 'searing-smite', 'shining-smite'];
  const seen = new Set<string>();
  for (const edition of BOTH) {
    for (const sub of subs(edition)) {
      for (const id of [null, 'dagger', 'longsword', 'longbow', 'greatsword']) {
        for (const speciesOptionRef of ['srd:2024:goliath/fire-giant', 'srd:2024:goliath/frost-giant']) {
          const s = source(edition, [[sub.classId, 20, sub.id]], {
            speciesRef: 'srd:2014:half-orc', speciesOptionRef, has: (n) => n.en !== 'Potent Spellcasting' && n.en !== 'Horde Breaker' && n.en !== 'Two-Weapon Fighting',
            spells: { ...Object.fromEntries(everySpell.map((x) => [x, '2024' as const])), 'branding-smite': '2014' },
          });
          const { bonuses, strikes } = attackBonuses(s, target(id, edition));
          for (const { id: bonusId, name } of [...bonuses, ...strikes]) {
            seen.add(bonusId);
            if (ours.has(bonusId)) continue;
            const ok = official.has(`${name.en}|${name.fr}`) || texts.some((x) => inText(x, name));
            expect([bonusId, name.fr, ok]).toEqual([bonusId, name.fr, true]);
          }
        }
      }
    }
  }
  expect(seen.size).toBeGreaterThan(45);
});

describe('by class', () => {
  it('Rogue and Barbarian grow with their level', () => {
    for (const edition of BOTH) {
      expect(damages('sneak_attack', edition, 'rogue', [1, 2, 3, 5, 20], target('dagger', edition))).toEqual(['1d6', '1d6', '2d6', '3d6', '10d6']);
      expect(damages('sneak_attack', edition, 'rogue', [3], target('mace', edition))).toEqual([undefined]);
      expect(damages('rage', edition, 'barbarian', [1, 9, 16], target('greataxe', edition))).toEqual(['2', '3', '4']);
      expect(damages('rage', edition, 'barbarian', [1], target('longbow', edition))).toEqual([undefined]);
    }
    expect(damages('frenzy', '2024', 'barbarian', [2, 3, 9, 16], target('greataxe'), 'path-of-the-berserker')).toEqual([undefined, '2d6', '3d6', '4d6']);
    expect(damages('brutal_strike', '2024', 'barbarian', [8, 9, 17], target('greataxe'))).toEqual([undefined, '1d10', '2d10']);
    const brutal = (level: number) => show(one('brutal_critical', source('2014', [['barbarian', level]]), target('greataxe', '2014'))?.critical);
    expect([8, 9, 13, 17].map(brutal)).toEqual([undefined, '1d12', '2d12', '3d12']);
  });

  it('Cleric, Druid, Paladin and Ranger', () => {
    expect(damages('divine_strike', '2024', 'cleric', [6, 7, 14], target('mace'))).toEqual([undefined, '1d8', '2d8']);
    expect(damages('divine_strike', '2014', 'cleric', [7, 8, 14], target('mace', '2014'), 'life-domain')).toEqual([undefined, '1d8', '2d8']);
    expect(ids(source('2024', [['cleric', 7]], { features: ['Incantation puissante'] }), target('mace'))).not.toContain('divine_strike');
    expect(damages('primal_strike', '2024', 'druid', [6, 7, 15], beast)).toEqual([undefined, '1d8', '2d8']);
    for (const edition of BOTH) {
      expect(ids(source(edition, [['paladin', 11, 'oath-of-devotion']]), target('longsword', edition))).toEqual(expect.arrayContaining(['radiant_strikes', 'sacred_weapon']));
      expect(show(one('sacred_weapon', source(edition, [['paladin', 3, 'oath-of-devotion']]), target('longsword', edition))?.attack)).toBe('4');
      expect(ids(source(edition, [['ranger', 3, 'hunter']]), target('longbow', edition))).toContain('colossus_slayer');
      expect(ids(source(edition, [['ranger', 3, 'hunter']], { features: ['Briseur de hordes'] }), target('longbow', edition))).not.toContain('colossus_slayer');
    }
    expect(ids(source('2014', [['ranger', 20]]), target('longbow', '2014'))).toEqual(expect.arrayContaining(['foe_slayer_attack', 'foe_slayer_damage']));
  });

  it('Monk: its die replaces a smaller one of a Monk weapon', () => {
    const die = (edition: Edition, level: number, id: string | null) => one('martial_arts', source(edition, [['monk', level]]), target(id, edition))?.dice?.sides;
    expect([die('2024', 1, 'dagger'), die('2014', 1, 'dagger'), die('2014', 5, 'dagger'), die('2024', 17, 'spear')]).toEqual([6, undefined, 6, 12]);
    expect([die('2024', 17, 'longsword'), die('2024', 17, 'scimitar'), die('2014', 17, 'scimitar'), die('2014', 17, 'shortsword')]).toEqual([undefined, 12, undefined, 10]);
  });

  it('Champion: Critical Hits from 19, then 18', () => {
    for (const edition of BOTH) {
      expect([2, 3, 14, 15].map((l) => attackBonuses(source(edition, [['fighter', l, 'champion']]), target('longsword', edition)).criticalFrom)).toEqual([20, 19, 19, 18]);
    }
  });

  it('Fighting Styles: of the sheet, else under the others for a class that has one', () => {
    const fighter = (features: string[]) => source('2014', [['fighter', 1]], { features });
    expect(one('archery', fighter(['Archerie']), target('longbow', '2014'))).toMatchObject({ mine: true, mode: 'always' });
    expect(one('archery', fighter([]), target('longbow', '2014'))).toMatchObject({ mine: false, mode: 'lasting' });
    expect(one('archery', source('2014', [['wizard', 1]]), target('longbow', '2014'))).toBeUndefined();
    expect(ids(fighter(['Duel']), target('longsword', '2014'))).toContain('dueling');
    expect(ids(fighter(['Duel']), target('greatsword', '2014'))).not.toContain('dueling');
    expect(one('great_weapon', fighter(['Armes à deux mains']), target('greatsword', '2014'))?.lowDice).toBe('reroll');
    expect(show(one('off_hand', fighter([]), target('dagger', '2014'))?.damage)).toBe('−3');
    expect(ids(fighter(['Combat à deux armes']), target('dagger', '2014'))).not.toContain('off_hand');
    expect(one('two_hands', fighter([]), target('longsword', '2014'))?.dice).toEqual({ count: 1, sides: 10 });
  });

  it('Warlock, Sorcerer and Wizard: a modifier on an attack that may be a spell', () => {
    const blast = target(null);
    expect(show(one('agonizing_blast', source('2024', [['warlock', 2]], { features: ['Agonizing Blast'] }), blast)?.damage)).toBe('4');
    expect(one('agonizing_blast', source('2024', [['warlock', 2]]), target('dagger'))).toBeUndefined();
    expect(ids(source('2024', [['sorcerer', 6, 'draconic-sorcery']]), blast)).toContain('elemental_affinity');
    expect(ids(source('2014', [['wizard', 10, 'school-of-evocation']]), blast)).toContain('empowered_evocation');
  });
});

describe('spells', () => {
  const ranger = (spells: Record<string, Edition>, level = 2, edition: Edition = '2024') => source(edition, [['ranger', level]], { spells });

  it('of the character are its own, those of an ally are under the others', () => {
    expect(mine(ranger({ hex: '2024', 'hunters-mark': '2024', 'divine-favor': '2024' }), target('longbow')).map((b) => [b.id, show(b.damage), b.type])).toEqual([
      ['hex', '1d6', 'necrotic'], ['hunters-mark', '1d6', 'force'], ['divine-favor', '1d4', 'radiant'],
    ]);
    expect(show(one('hunters-mark', ranger({ 'hunters-mark': '2024' }, 20), target('longbow'))?.damage)).toBe('1d10');
    expect(one('hunters-mark', ranger({ 'hunters-mark': '2014' }, 20, '2014'), target('longbow', '2014'))).toMatchObject({ type: null, damage: { terms: [{ sides: 6 }] } });
    expect(one('hex', ranger({}), target('longbow'))).toBeUndefined();
    expect(one('bless', ranger({}), target('longbow'))).toMatchObject({ mine: false });
    expect(one('bless', ranger({ bless: '2024' }), target('longbow'))).toMatchObject({ mine: true });
    expect(ids(ranger({}), target('longbow'))).toEqual([]);
  });

  it('paid with a slot, from the level and for the type the SRD gives', () => {
    const strikes = (s: BonusSource, t: BonusTarget) =>
      attackBonuses(s, t).strikes.map((x) => [x.id, x.minLevel, show(x.damage(x.minLevel, false)), show(x.damage(5, true)), x.pactOnly]);
    expect(strikes(source('2014', [['paladin', 2]], { spells: { 'branding-smite': '2014' } }), target('longsword', '2014'))).toEqual([
      ['divine-smite', 1, '2d8', '6d8', false], ['branding-smite', 2, '2d6', '5d6', false],
    ]);
    expect(strikes(source('2024', [['paladin', 5]], { spells: { 'searing-smite': '2024', 'shining-smite': '2024' } }), target('longsword'))).toEqual([
      ['divine-smite', 1, '2d8', '7d8', false], ['searing-smite', 1, '1d6', '5d6', false], ['shining-smite', 2, '2d6', '5d6', false],
    ]);
    expect(strikes(source('2024', [['warlock', 5]], { features: ['Frappe occulte'] }), target('dagger'))).toEqual([['eldritch-smite', 1, '2d8', '6d8', true]]);
    expect(strikes(source('2024', [['paladin', 1]]), target('longsword'))).toEqual([]);
    expect(strikes(source('2024', [['paladin', 5]]), beast)).toEqual([]);
  });
});

it('species and the critical of a Half-Orc', () => {
  const goliath = (ref: string) => source('2024', [['fighter', 1]], { speciesOptionRef: `srd:2024:goliath/${ref}` });
  expect([show(one('fires_burn', goliath('fire-giant'), target('dagger'))?.damage), show(one('frosts_chill', goliath('frost-giant'), target('dagger'))?.damage)]).toEqual(['1d10', '1d6']);
  const orc = one('savage_attacks', source('2014', [['fighter', 1]], { speciesRef: 'srd:2014:half-orc' }), target('greatsword', '2014'));
  expect(show(criticalFormula({ terms: [{ count: 2, sides: 6, sign: 1 }], constant: 3 }, [orc!.critical!]))).toBe('4d6 + 1d6 + 3');
});

describe('dice', () => {
  const faces = (sides: number, ...values: number[]) => () => (values.shift()! - 1) / sides;

  it('adds dice to a d20, and rereads the low ones', () => {
    expect(rollD20(5, 'normal', () => 0.5, [{ count: 1, sides: 4, sign: 1 }])).toEqual({ dice: [11], natural: 11, bonus: 5, extra: [{ values: [3], sign: 1 }], total: 19 });
    const two = { terms: [{ count: 2, sides: 6, sign: 1 as const }], constant: 1 };
    expect(rollFormula(two, false, faces(6, 1, 5), 'three').dice[0].values).toEqual([3, 5]);
    // A 1 rolled again keeps the new roll, even a 2.
    expect(rollFormula(two, false, faces(6, 1, 2, 5), 'reroll').dice[0].values).toEqual([2, 5]);
  });

  it.each([['1d6+2', '1d6 + 2'], ['+2', '2'], ['-1d4', '−1d4'], [' 2d8 ', '2d8'], ['−3', '−3'], ['', '']])('reads the bonus "%s"', (typed, shown) =>
    expect(formatFormula(parseBonus(typed)!)).toBe(shown),
  );
  it.each(['abc', '1d', 'd6x', '1d6+', '1d6 feu'])('refuses "%s"', (typed) => expect(parseBonus(typed)).toBeNull());
});

it('a bonus of the user grows with the levels, and only a whole one is read', () => {
  const sneak = { ...DEFAULT_BONUS, every: 2, weapons: 'sneak' as const };
  expect([0, 1, 2, 5].map((gained) => show(bonusFormula(sneak, gained, scores)))).toEqual(['1d6', '1d6', '2d6', '3d6']);
  expect(show(bonusFormula({ ...sneak, count: 0, flat: 2, every: 4, ability: 'charisma' }, 8, scores))).toBe('8');
  expect(parseFeatureBonus(JSON.stringify(sneak))).toEqual(sneak);
  expect([parseFeatureBonus(undefined), parseFeatureBonus('null')]).toEqual([null, null]);
  for (const bad of ['{}', '3', 'x', JSON.stringify({ ...sneak, sides: 7 }), JSON.stringify({ ...sneak, count: 99 })]) expect(parseFeatureBonus(bad)).toBeUndefined();
  expect(isFeatureBonus({ ...sneak, weapons: 'thrown' })).toBe(false);
});
