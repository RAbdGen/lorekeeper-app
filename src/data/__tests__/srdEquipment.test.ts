import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CLASS_IDS } from '../../rules';
import { loadSrdClass } from '../classes';
import {
  COIN_VALUE_CP,
  loadSrdEquipment,
  priceInCopper,
  SRD_EQUIPMENT_VERSION,
  type EquipmentRef,
  type SrdEquipment,
} from '../equipment';
import { loadSrdOrigins, type LocalizedText } from '../origins';
import meta from '../srd-equipment.meta.json';

const data = loadSrdEquipment();
const byId = <T extends { id: string }>(list: readonly T[], id: string): T => {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(`${id} missing`);
  return found;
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

const resolve = (ref: EquipmentRef, eq: SrdEquipment = data): { variants?: { id: string }[] } | undefined => {
  const list = ref.kind === 'weapon' ? eq.weapons : ref.kind === 'armor' ? eq.armors : ref.kind === 'tool' ? eq.tools : eq.gear;
  return (list as ({ id: string; variants?: { id: string }[] } | undefined)[]).find((x) => x?.id === ref.id);
};

describe('embedded SRD equipment: file', () => {
  it('carries the version of the metadata, which is the hash of its content', () => {
    const { version, ...body } = JSON.parse(readFileSync(join(__dirname, '..', 'srd-equipment.json'), 'utf8')) as { version: string };
    expect(version).toBe(SRD_EQUIPMENT_VERSION);
    expect(SRD_EQUIPMENT_VERSION).toBe(`5.2.1+${createHash('sha256').update(`${JSON.stringify(body)}\n`).digest('hex').slice(0, 12)}`);
    expect(data.version).toBe(meta.version);
  });

  it('matches the counts of the metadata and of the printed chapter', () => {
    expect(meta.counts).toMatchObject({
      coins: 5,
      weaponProperties: 10,
      weaponMasteries: 8,
      weapons: 38,
      armors: 13,
      tools: 25,
      gear: 82,
      packs: 7,
    });
    expect(data.coins.list).toHaveLength(5);
    expect(data.weapons).toHaveLength(38);
    expect(data.armors).toHaveLength(13);
    expect(data.armorCategories.map((c) => c.id)).toEqual(['light', 'medium', 'heavy', 'shield']);
    expect(data.tools).toHaveLength(25);
    expect(data.tools.filter((t) => t.family === 'artisans-tools')).toHaveLength(17);
    expect(data.gear).toHaveLength(82);
    expect(data.gear.filter((g) => g.pack !== null)).toHaveLength(7);
    const variants = (list: { variants: unknown[] }[]) => list.reduce((n, x) => n + x.variants.length, 0);
    expect(meta.counts.variants).toBe(variants(data.gear) + variants(data.tools));
    expect(meta.counts.classItems).toBe(data.starting.classItems.length);
    expect(meta.counts.backgrounds).toBe(data.starting.backgrounds.length);
  });

  it('has every text in both languages, none empty, and different between languages when long', () => {
    let n = 0;
    for (const [path, t] of localized(data, 'equipment')) {
      n += 1;
      expect(t.en.trim() === '' || t.fr.trim() === '').toBe(false);
      expect(t.en).toBe(t.en.trim());
      expect(t.fr).toBe(t.fr.trim());
      if (t.en.length > 40) expect([path, t.en === t.fr]).toEqual([path, false]);
    }
    expect(n).toBeGreaterThan(500);
  });

  it('has unique ids, shared by no two items (the starting equipment finds an item by its id)', () => {
    const ids = [...data.weapons, ...data.armors, ...data.tools, ...data.gear].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    for (const item of [...data.tools, ...data.gear]) expect(new Set(item.variants.map((v) => v.id)).size).toBe(item.variants.length);
  });
});

describe('coins', () => {
  it('values every coin in copper pieces, as the Coin Values table', () => {
    expect(Object.fromEntries(data.coins.list.map((c) => [c.id, c.valueCp]))).toEqual(COIN_VALUE_CP);
    expect(data.coins.list.map((c) => c.valueGp)).toEqual([0.01, 0.1, 0.5, 1, 10]);
    expect(data.coins.list.map((c) => c.printedValue)).toEqual(['1/100', '1/10', '1/2', '1', '10']);
    expect(data.coins.list.map((c) => c.abbreviation.fr)).toEqual(['pc', 'pa', 'pe', 'po', 'pp']);
    expect(data.coins.coinsPerPound).toBe(50);
    expect(priceInCopper({ amount: 7, coin: 'sp' })).toBe(70);
    expect(priceInCopper({ amount: 1500, coin: 'gp' })).toBe(150000);
  });
});

describe('weapons', () => {
  it('lists 10 + 4 simple and 18 + 6 martial weapons', () => {
    const count = (category: string, kind: string) => data.weapons.filter((w) => w.category === category && w.kind === kind).length;
    expect([count('simple', 'melee'), count('simple', 'ranged'), count('martial', 'melee'), count('martial', 'ranged')]).toEqual([10, 4, 18, 6]);
  });

  it('has the figures of the Weapons table', () => {
    const w = (id: string) => byId(data.weapons, id);
    expect(w('dagger')).toMatchObject({
      damage: { dice: '1d4', type: 'piercing' },
      properties: ['finesse', 'light', 'thrown'],
      range: { normalFt: 20, longFt: 60, text: { en: '20/60', fr: '6/18' } },
      mastery: 'nick',
      weight: { lb: 1, text: { en: '1 lb.', fr: '0,5 kg' } },
      cost: { amount: 2, coin: 'gp' },
    });
    expect(w('greatsword')).toMatchObject({ damage: { dice: '2d6', type: 'slashing' }, mastery: 'graze', cost: { amount: 50, coin: 'gp' }, name: { fr: 'Épée à deux mains' } });
    expect(w('quarterstaff')).toMatchObject({ versatile: '1d8', damage: { dice: '1d6', type: 'bludgeoning' }, cost: { amount: 2, coin: 'sp' } });
    expect(w('blowgun')).toMatchObject({ damage: { dice: '1', type: 'piercing' }, ammunition: 'needles', range: { normalFt: 25, longFt: 100, text: { fr: '7,50/30' } } });
    expect(w('lance')).toMatchObject({ twoHandedUnlessMounted: true, properties: ['heavy', 'reach', 'two-handed'] });
    expect(w('musket')).toMatchObject({ cost: { amount: 500, coin: 'gp' }, ammunition: 'bullets-firearm' });
    expect(w('sling')).toMatchObject({ ammunition: 'bullets-sling', weight: { lb: null, kind: 'none' } });
    expect(w('dart').weight).toMatchObject({ lb: 0.25, text: { en: '1/4 lb.', fr: '125 g' } });
    expect(w('mace').properties).toEqual([]);
  });

  it('only uses properties, masteries and ammunition that exist', () => {
    const properties = new Set(data.weaponProperties.filter((p) => p.listed).map((p) => p.id));
    const masteries = new Set(data.weaponMasteries.map((m) => m.id));
    const ammunition = new Set(byId(data.gear, 'ammunition').variants.map((v) => v.id));
    for (const w of data.weapons) {
      expect(w.properties.every((p) => properties.has(p))).toBe(true);
      expect(masteries.has(w.mastery)).toBe(true);
      expect(w.properties.includes('ammunition')).toBe(w.ammunition !== null && ammunition.has(w.ammunition));
      expect(w.properties.includes('versatile')).toBe(w.versatile !== null);
      expect(w.range !== null).toBe(w.properties.includes('thrown') || w.properties.includes('ammunition'));
      if (w.range) expect(w.range.longFt).toBeGreaterThan(w.range.normalFt);
      expect(w.damage.dice).toMatch(/^(\d+d\d+|\d+)$/);
    }
    expect(data.weaponProperties.map((p) => p.id)).toEqual(['ammunition', 'finesse', 'heavy', 'light', 'loading', 'range', 'reach', 'thrown', 'two-handed', 'versatile']);
    expect(data.weaponProperties.filter((p) => !p.listed).map((p) => p.id)).toEqual(['range']);
    expect(data.weaponMasteries.map((m) => m.id)).toEqual(['cleave', 'graze', 'nick', 'push', 'sap', 'slow', 'topple', 'vex']);
    expect(byId(data.weaponMasteries, 'topple').text.en).toContain('Constitution saving throw');
    expect(byId(data.weaponMasteries, 'topple').text.fr).toContain('jet de sauvegarde de Constitution');
  });

  it('has the same eight masteries on the weapons as the SRD gives (each used at least once)', () => {
    const used = new Set(data.weapons.map((w) => w.mastery));
    expect([...used].sort()).toEqual(data.weaponMasteries.map((m) => m.id).sort());
  });
});

describe('armor', () => {
  it('has the figures of the Armor table', () => {
    const a = (id: string) => byId(data.armors, id);
    expect(a('padded-armor')).toMatchObject({ category: 'light', ac: 11, dexterity: 'full', stealthDisadvantage: true, weight: { lb: 8 }, cost: { amount: 5, coin: 'gp' } });
    expect(a('half-plate-armor')).toMatchObject({ category: 'medium', ac: 15, dexterity: 'max', dexterityMax: 2, stealthDisadvantage: true, cost: { amount: 750, coin: 'gp' } });
    expect(a('chain-mail')).toMatchObject({ category: 'heavy', ac: 16, dexterity: 'none', strength: 13, weight: { lb: 55, text: { fr: '27,5 kg' } } });
    expect(a('plate-armor')).toMatchObject({ ac: 18, strength: 15, cost: { amount: 1500, coin: 'gp' }, weight: { lb: 65 } });
    expect(a('shield')).toMatchObject({ category: 'shield', ac: 2, strength: null, weight: { lb: 6 } });
    expect(data.armors.filter((x) => x.category === 'light')).toHaveLength(3);
    expect(data.armors.filter((x) => x.category === 'medium')).toHaveLength(5);
    expect(data.armors.filter((x) => x.category === 'heavy')).toHaveLength(4);
  });

  it('has a time to don and doff for each category', () => {
    const c = (id: string) => byId(data.armorCategories, id);
    expect([c('light').don, c('light').doff]).toEqual([{ minutes: 1, action: null }, { minutes: 1, action: null }]);
    expect([c('medium').don.minutes, c('medium').doff.minutes]).toEqual([5, 1]);
    expect([c('heavy').don.minutes, c('heavy').doff.minutes]).toEqual([10, 5]);
    expect(c('shield').don).toEqual({ minutes: null, action: 'utilize' });
    expect(c('shield').text.fr).toBe('Bouclier (s’enfile ou se retire au prix de l’action Utilisation)');
  });

  it('only caps the Dexterity modifier of the Medium armors, at 2', () => {
    for (const a of data.armors) {
      expect(a.dexterity === 'max').toBe(a.category === 'medium');
      expect(a.dexterityMax).toBe(a.dexterity === 'max' ? 2 : null);
      expect(a.dexterity === 'full').toBe(a.category === 'light');
    }
  });
});

describe('tools', () => {
  it('has the figures of the Tools section', () => {
    const t = (id: string) => byId(data.tools, id);
    expect(t('alchemists-supplies')).toMatchObject({ family: 'artisans-tools', cost: { amount: 50, coin: 'gp' }, ability: 'intelligence', weight: { lb: 8, text: { fr: '4 kg' } } });
    expect(t('thieves-tools')).toMatchObject({ family: 'other', ability: 'dexterity', weight: { lb: 1 }, craft: null });
    expect(t('thieves-tools').utilize.en).toBe('Pick a lock (DC 15), or disarm a trap (DC 15)');
    expect(t('herbalism-kit').craft?.en).toBe('Antitoxin, Candle, Healer’s Kit, Potion of Healing');
    expect(t('smiths-tools').craft?.fr).toContain('toute arme de corps à corps');
    expect(t('gaming-set')).toMatchObject({ cost: null, weight: { kind: 'none' } });
    expect(t('gaming-set').variants.map((v) => [v.id, v.cost.amount, v.cost.coin])).toEqual([['dice', 1, 'sp'], ['dragonchess', 1, 'gp'], ['playing-cards', 5, 'sp'], ['three-dragon-ante', 1, 'gp']]);
    expect(t('musical-instrument')).toMatchObject({ cost: null, weight: { kind: 'varies' } });
    expect(t('musical-instrument').variants.map((v) => v.id)).toEqual(['bagpipes', 'drum', 'dulcimer', 'flute', 'horn', 'lute', 'lyre', 'pan-flute', 'shawm', 'viol']);
    expect(byId(t('musical-instrument').variants, 'dulcimer')).toMatchObject({ cost: { amount: 25 }, weight: { lb: 10, text: { fr: '5 kg' } }, name: { fr: 'Tympanon' } });
  });
});

describe('adventuring gear', () => {
  it('has the figures of the Adventuring Gear table', () => {
    const g = (id: string) => byId(data.gear, id);
    expect(g('acid')).toMatchObject({ cost: { amount: 25, coin: 'gp' }, weight: { lb: 1 }, magic: false });
    expect(g('waterskin').weight).toMatchObject({ lb: 5, text: { en: '5 lb. (full)', fr: '2,5 kg' } });
    expect(g('spyglass')).toMatchObject({ cost: { amount: 1000, coin: 'gp' }, weight: { lb: 1 } });
    expect(g('candle')).toMatchObject({ cost: { amount: 1, coin: 'cp' }, weight: { kind: 'none' } });
    expect(g('bottle-glass').name.fr).toBe('Bouteille, verre');
    expect(g('potion-of-healing')).toMatchObject({ magic: true, cost: { amount: 50, coin: 'gp' } });
    expect(data.gear.filter((x) => x.magic).map((x) => x.id)).toEqual(['potion-of-healing', 'spell-scroll-cantrip', 'spell-scroll-level-1']);
    expect(g('oil').text.en.split('\n')).toHaveLength(4);
    expect(g('burglars-pack').weight.lb).toBe(42);
  });

  it('describes the sizes of the French text as printed, with cubic metres', () => {
    expect(byId(data.gear, 'chest').text.fr).toBe('Un coffre contient jusqu’à 0,36 m³.');
    expect(data.gear.some((g) => /m3\b/.test(g.text.fr))).toBe(false);
  });

  it('has one variant per form of the focuses, symbols and ammunition', () => {
    const g = (id: string) => byId(data.gear, id);
    expect(g('ammunition')).toMatchObject({ cost: null, weight: { kind: 'varies' } });
    expect(g('ammunition').variants.map((v) => [v.id, v.amount, v.storage])).toEqual([
      ['arrows', 20, 'quiver'],
      ['bolts', 20, 'case-crossbow-bolt'],
      ['bullets-firearm', 10, 'pouch'],
      ['bullets-sling', 20, 'pouch'],
      ['needles', 50, 'pouch'],
    ]);
    expect(byId(g('ammunition').variants, 'bolts')).toMatchObject({ weight: { lb: 1.5, text: { en: '1½ lb.', fr: '750 g' } }, cost: { amount: 1, coin: 'gp' } });
    expect(g('arcane-focus').variants.map((v) => v.id)).toEqual(['crystal', 'orb', 'rod', 'staff', 'wand']);
    expect(byId(g('arcane-focus').variants, 'staff')).toMatchObject({ note: { en: 'also a Quarterstaff', fr: 'également bâton de combat' }, cost: { amount: 5, coin: 'gp' }, weight: { lb: 4 } });
    expect(g('druidic-focus').variants.map((v) => v.id)).toEqual(['sprig-of-mistletoe', 'wooden-staff', 'yew-wand']);
    expect(byId(g('druidic-focus').variants, 'sprig-of-mistletoe').weight.kind).toBe('none');
    expect(g('holy-symbol').variants.map((v) => v.id)).toEqual(['amulet', 'emblem', 'reliquary']);
    expect(byId(g('holy-symbol').variants, 'emblem').note?.fr).toBe('cousu sur une étoffe ou fixé un bouclier');
    for (const item of data.gear.filter((x) => x.variants.length > 0)) expect(item.cost).toBeNull();
    for (const item of data.gear.filter((x) => x.variants.length === 0)) expect(item.cost).not.toBeNull();
    // Storage is a gear item.
    for (const v of g('ammunition').variants) expect(data.gear.some((x) => x.id === v.storage)).toBe(true);
  });

  it('prices a pack as the sum of its contents, but for the two the SRD itself gets wrong', () => {
    const packs = data.gear.filter((g) => g.pack !== null);
    expect(packs.map((p) => p.id)).toEqual(['burglars-pack', 'diplomats-pack', 'dungeoneers-pack', 'entertainers-pack', 'explorers-pack', 'priests-pack', 'scholars-pack']);
    const off: string[] = [];
    for (const pack of packs) {
      let cp = 0;
      let lb = 0;
      for (const p of pack.pack ?? []) {
        const item = byId(data.gear, p.item);
        expect(item.cost).not.toBeNull();
        cp += p.quantity * priceInCopper(item.cost!);
        lb += p.quantity * (item.weight.lb ?? 0);
      }
      if (cp !== priceInCopper(pack.cost!)) off.push(`${pack.id} ${cp} CP`);
      expect(lb).toBe(pack.weight.lb);
    }
    expect(off).toEqual(['diplomats-pack 4000 CP', 'scholars-pack 4002 CP']);
  });

  it('lists the contents of the Burglar’s Pack with their units', () => {
    expect(byId(data.gear, 'burglars-pack').pack).toEqual([
      { item: 'backpack', quantity: 1, unit: null },
      { item: 'ball-bearings', quantity: 1, unit: null },
      { item: 'bell', quantity: 1, unit: null },
      { item: 'candle', quantity: 10, unit: null },
      { item: 'crowbar', quantity: 1, unit: null },
      { item: 'lantern-hooded', quantity: 1, unit: null },
      { item: 'oil', quantity: 7, unit: 'flask' },
      { item: 'rations', quantity: 5, unit: 'day' },
      { item: 'rope', quantity: 1, unit: null },
      { item: 'tinderbox', quantity: 1, unit: null },
      { item: 'waterskin', quantity: 1, unit: null },
    ]);
    expect(byId(data.gear, 'scholars-pack').pack?.find((p) => p.item === 'parchment')).toEqual({ item: 'parchment', quantity: 10, unit: 'sheet' });
  });
});

describe('starting equipment links', () => {
  it('links every item the classes name, or lists it as an exception with its reason', () => {
    const links = new Map(data.starting.classItems.map((l) => [l.id, l]));
    for (const id of CLASS_IDS) {
      for (const p of loadSrdClass(id).equipment.packages) {
        for (const item of p.items) {
          const link = links.get(item.id);
          expect([id, item.id, link !== undefined]).toEqual([id, item.id, true]);
          if (link?.ref) {
            const found = resolve(link.ref);
            expect(found).toBeDefined();
            if (link.ref.variant !== null) expect(found?.variants?.some((v) => v.id === link.ref?.variant)).toBe(true);
            if (item.detail && found?.variants && found.variants.length > 0) {
              expect([item.id, item.detail.en, link.detailVariants[item.detail.en] !== undefined]).toEqual([item.id, item.detail.en, true]);
            }
          } else expect(link?.exception).toEqual(expect.any(String));
        }
      }
    }
    expect(data.starting.classItems.filter((l) => l.ref === null).map((l) => l.id)).toEqual(['spellbook', 'tool-proficiency']);
    expect(byId(data.starting.classItems, 'arrow').ref).toEqual({ kind: 'gear', id: 'ammunition', variant: 'arrows' });
    expect(byId(data.starting.classItems, 'arcane-focus').detailVariants).toEqual({ crystal: 'crystal', orb: 'orb', Quarterstaff: 'staff' });
    expect(byId(data.starting.classItems, 'druidic-focus').detailVariants).toEqual({ Quarterstaff: 'wooden-staff', 'sprig of mistletoe': 'sprig-of-mistletoe' });
  });

  it('gives the tools of the classes and backgrounds a tool of the chapter', () => {
    const toolIds = new Set(data.tools.map((t) => t.id));
    for (const id of CLASS_IDS) {
      const c = loadSrdClass(id);
      for (const t of [...(c.tools?.fixed ?? []), ...c.multiclass.tools]) expect(toolIds.has(t)).toBe(true);
    }
    for (const b of loadSrdOrigins().backgrounds.filter((x) => x.edition === '2024')) {
      for (const t of b.tools.filter((x) => x.kind === 'fixed')) expect(data.tools.some((x) => x.name.en === t.name.en && x.name.fr === t.name.fr)).toBe(true);
    }
  });

  it('links the starting equipment of the backgrounds, in both editions', () => {
    const origins = loadSrdOrigins().backgrounds;
    expect(data.starting.backgrounds.map((b) => `${b.id} ${b.edition}`)).toEqual(origins.map((b) => `${b.id} ${b.edition}`));
    const soldier = data.starting.backgrounds.find((b) => b.id === 'soldier')!;
    expect(soldier.packages.map((p) => [p.id, p.gold])).toEqual([['a', 14], ['b', 50]]);
    expect(soldier.packages[0].items.map((i) => [i.quantity, i.ref?.id, i.ref?.variant ?? null, i.detail?.en ?? null])).toEqual([
      [1, 'spear', null, null],
      [1, 'shortbow', null, null],
      [20, 'ammunition', 'arrows', null],
      [1, 'gaming-set', null, 'same as above'],
      [1, 'healers-kit', null, null],
      [1, 'quiver', null, null],
      [1, 'clothes-travelers', null, null],
    ]);
    const acolyte = data.starting.backgrounds.find((b) => b.id === 'acolyte' && b.edition === '2024')!;
    expect(acolyte.packages[0].items.find((i) => i.ref?.id === 'parchment')?.quantity).toBe(10);
    for (const b of data.starting.backgrounds) {
      for (const p of b.packages) {
        for (const i of p.items) {
          if (i.ref) expect(resolve(i.ref)).toBeDefined();
          else expect(i.exception).toEqual(expect.any(String));
        }
      }
    }
    const acolyte14 = data.starting.backgrounds.find((b) => b.edition === '2014')!;
    expect(acolyte14.packages[0].gold).toBe(15);
    expect(acolyte14.packages[0].items.filter((i) => i.ref !== null).map((i) => i.ref?.id)).toEqual(['holy-symbol', 'pouch']);
  });
});
