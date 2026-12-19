import type {
  Armor,
  ArmorCategory,
  Coins,
  Gear,
  GearVariant,
  PackItem,
  Price,
  Tool,
  ToolVariant,
  Weapon,
  WeaponMastery,
  WeaponProperty,
  Weight,
} from '../../../src/data/equipment.ts';
import type { LocalizedText } from '../../../src/data/origins.ts';
import { ucfirst } from '../textUtils.ts';
import type { Lang } from './docs.ts';
import {
  AMMUNITION_STORAGE,
  ARMORS,
  ARMOR_CATEGORIES,
  COINS,
  GEAR,
  MASTERIES,
  PROPERTIES,
  TOOLS,
  WEAPONS,
  WEAPON_GROUPS,
  slug,
  type GearName,
  type Name,
  type VariantName,
} from './names.ts';
import type { RawArmor, RawDescription, RawEquipment, RawGear, RawPrice, RawTool, RawVariant, RawWeapon } from './read.ts';
import type { Cleaner } from './text.ts';
import * as values from './values.ts';

/**
 * Pairs the English and the French reading, item by item through the names of
 * `names.ts`, and checks that both agree on every figure. A row left unpaired,
 * a name met twice or a figure that differs is a failed check.
 */

export type Check = (ok: boolean, message: string, quiet?: boolean) => void;

const L = (en: string, fr: string): LocalizedText => ({ en, fr });

/** French weights that are not the English ones converted at 1 lb = 0.5 kg: the SRD rounds them. Each one is checked. */
export const WEIGHT_EXCEPTIONS: { id: string; lb: number; frText: string; why: string }[] = [
  { id: 'entertainers-pack', lb: 58.5, frText: '29 kg', why: '58½ lb is 29.25 kg, the French table prints 29 kg' },
];

/** A consumed row: asks for exactly one row of that name, and remembers it so that none is left over. */
class Rows<T extends { name: string }> {
  private readonly used = new Set<T>();
  private readonly rows: readonly T[];
  private readonly what: string;
  private readonly check: Check;

  constructor(rows: readonly T[], what: string, check: Check) {
    this.rows = rows;
    this.what = what;
    this.check = check;
  }

  take(name: string): T | null {
    const found = this.rows.filter((r) => r.name === name);
    this.check(found.length === 1, `${this.what}: "${name}" met ${found.length} time(s), once expected`, true);
    if (found.length !== 1) return null;
    this.used.add(found[0]);
    return found[0];
  }

  done(quiet = false): void {
    const left = this.rows.filter((r) => !this.used.has(r)).map((r) => r.name);
    this.check(left.length === 0, `${this.what}: every row is paired with a name of names.ts${left.length > 0 ? `, left: ${left.join(', ')}` : ''}`, quiet);
  }
}

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export function mergePrice(en: Price | null, fr: Price | null, what: string, check: Check): Price | null {
  check(sameJson(en, fr), `${what}: same price in both languages (${JSON.stringify(en)} / ${JSON.stringify(fr)})`, true);
  return en;
}

export function mergeWeight(en: values.RawWeight, fr: values.RawWeight, id: string, what: string, check: Check, exceptionsUsed: Set<string>): Weight {
  const exception = WEIGHT_EXCEPTIONS.find((e) => e.id === id);
  let ok = en.kind === fr.kind && en.lb === fr.lb;
  if (exception && !ok) {
    ok = en.lb === exception.lb && fr.text === exception.frText;
    if (ok) exceptionsUsed.add(id);
  }
  check(ok, `${what}: same weight in both languages (${en.text} / ${fr.text}, i.e. ${en.lb} lb / ${fr.lb} lb)`, true);
  return { lb: en.lb, kind: en.kind, text: L(en.text, fr.text) };
}

/**
 * Packs whose price is not the sum of their contents in the SRD itself (both languages print the same price). Checked: the
 * sum must be the one declared here, and the printed price must differ from it.
 */
export const PACK_PRICE_EXCEPTIONS: { id: string; sumCp: number; why: string }[] = [
  { id: 'diplomats-pack', sumCp: 4000, why: 'The contents add up to 40 GP (Chest 5, Fine Clothes 15, Ink 10, Perfume 5, 2 Map or Scroll Cases 2, 5 Paper 1, 5 Parchment 0.5, Lamp 0.5, Tinderbox 0.5, 4 flasks of Oil 0.4, 5 Ink Pens 0.1); the SRD prints 39 GP' },
  { id: 'scholars-pack', sumCp: 4002, why: 'The contents add up to 40 GP 2 CP (the Ink Pen costs 2 CP); the SRD prints 40 GP' },
];

export interface MergeContext {
  check: Check;
  exceptionsUsed: Set<string>;
  cleaner: Cleaner;
}

// ---------------------------------------------------------------------------

export function mergeCoins(en: RawEquipment, fr: RawEquipment, { check }: MergeContext): Coins {
  const enRows = new Rows(en.coins.list.map((c) => ({ ...c, name: c.name })), 'coins EN', check);
  const frRows = new Rows(fr.coins.list.map((c) => ({ ...c, name: c.name })), 'coins FR', check);
  check(en.coins.list.length === 5 && fr.coins.list.length === 5, '5 coins in both languages');
  const list = COINS.map((c) => {
    const e = enRows.take(c.en);
    const f = frRows.take(c.fr);
    if (!e || !f) throw new Error(`coin ${c.id} missing`);
    check(e.abbreviation === c.abbreviation.en && f.abbreviation === c.abbreviation.fr, `coin ${c.id}: abbreviations ${e.abbreviation} / ${f.abbreviation}`, true);
    check(e.value === c.printedValue && f.value === c.printedValue, `coin ${c.id}: value in GP printed ${e.value} / ${f.value}, ${c.printedValue} expected`, true);
    const [num, den] = c.printedValue.split('/').map(Number);
    const gp = den ? num / den : num;
    check(Math.abs(gp * 100 - c.valueCp) < 1e-9, `coin ${c.id}: ${c.printedValue} GP is ${c.valueCp} CP`, true);
    return { id: c.id, name: L(c.en, c.fr), abbreviation: L(c.abbreviation.en, c.abbreviation.fr), valueCp: c.valueCp, valueGp: gp, printedValue: c.printedValue };
  });
  enRows.done();
  frRows.done();
  check(en.coins.perPound === fr.coins.perPound, 'coins per pound: same in both languages');
  return { list, coinsPerPound: en.coins.perPound, weightText: L(en.coins.weightText, fr.coins.weightText) };
}

// ---------------------------------------------------------------------------

export function mergeDefinitions(en: RawEquipment, fr: RawEquipment, { check }: MergeContext): { properties: WeaponProperty[]; masteries: WeaponMastery[] } {
  const pair = (enList: RawEquipment['properties'], frList: RawEquipment['properties'], defs: readonly (Name & { id: string; listed?: boolean })[], what: string) => {
    const e = new Rows(enList, `${what} EN`, check);
    const f = new Rows(frList, `${what} FR`, check);
    const out = defs.map((d) => {
      const a = e.take(d.en);
      const b = f.take(d.fr);
      if (!a || !b) throw new Error(`${what} ${d.id} missing`);
      return { id: d.id, name: L(d.en, d.fr), text: L(a.text, b.text), listed: d.listed ?? true };
    });
    e.done();
    f.done();
    return out;
  };
  const properties = pair(en.properties, fr.properties, PROPERTIES, 'weapon properties').map((p) => ({ id: p.id, name: p.name, listed: p.listed, text: p.text }));
  const masteries = pair(en.masteries, fr.masteries, MASTERIES, 'mastery properties').map((m) => ({ id: m.id, name: m.name, text: m.text }));
  return { properties, masteries };
}

// ---------------------------------------------------------------------------

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.0051;

export function mergeWeapons(en: RawEquipment, fr: RawEquipment, ctx: MergeContext): Weapon[] {
  const { check } = ctx;
  const enRows = new Rows<RawWeapon>(en.weapons, 'weapons EN', check);
  const frRows = new Rows<RawWeapon>(fr.weapons, 'weapons FR', check);
  const out = WEAPONS.map((n): Weapon | null => {
    const id = slug(n.en);
    const e = enRows.take(n.en);
    const f = frRows.take(n.fr);
    if (!e || !f) return null;
    const ge = WEAPON_GROUPS.find((g) => g.en === e.group);
    const gf = WEAPON_GROUPS.find((g) => g.fr === f.group);
    check(ge !== undefined && ge === gf, `weapon ${id}: same group ("${e.group}" / "${f.group}")`, true);
    check(sameJson(e.damage, f.damage), `weapon ${id}: same damage (${JSON.stringify(e.damage)} / ${JSON.stringify(f.damage)})`, true);
    const idsEn = e.properties.map((p) => p.id);
    const idsFr = f.properties.map((p) => p.id);
    check(sameJson([...idsEn].sort(), [...idsFr].sort()), `weapon ${id}: same properties (${idsEn.join(',')} / ${idsFr.join(',')})`, true);
    const ranged = e.properties.filter((p) => p.range !== null);
    check(ranged.length <= 1, `weapon ${id}: at most one range`, true);
    let range: Weapon['range'] = null;
    let ammunition: string | null = null;
    for (const p of ranged) {
      const q = f.properties.find((x) => x.id === p.id);
      check(q !== undefined && q.range !== null && p.range !== null && near(q.range[0], p.range[0] * 0.3) && near(q.range[1], p.range[1] * 0.3), `weapon ${id}: French range ${q?.rangeText} m is the English ${p.rangeText} ft x 0.3`, true);
      if (p.range && q) range = { normalFt: p.range[0], longFt: p.range[1], text: L(p.rangeText ?? '', q.rangeText ?? '') };
      if (p.id === 'ammunition' && q) ammunition = values.ammunitionId(p.ammunitionWord ?? '', q.ammunitionWord ?? '');
    }
    const versatile = e.properties.find((p) => p.id === 'versatile')?.versatile ?? null;
    check(versatile === (f.properties.find((p) => p.id === 'versatile')?.versatile ?? null), `weapon ${id}: same Versatile damage`, true);
    const unlessMounted = e.properties.some((p) => p.unlessMounted);
    check(unlessMounted === f.properties.some((p) => p.unlessMounted), `weapon ${id}: same Two-Handed condition`, true);
    const mastery = MASTERIES.find((m) => m.en === e.mastery && m.fr === f.mastery);
    check(mastery !== undefined, `weapon ${id}: mastery "${e.mastery}" / "${f.mastery}" is one of the eight`, true);
    return {
      id,
      name: L(n.en, n.fr),
      category: ge?.category ?? 'simple',
      kind: ge?.kind ?? 'melee',
      damage: e.damage,
      properties: idsEn,
      range,
      ammunition,
      versatile,
      twoHandedUnlessMounted: unlessMounted,
      mastery: mastery?.id ?? '',
      weight: mergeWeight(e.weight, f.weight, id, `weapon ${id}`, check, ctx.exceptionsUsed),
      cost: mergePrice(e.cost, f.cost, `weapon ${id}`, check) as Price,
    };
  });
  enRows.done();
  frRows.done();
  return out.filter((w): w is Weapon => w !== null);
}

// ---------------------------------------------------------------------------

export function mergeArmor(en: RawEquipment, fr: RawEquipment, ctx: MergeContext): { categories: ArmorCategory[]; armors: Armor[] } {
  const { check } = ctx;
  const enRows = new Rows<RawArmor>(en.armor, 'armor EN', check);
  const frRows = new Rows<RawArmor>(fr.armor, 'armor FR', check);
  const categories = new Map<string, ArmorCategory>();
  const armors = ARMORS.map((n): Armor | null => {
    const id = slug(n.en);
    const e = enRows.take(n.en);
    const f = frRows.take(n.fr);
    if (!e || !f) return null;
    check(e.category.id === f.category.id, `armor ${id}: same category (${e.category.id} / ${f.category.id})`, true);
    check(sameJson(e.category.don, f.category.don) && sameJson(e.category.doff, f.category.doff), `armor ${id}: same time to don and doff`, true);
    const def = ARMOR_CATEGORIES.find((c) => c.id === e.category.id);
    check(def !== undefined && def.en === e.category.printedName && def.fr === f.category.printedName, `armor ${id}: category named "${e.category.printedName}" / "${f.category.printedName}"`, true);
    if (!categories.has(e.category.id) && def) {
      categories.set(e.category.id, { id: e.category.id, name: L(def.en, def.fr), don: e.category.don, doff: e.category.doff, text: L(e.group, f.group) });
    } else if (def) {
      check(categories.get(e.category.id)?.text.en === e.group && categories.get(e.category.id)?.text.fr === f.group, `armor ${id}: same group title as the others of its category`, true);
    }
    check(sameJson(e.ac, f.ac), `armor ${id}: same Armor Class (${JSON.stringify(e.ac)} / ${JSON.stringify(f.ac)})`, true);
    check(e.strength === f.strength && e.stealth === f.stealth, `armor ${id}: same Strength and Stealth`, true);
    check(e.ac.bonus === (e.category.id === 'shield'), `armor ${id}: only the Shield has a bonus instead of a base`, true);
    return {
      id,
      name: L(n.en, n.fr),
      category: e.category.id,
      ac: e.ac.ac,
      dexterity: e.ac.dexterity,
      dexterityMax: e.ac.dexterityMax,
      strength: e.strength,
      stealthDisadvantage: e.stealth,
      weight: mergeWeight(e.weight, f.weight, id, `armor ${id}`, check, ctx.exceptionsUsed),
      cost: mergePrice(e.cost, f.cost, `armor ${id}`, check) as Price,
    };
  });
  enRows.done();
  frRows.done();
  return { categories: ARMOR_CATEGORIES.map((c) => categories.get(c.id)).filter((c): c is ArmorCategory => c !== undefined), armors: armors.filter((a): a is Armor => a !== null) };
}

// ---------------------------------------------------------------------------

/** Pairs the variants of an item by the names of `names.ts`; the printed names must be those names (first letter apart). */
function pairVariants<T extends { name: string }>(
  enList: readonly T[],
  frList: readonly T[],
  names: readonly VariantName[],
  what: string,
  check: Check,
): { name: VariantName; en: T; fr: T }[] {
  const e = new Rows(enList.map((v) => ({ ...v, name: ucfirst(v.name) })), `${what} EN`, check);
  const f = new Rows(frList.map((v) => ({ ...v, name: ucfirst(v.name) })), `${what} FR`, check);
  check(enList.length === names.length && frList.length === names.length, `${what}: ${enList.length} / ${frList.length} variants, ${names.length} expected`, names.length === 0);
  const out = names.flatMap((n) => {
    const a = e.take(n.en);
    const b = f.take(n.fr);
    return a && b ? [{ name: n, en: a as unknown as T, fr: b as unknown as T }] : [];
  });
  e.done(names.length === 0);
  f.done(names.length === 0);
  return out;
}

export function mergeTools(en: RawEquipment, fr: RawEquipment, ctx: MergeContext): Tool[] {
  const { check } = ctx;
  const enRows = new Rows<RawTool>(en.tools, 'tools EN', check);
  const frRows = new Rows<RawTool>(fr.tools, 'tools FR', check);
  const out = TOOLS.map((n): Tool | null => {
    const id = slug(n.en);
    const e = enRows.take(n.en);
    const f = frRows.take(n.fr);
    if (!e || !f) return null;
    check(e.family === n.family && f.family === n.family, `tool ${id}: family ${e.family} / ${f.family}, ${n.family} expected`, true);
    check(e.ability === f.ability, `tool ${id}: same ability (${e.ability} / ${f.ability})`, true);
    check((e.craft === null) === (f.craft === null), `tool ${id}: Craft line in both languages or in none`, true);
    check((n.variants?.length ?? 0) === e.variants.length && e.variants.length === f.variants.length, `tool ${id}: ${e.variants.length} / ${f.variants.length} variants, ${n.variants?.length ?? 0} expected`, true);
    const variants = pairVariants(e.variants, f.variants, n.variants ?? [], `tool ${id} variants`, check).map(({ name, en: ve, fr: vf }): ToolVariant => {
      const vid = slug(name.en);
      check((ve.weight === null) === (vf.weight === null), `tool ${id}/${vid}: weight in both languages or in none`, true);
      return {
        id: vid,
        name: L(name.en, name.fr),
        cost: mergePrice(ve.cost, vf.cost, `tool ${id}/${vid}`, check) as Price,
        weight: ve.weight && vf.weight ? mergeWeight(ve.weight, vf.weight, `${id}/${vid}`, `tool ${id}/${vid}`, check, ctx.exceptionsUsed) : null,
      };
    });
    check((e.cost === null) === (variants.length > 0), `tool ${id}: a price that varies means variants`, true);
    return {
      id,
      name: L(n.en, n.fr),
      family: n.family,
      cost: mergePrice(e.cost, f.cost, `tool ${id}`, check),
      weight: mergeWeight(e.weight, f.weight, id, `tool ${id}`, check, ctx.exceptionsUsed),
      ability: e.ability,
      utilize: L(e.utilize, f.utilize),
      craft: e.craft !== null && f.craft !== null ? L(e.craft, f.craft) : null,
      variants,
    };
  });
  enRows.done();
  frRows.done();
  return out.filter((t): t is Tool => t !== null);
}

// ---------------------------------------------------------------------------

/** Names under which a gear item is met in a pack: its names and the extra forms of `names.ts`, lower case. */
export function packForms(g: GearName, lang: Lang): string[] {
  return [g[lang].toLowerCase(), ...(lang === 'fr' && g.tableFr ? [g.tableFr.toLowerCase()] : []), ...(g.forms?.[lang] ?? [])];
}

const VARIANT_TABLE: Record<string, keyof RawEquipment['variantTables']> = {
  ammunition: 'ammunition',
  'arcane-focus': 'arcane',
  'druidic-focus': 'druidic',
  'holy-symbol': 'holy',
};

export function mergeGear(en: RawEquipment, fr: RawEquipment, ctx: MergeContext): Gear[] {
  const { check } = ctx;
  const enRows = new Rows<RawGear>(en.gear, 'gear EN', check);
  const frRows = new Rows<RawGear>(fr.gear, 'gear FR', check);
  const enDesc = new Rows<RawDescription>(en.descriptions, 'gear descriptions EN', check);
  const frDesc = new Rows<RawDescription>(fr.descriptions, 'gear descriptions FR', check);
  const ids = GEAR.map((g) => slug(g.en));
  check(new Set(ids).size === ids.length, 'gear ids are unique');
  // Names a pack may use must point at one item only.
  for (const lang of ['en', 'fr'] as const) {
    const seen = new Map<string, string>();
    for (const g of GEAR) {
      for (const form of packForms(g, lang)) {
        const other = seen.get(form);
        check(other === undefined || other === g.en, `pack form "${form}" (${lang}) names ${g.en} and ${other}`, true);
        seen.set(form, g.en);
      }
    }
  }

  const gear = GEAR.map((n): Gear | null => {
    const id = slug(n.en);
    const e = enRows.take(n.en);
    const f = frRows.take(n.tableFr ?? n.fr);
    const scroll = id.startsWith('spell-scroll-');
    const de = enDesc.take(scroll ? 'Spell Scroll' : n.en);
    const df = frDesc.take(scroll ? 'Parchemin de sort' : n.fr);
    if (!e || !f || !de || !df) return null;
    const cost = mergePrice(e.cost, f.cost, `gear ${id}`, check);
    if (scroll) {
      const which = id === 'spell-scroll-cantrip' ? 0 : 1;
      const expected = e.cost;
      const printed = [values.price(de.scrollPrices?.[which] ?? '', 'en'), values.price(df.scrollPrices?.[which] ?? '', 'fr')];
      check(sameJson(printed[0], expected) && sameJson(printed[1], expected), `gear ${id}: the Spell Scroll heading prints the price of the table`, true);
    } else {
      check(sameJson(de.cost, e.cost) && sameJson(df.cost, f.cost), `gear ${id}: the heading prints the price of the table (${JSON.stringify(de.cost)} / ${JSON.stringify(e.cost)})`, true);
    }
    const weight = mergeWeight(e.weight, f.weight, id, `gear ${id}`, check, ctx.exceptionsUsed);
    let variants: GearVariant[] = [];
    const tableKey = VARIANT_TABLE[id];
    check((n.variants !== undefined) === (tableKey !== undefined), `gear ${id}: variants and variant table go together`, true);
    if (n.variants && tableKey) {
      variants = pairVariants(en.variantTables[tableKey], fr.variantTables[tableKey], n.variants, `gear ${id} variants`, check).map(({ name, en: ve, fr: vf }): GearVariant => {
        const vid = slug(name.en);
        const note = name.note;
        check(
          (ve.note === null) === (note === undefined) && (vf.note === null) === (note === undefined) && (note === undefined || (ve.note === note.en && vf.note === note.fr)),
          `gear ${id}/${vid}: note "${ve.note}" / "${vf.note}"`,
          true,
        );
        check(ve.amount === vf.amount, `gear ${id}/${vid}: same amount`, true);
        const storage = ve.storage === null ? null : AMMUNITION_STORAGE.find((s) => s.en === ve.storage && s.fr === vf.storage)?.id ?? null;
        check((ve.storage === null) === (storage === null), `gear ${id}/${vid}: storage "${ve.storage}" / "${vf.storage}" is one of names.ts`, true);
        return {
          id: vid,
          name: L(name.en, name.fr),
          note: note ? L(note.en, note.fr) : null,
          weight: mergeWeight(ve.weight, vf.weight, `${id}/${vid}`, `gear ${id}/${vid}`, check, ctx.exceptionsUsed),
          cost: mergePrice(ve.cost, vf.cost, `gear ${id}/${vid}`, check) as Price,
          amount: ve.amount,
          storage,
        };
      });
    }
    check((cost === null) === (variants.length > 0), `gear ${id}: a price that varies means variants`, true);

    return {
      id,
      name: L(n.en, n.fr),
      weight,
      cost,
      magic: n.magic === true,
      text: L(ctx.cleaner.clean(de.text, 'en'), ctx.cleaner.clean(df.text, 'fr')),
      variants,
      pack: null,
    };
  });
  enRows.done();
  frRows.done();
  enDesc.done();
  frDesc.done();
  const result = gear.filter((g): g is Gear => g !== null);

  // Each table of the gear section is printed once, wherever the page layout puts it.
  for (const raw of [en, fr]) {
    const printed = raw.descriptions.flatMap((d) => d.tables).sort();
    check(printed.length === 5 && new Set(printed).size === 5, `gear section (${raw.lang}): 5 different tables in the descriptions, ${printed.length} met`);
  }

  // Packs: the same items in both languages, and the price and weight of the pack are those of its contents.
  const byId = new Map(result.map((g) => [g.id, g]));
  const formsOf = (lang: Lang): Map<string, string> => new Map(GEAR.flatMap((g) => packForms(g, lang).map((form): [string, string] => [form, slug(g.en)])));
  const forms = { en: formsOf('en'), fr: formsOf('fr') };
  const packOf = (d: RawDescription, lang: Lang, id: string): PackItem[] =>
    (d.pack ?? []).map((p) => {
      const item = forms[lang].get(p.noun.toLowerCase());
      check(item !== undefined, `pack ${id} (${lang}): "${p.noun}" is a known item`, true);
      return { item: item ?? p.noun, quantity: p.quantity, unit: p.unit };
    });
  const key = (p: PackItem) => `${p.item}|${p.quantity}|${p.unit}`;
  for (const g of result) {
    const n = GEAR.find((x) => slug(x.en) === g.id) as GearName;
    const de = en.descriptions.find((d) => d.name === n.en);
    const df = fr.descriptions.find((d) => d.name === n.fr);
    check((de?.pack === null || de?.pack === undefined) === (df?.pack === null || df?.pack === undefined), `gear ${g.id}: a pack in both languages or in none`, true);
    if (!de?.pack || !df?.pack) continue;
    const items = packOf(de, 'en', g.id);
    const other = packOf(df, 'fr', g.id);
    check(sameJson(items.map(key).sort(), other.map(key).sort()), `pack ${g.id}: same items in both languages`, true);
    g.pack = items;
    let cp = 0;
    let lb = 0;
    for (const p of items) {
      const item = byId.get(p.item);
      if (!item || item.cost === null) continue;
      cp += p.quantity * values.priceInCopper(item.cost);
      lb += p.quantity * (item.weight.lb ?? 0);
    }
    const printed = g.cost === null ? NaN : values.priceInCopper(g.cost);
    const exception = PACK_PRICE_EXCEPTIONS.find((e) => e.id === g.id);
    if (exception) {
      check(cp === exception.sumCp && printed !== cp, `pack ${g.id}: the contents add up to ${cp} CP, the SRD prints ${printed} CP (reviewed: ${exception.why})`);
      ctx.exceptionsUsed.add(`pack-price:${g.id}`);
    } else check(cp === printed, `pack ${g.id}: the price (${JSON.stringify(g.cost)}) is the sum of its contents (${cp} CP)`);
    check(g.weight.lb !== null && Math.abs(lb - g.weight.lb) < 1e-9, `pack ${g.id}: the weight (${g.weight.lb} lb) is the sum of its contents (${lb} lb)`);
  }
  return result;
}

export { type RawPrice };
