import { linkBackgrounds, linkClasses } from '../equipment/link';
import { mergeArmor, mergeGear, mergePrice, mergeWeight, packForms, WEIGHT_EXCEPTIONS } from '../equipment/merge';
import { slug, GEAR } from '../equipment/names';
import type { RawEquipment } from '../equipment/read';
import { splitMerged } from '../equipment/tables';
import { Cleaner } from '../equipment/text';
import * as values from '../equipment/values';

describe('prices and weights', () => {
  it('reads the coins of both languages', () => {
    expect(values.price('1,500 GP', 'en')).toEqual({ amount: 1500, coin: 'gp' });
    expect(values.price('1 500 po', 'fr')).toEqual({ amount: 1500, coin: 'gp' });
    expect(values.price('5 pa', 'fr')).toEqual({ amount: 5, coin: 'sp' });
    expect(values.price('Varies', 'en')).toBeNull();
    expect(values.price('variable', 'fr')).toBeNull();
    expect(() => values.price('5 GP', 'fr')).toThrow('not understood');
    expect(() => values.price('5 XX', 'en')).toThrow('unknown coin');
    expect(values.priceInCopper({ amount: 2, coin: 'ep' })).toBe(100);
  });

  it('reads pounds and, converted at 1 lb = 0.5 kg, kilograms and grams', () => {
    expect(values.weight('58½ lb.', 'en')).toMatchObject({ lb: 58.5, kind: 'fixed' });
    expect(values.weight('1/4 lb.', 'en').lb).toBe(0.25);
    expect(values.weight('1/2 lb.', 'en').lb).toBe(0.5);
    expect(values.weight('5 lb. (full)', 'en').lb).toBe(5);
    expect(values.weight('27,5 kg', 'fr').lb).toBe(55);
    expect(values.weight('125 g', 'fr').lb).toBe(0.25);
    expect(values.weight('—', 'en')).toMatchObject({ lb: null, kind: 'none' });
    expect(values.weight('Varies', 'en')).toMatchObject({ lb: null, kind: 'varies' });
    expect(() => values.weight('3 stone', 'en')).toThrow('not understood');
  });

  it('refuses two weights or prices that differ, unless the difference is a reviewed one', () => {
    const fails: string[] = [];
    const check = (ok: boolean, m: string) => {
      if (!ok) fails.push(m);
    };
    const used = new Set<string>();
    mergeWeight(values.weight('2 lb.', 'en'), values.weight('1 kg', 'fr'), 'x', 'x', check, used);
    expect(fails).toEqual([]);
    mergeWeight(values.weight('2 lb.', 'en'), values.weight('1,5 kg', 'fr'), 'x', 'x', check, used);
    expect(fails).toHaveLength(1);
    mergeWeight(values.weight('58½ lb.', 'en'), values.weight('29 kg', 'fr'), 'entertainers-pack', 'pack', check, used);
    expect(fails).toHaveLength(1);
    expect([...used]).toEqual(['entertainers-pack']);
    mergeWeight(values.weight('58½ lb.', 'en'), values.weight('28 kg', 'fr'), 'entertainers-pack', 'pack', check, used);
    expect(fails).toHaveLength(2);
    mergePrice({ amount: 5, coin: 'gp' }, { amount: 5, coin: 'sp' }, 'x', check);
    expect(fails).toHaveLength(3);
    expect(WEIGHT_EXCEPTIONS.map((e) => e.id)).toEqual(['entertainers-pack']);
  });
});

describe('weapons and armor', () => {
  it('reads damage and the properties column in both languages', () => {
    expect(values.damage('1d12 Slashing', 'en')).toEqual({ dice: '1d12', type: 'slashing' });
    expect(values.damage('1 perforant', 'fr')).toEqual({ dice: '1', type: 'piercing' });
    expect(() => values.damage('1d4 Fire', 'en')).toThrow('unknown damage type');
    expect(values.properties('Finesse, Light, Thrown (Range 20/60)', 'en')).toMatchObject([
      { id: 'finesse' },
      { id: 'light' },
      { id: 'thrown', range: [20, 60], rangeText: '20/60' },
    ]);
    expect(values.properties('Chargement, Munitions (portée 7,50/30 ; dards)', 'fr')).toMatchObject([
      { id: 'loading' },
      { id: 'ammunition', range: [7.5, 30], rangeText: '7,50/30', ammunitionWord: 'dards' },
    ]);
    expect(values.properties('Heavy, Reach, Two-Handed (unless mounted)', 'en')[2]).toMatchObject({ id: 'two-handed', unlessMounted: true });
    expect(values.properties('Thrown (Range 20/60), Versatile (1d8)', 'en')[1]).toMatchObject({ id: 'versatile', versatile: '1d8' });
  });

  it('fails on a property or an argument it does not know', () => {
    expect(() => values.properties('Light, Sharp', 'en')).toThrow('unknown weapon property');
    expect(() => values.properties('Thrown', 'en')).toThrow('range of');
    expect(() => values.properties('Finesse (1d4)', 'en')).toThrow('no argument');
    expect(() => values.properties('Ammunition (Range 80/320)', 'en')).toThrow('names no ammunition');
    expect(() => values.properties('Two-Handed (maybe)', 'en')).toThrow('condition not understood');
    expect(values.properties('—', 'en')).toEqual([]);
  });

  it('tells the two kinds of bullets apart by the French word', () => {
    expect(values.ammunitionId('Bullet', 'billes')).toBe('bullets-sling');
    expect(values.ammunitionId('Bullet', 'balles')).toBe('bullets-firearm');
    expect(() => values.ammunitionId('Arrow', 'balles')).toThrow('does not match');
  });

  it('reads Armor Class, Strength, Stealth and the time to don', () => {
    expect(values.armorClass('14 + Dex modifier (max 2)', 'en')).toMatchObject({ ac: 14, dexterity: 'max', dexterityMax: 2 });
    expect(values.armorClass('11 + modificateur de Dex', 'fr')).toMatchObject({ ac: 11, dexterity: 'full', dexterityMax: null });
    expect(values.armorClass('16', 'en')).toMatchObject({ ac: 16, dexterity: 'none' });
    expect(values.armorClass('+2', 'en')).toMatchObject({ ac: 2, bonus: true });
    expect(values.strength('Str 13', 'en')).toBe(13);
    expect(values.strength('For 15', 'fr')).toBe(15);
    expect(() => values.strength('Str 13', 'fr')).toThrow('not understood');
    expect(values.stealth('Désavantage', 'fr')).toBe(true);
    expect(() => values.stealth('Advantage', 'en')).toThrow('not understood');
    expect(values.armorCategory('Medium Armor (5 Minutes to Don and 1 Minute to Doff)', 'en')).toMatchObject({ id: 'medium', don: { minutes: 5 }, doff: { minutes: 1 } });
    expect(values.armorCategory('Armures légères (s’enfile ou se retire en 1 minute)', 'fr')).toMatchObject({ id: 'light', don: { minutes: 1 }, doff: { minutes: 1 } });
    expect(values.armorCategory('Shield (Utilize Action to Don or Doff)', 'en')).toMatchObject({ id: 'shield', don: { action: 'utilize' } });
    expect(() => values.armorCategory('Cloaks (1 Minute to Don or Doff)', 'en')).toThrow('unknown armor category');
  });
});

describe('cells printed as one', () => {
  it('cuts a weight and a cost, a name and a damage, a damage and its properties', () => {
    expect(splitMerged('65 lb. 1,500 GP', ['weight', 'cost'])).toEqual(['65 lb.', '1,500 GP']);
    expect(splitMerged('5 kg 500 po', ['weight', 'cost'])).toEqual(['5 kg', '500 po']);
    expect(splitMerged('125 g 5 pc', ['weight', 'cost'])).toEqual(['125 g', '5 pc']);
    expect(splitMerged('1½ lb. 1 GP', ['weight', 'cost'])).toEqual(['1½ lb.', '1 GP']);
    expect(splitMerged('Hache à deux mains 1d12 tranchants', ['name', 'damage'])).toEqual(['Hache à deux mains', '1d12 tranchants']);
    expect(splitMerged('Heavy Crossbow 1d10 Piercing', ['name', 'damage'])).toEqual(['Heavy Crossbow', '1d10 Piercing']);
    expect(splitMerged('2d6 contondants Deux mains, Lourde', ['damage', 'props'])).toEqual(['2d6 contondants', 'Deux mains, Lourde']);
    expect(splitMerged('65 lb.', ['weight', 'cost'])).toBeNull();
  });
});

describe('names', () => {
  it('makes ids the same way as the classes', () => {
    expect(slug('Thieves’ Tools')).toBe('thieves-tools');
    expect(slug('Studded Leather Armor')).toBe('studded-leather-armor');
    expect(slug('Lantern, Hooded')).toBe('lantern-hooded');
    expect(slug('Spell Scroll (Level 1)')).toBe('spell-scroll-level-1');
  });

  it('gives each pack name and plural once', () => {
    const forms = packForms(GEAR.find((g) => g.en === 'Candle')!, 'fr');
    expect(forms).toEqual(['bougie', 'bougies']);
    expect(packForms(GEAR.find((g) => g.en === 'Waterskin')!, 'fr')).toEqual(['outre', 'outre (pleine)']);
  });
});

describe('text fixes', () => {
  it('writes the cubic metres as printed and counts them', () => {
    const c = new Cleaner();
    expect(c.clean('jusqu’à 0,36 m3. Un m3x', 'fr')).toBe('jusqu’à 0,36 m³. Un m3x');
    expect(c.clean('0,36 m3', 'en')).toBe('0,36 m3');
    expect([...c.used.values()]).toEqual([1]);
  });
});

/** A minimal reading of both languages for the tests of the pairing. */
function raw(lang: 'en' | 'fr', over: Partial<RawEquipment> = {}): RawEquipment {
  return {
    lang,
    chapterLetters: { printed: 0, read: 0 },
    sectionLetters: { weapons: [0, 0], gear: [0, 0] },
    coins: { list: [], perPound: 50, weightText: '' },
    properties: [],
    masteries: [],
    weapons: [],
    armor: [],
    tools: [],
    gear: [],
    descriptions: [],
    variantTables: { arcane: [], druidic: [], holy: [], ammunition: [] },
    ...over,
  };
}

describe('pairing', () => {
  const ctxOf = () => {
    const fails: string[] = [];
    return { fails, ctx: { check: (ok: boolean, m: string) => void (ok || fails.push(m)), exceptionsUsed: new Set<string>(), cleaner: new Cleaner() } };
  };
  const armorRow = (name: string, ac: string, weight: string, cost: string, lang: 'en' | 'fr') => ({
    name,
    group: lang === 'en' ? 'Light Armor (1 Minute to Don or Doff)' : 'Armures légères (s’enfile ou se retire en 1 minute)',
    category: values.armorCategory(lang === 'en' ? 'Light Armor (1 Minute to Don or Doff)' : 'Armures légères (s’enfile ou se retire en 1 minute)', lang),
    ac: values.armorClass(ac, lang),
    strength: null,
    stealth: false,
    weight: values.weight(weight, lang),
    cost: values.price(cost, lang)!,
  });

  it('fails on a row that no name of names.ts claims, and on a name with no row', () => {
    const { fails, ctx } = ctxOf();
    const en = raw('en', { armor: [armorRow('Cloak of Ruin', '11', '1 lb.', '1 GP', 'en')] });
    const fr = raw('fr', { armor: [armorRow('Cape de ruine', '11', '0,5 kg', '1 po', 'fr')] });
    mergeArmor(en, fr, ctx);
    expect(fails.some((f) => f.includes('"Padded Armor" met 0 time(s)'))).toBe(true);
    expect(fails.some((f) => f.includes('left: Cloak of Ruin'))).toBe(true);
    expect(fails.some((f) => f.includes('left: Cape de ruine'))).toBe(true);
  });

  it('fails when the two languages disagree on a figure of an armor', () => {
    const { fails, ctx } = ctxOf();
    const en = raw('en', { armor: [armorRow('Padded Armor', '11 + Dex modifier', '8 lb.', '5 GP', 'en')] });
    const same = raw('fr', { armor: [armorRow('Armure matelassée', '11 + modificateur de Dex', '4 kg', '5 po', 'fr')] });
    mergeArmor(en, same, ctx);
    expect(fails.filter((f) => !f.includes('met 0 time') && !f.includes('left:'))).toEqual([]);
    const worse = ctxOf();
    mergeArmor(en, raw('fr', { armor: [armorRow('Armure matelassée', '12 + modificateur de Dex', '4 kg', '6 po', 'fr')] }), worse.ctx);
    expect(worse.fails.some((f) => f.includes('same Armor Class'))).toBe(true);
    expect(worse.fails.some((f) => f.includes('same price'))).toBe(true);
  });

  it('fails when a gear row has no description', () => {
    const { fails, ctx } = ctxOf();
    const row = (name: string, lang: 'en' | 'fr') => ({ name, weight: values.weight(lang === 'en' ? '1 lb.' : '0,5 kg', lang), cost: values.price(lang === 'en' ? '5 GP' : '5 po', lang) });
    mergeGear(raw('en', { gear: [row('Acid', 'en')] }), raw('fr', { gear: [row('Acide', 'fr')] }), ctx);
    expect(fails.some((f) => f.includes('gear descriptions EN: "Acid" met 0 time(s)'))).toBe(true);
  });
});

describe('links', () => {
  const eq = {
    weapons: [
      { id: 'dagger', name: { en: 'Dagger', fr: 'Dague' } },
      { id: 'spear', name: { en: 'Spear', fr: 'Lance' } },
    ],
    armors: [{ id: 'shield', name: { en: 'Shield', fr: 'Bouclier' } }],
    tools: [{ id: 'thieves-tools', family: 'other', name: { en: 'Thieves’ Tools', fr: 'Outils de voleur' }, variants: [] }],
    gear: [
      { id: 'ammunition', name: { en: 'Ammunition', fr: 'Munitions' }, variants: [{ id: 'arrows', name: { en: 'Arrows', fr: 'Flèches' } }] },
      { id: 'quiver', name: { en: 'Quiver', fr: 'Carquois' }, variants: [] },
    ],
  } as unknown as Parameters<typeof linkClasses>[0];

  it('refuses a starting item that matches nothing and is not an exception', () => {
    const fails: string[] = [];
    const out = linkClasses(eq, [], (ok, m) => void (ok || fails.push(m)));
    // classes/names.ts holds many items this small equipment does not have: each one is reported.
    expect(fails.some((f) => f.includes('class item greataxe'))).toBe(true);
    expect(out.find((c) => c.id === 'dagger')?.ref).toEqual({ kind: 'weapon', id: 'dagger', variant: null });
    expect(out.find((c) => c.id === 'arrow')?.ref).toEqual({ kind: 'gear', id: 'ammunition', variant: 'arrows' });
    expect(out.find((c) => c.id === 'spellbook')).toMatchObject({ ref: null, exception: expect.stringContaining('Wizard') });
  });

  it('links a background in both languages, and fails when they differ', () => {
    const bg = (en: string, fr: string) =>
      [{ id: 'x', edition: '2024', equipment: { en, fr }, goldPackage: 14, goldAlternative: 50, tools: [] }] as unknown as Parameters<typeof linkBackgrounds>[1];
    const ok: string[] = [];
    const [link] = linkBackgrounds(
      eq,
      bg('Choose A or B: (A) Spear, 20 Arrows, Quiver, 14 GP; or (B) 50 GP', 'Choisissez A ou B : (A) lance, 20 flèches, carquois, 14 po ; ou (B) 50 po'),
      (good, m) => void (good || ok.push(m)),
    );
    expect(ok).toEqual([]);
    expect(link.packages[0].items.map((i) => [i.quantity, i.ref?.id, i.ref?.variant])).toEqual([[1, 'spear', null], [20, 'ammunition', 'arrows'], [1, 'quiver', null]]);
    const bad: string[] = [];
    linkBackgrounds(
      eq,
      bg('Choose A or B: (A) Spear, 20 Arrows, 14 GP; or (B) 50 GP', 'Choisissez A ou B : (A) lance, 10 flèches, 14 po ; ou (B) 50 po'),
      (good, m) => void (good || bad.push(m)),
    );
    expect(bad.some((f) => f.includes('same items in both languages'))).toBe(true);
    expect(() =>
      linkBackgrounds(eq, bg('Choose A or B: (A) Teapot, 14 GP; or (B) 50 GP', 'Choisissez A ou B : (A) théière, 14 po ; ou (B) 50 po'), () => undefined),
    ).toThrow('not an item of the chapter');
  });
});
