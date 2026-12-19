import type { Armor, ArmorCategory, CoinId, Donning, Price } from '../../../src/data/equipment.ts';
import type { Lang } from './docs.ts';
import { ABILITY_WORDS, AMMUNITION_WORDS, ARMOR_CATEGORIES, COINS, DAMAGE_TYPES, PROPERTIES } from './names.ts';

/**
 * Reads the values printed in the tables (prices, weights, dice, properties,
 * Armor Class). Each reader gets the text of one cell and fails on anything it
 * does not understand: a shifted cell is an error, never a guess.
 */

function match(re: RegExp, text: string, what: string): RegExpExecArray {
  const m = re.exec(text);
  if (!m) throw new Error(`${what} not understood: "${text}"`);
  return m;
}

const COIN_BY_ABBREVIATION: Record<Lang, Map<string, CoinId>> = {
  en: new Map(COINS.map((c) => [c.abbreviation.en, c.id])),
  fr: new Map(COINS.map((c) => [c.abbreviation.fr, c.id])),
};

const VARIES: Record<Lang, RegExp> = { en: /^Varies$/, fr: /^[Vv]ariable$/ };

/** "1,500 GP", "1 500 po": null for "Varies". */
export function price(text: string, lang: Lang): Price | null {
  if (VARIES[lang].test(text)) return null;
  const m = match(lang === 'en' ? /^(\d{1,3}(?:,\d{3})*) ([A-Z]{2})$/ : /^(\d{1,3}(?: \d{3})*) ([a-z]{2})$/, text, 'price');
  const coin = COIN_BY_ABBREVIATION[lang].get(m[2]);
  if (!coin) throw new Error(`unknown coin in "${text}"`);
  return { amount: Number(m[1].replace(/[, ]/g, '')), coin };
}

export interface RawWeight {
  lb: number | null;
  kind: 'fixed' | 'none' | 'varies';
  text: string;
}

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 };

/** "58½ lb.", "1/4 lb.", "2,5 kg", "250 g", "—", "Varies": the weight in pounds (a French weight is converted, 1 lb = 0.5 kg). */
export function weight(text: string, lang: Lang): RawWeight {
  if (text === '—') return { lb: null, kind: 'none', text };
  if (VARIES[lang].test(text)) return { lb: null, kind: 'varies', text };
  if (lang === 'fr') {
    const m = match(/^(\d+(?:,\d+)?) (kg|g)$/, text, 'weight');
    const value = toNumber(m[1]);
    return { lb: round(m[2] === 'kg' ? value * 2 : value / 500), kind: 'fixed', text };
  }
  const frac = /^(\d+)\/(\d+) lb\.$/.exec(text);
  if (frac) return { lb: round(Number(frac[1]) / Number(frac[2])), kind: 'fixed', text };
  const m = match(/^(\d+)([½¼¾])? lb\.(?: \(full\))?$/, text, 'weight');
  return { lb: round(Number(m[1]) + (m[2] ? FRACTIONS[m[2]] : 0)), kind: 'fixed', text };
}

const round = (n: number): number => Math.round(n * 10000) / 10000;

export interface Dice {
  dice: string;
  type: (typeof DAMAGE_TYPES)[number]['id'];
}

/** "1d8 Piercing", "1 perforant". */
export function damage(text: string, lang: Lang): Dice {
  const m = match(/^(\d+d\d+|\d+) (\p{L}+)$/u, text, 'damage');
  const type = DAMAGE_TYPES.find((t) => (lang === 'en' ? t.en === m[2] : t.fr.includes(m[2])));
  if (!type) throw new Error(`unknown damage type in "${text}"`);
  return { dice: m[1], type: type.id };
}

const toNumber = (text: string): number => Number(text.replace(',', '.'));

export interface ParsedProperty {
  id: string;
  /** Printed range, in the unit of the language (feet or metres), and as printed ("7,50/30"). */
  range: [number, number] | null;
  rangeText: string | null;
  /** The word printed after the range of an Ammunition property ("Bolt", "carreaux"). */
  ammunitionWord: string | null;
  versatile: string | null;
  unlessMounted: boolean;
}

/** Splits at the commas that are outside the parentheses. */
export function splitTopLevel(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') depth -= 1;
    else if (text[i] === ',' && depth === 0) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(text.slice(start).trim());
  return out;
}

/**
 * The Properties column: "Finesse, Light, Thrown (Range 20/60)", "Munitions (portée 24/96 ; carreaux)". `—` is none.
 * The range of an English weapon is in feet and the French one in metres, they are compared by the caller.
 */
export function properties(text: string, lang: Lang): ParsedProperty[] {
  if (text === '—') return [];
  return splitTopLevel(text).map((part) => {
    const m = match(/^([\p{L}-]+(?: [\p{L}]+)?)(?: \((.+)\))?$/u, part, 'property');
    const def = PROPERTIES.find((p) => p.listed && p[lang] === m[1]);
    if (!def) throw new Error(`unknown weapon property "${m[1]}" in "${text}"`);
    const out: ParsedProperty = { id: def.id, range: null, rangeText: null, ammunitionWord: null, versatile: null, unlessMounted: false };
    const arg = m[2];
    const rangeRe = lang === 'en' ? /^Range (\d+)\/(\d+)(?:; (\p{L}+))?$/u : /^portée (\d+(?:,\d+)?)\/(\d+(?:,\d+)?)(?: ; (\p{L}+))?$/u;
    if (def.id === 'thrown' || def.id === 'ammunition') {
      const r = match(rangeRe, arg ?? '', `range of "${part}"`);
      out.range = [toNumber(r[1]), toNumber(r[2])];
      out.rangeText = `${r[1]}/${r[2]}`;
      if (def.id === 'ammunition') {
        if (!r[3]) throw new Error(`"${part}" names no ammunition`);
        out.ammunitionWord = r[3];
      } else if (r[3]) throw new Error(`"${part}": a thrown weapon has no ammunition`);
    } else if (def.id === 'versatile') {
      out.versatile = match(/^(\d+d\d+)$/, arg ?? '', `versatile damage of "${part}"`)[1];
    } else if (def.id === 'two-handed') {
      if (arg !== undefined) {
        if (arg !== (lang === 'en' ? 'unless mounted' : 'sauf à cheval')) throw new Error(`two-handed condition not understood: "${part}"`);
        out.unlessMounted = true;
      }
    } else if (arg !== undefined) throw new Error(`"${part}": no argument expected`);
    return out;
  });
}

/** Id of the ammunition a weapon fires, from the word printed and the French word of the same weapon (the English "Bullet" is two items). */
export function ammunitionId(en: string, fr: string): string {
  const found = AMMUNITION_WORDS.filter((a) => a.fr === fr);
  if (found.length !== 1 || found[0].en !== en) throw new Error(`ammunition "${en}" / "${fr}" does not match`);
  return found[0].id;
}

export interface ParsedAc {
  ac: number;
  dexterity: Armor['dexterity'];
  dexterityMax: number | null;
  /** The shield: its figure is a bonus, not a base. */
  bonus: boolean;
}

/** "11 + Dex modifier", "14 + Dex modifier (max 2)", "16", "+2". */
export function armorClass(text: string, lang: Lang): ParsedAc {
  const bonus = /^\+(\d+)$/.exec(text);
  if (bonus) return { ac: Number(bonus[1]), dexterity: 'none', dexterityMax: null, bonus: true };
  const m = match(lang === 'en' ? /^(\d+)(?: \+ Dex modifier(?: \(max (\d)\))?)?$/ : /^(\d+)(?: \+ modificateur de Dex(?: \(max (\d)\))?)?$/, text, 'Armor Class');
  const withDex = text.includes('Dex');
  return { ac: Number(m[1]), dexterity: !withDex ? 'none' : m[2] ? 'max' : 'full', dexterityMax: m[2] ? Number(m[2]) : null, bonus: false };
}

/** "Str 13", "For 15", "—". */
export function strength(text: string, lang: Lang): number | null {
  if (text === '—') return null;
  return Number(match(lang === 'en' ? /^Str (\d+)$/ : /^For (\d+)$/, text, 'Strength')[1]);
}

/** "Disadvantage", "Désavantage", "—". */
export function stealth(text: string, lang: Lang): boolean {
  if (text === '—') return false;
  if (text !== (lang === 'en' ? 'Disadvantage' : 'Désavantage')) throw new Error(`Stealth not understood: "${text}"`);
  return true;
}

const donning = (text: string): Donning => {
  const minutes = /^(\d+) [Mm]inutes?$/.exec(text);
  if (minutes) return { minutes: Number(minutes[1]), action: null };
  throw new Error(`time to don not understood: "${text}"`);
};

/** The title of a group of armor: "Medium Armor (5 Minutes to Don and 1 Minute to Doff)". */
export function armorCategory(title: string, lang: Lang): Omit<ArmorCategory, 'name'> & { printedName: string; id: ArmorCategory['id'] } {
  const m = match(/^(.+?) \((.+)\)$/, title, 'armor category');
  const def = ARMOR_CATEGORIES.find((c) => c[lang] === m[1]);
  if (!def) throw new Error(`unknown armor category "${m[1]}"`);
  const time = m[2];
  let don: Donning;
  let doff: Donning;
  if (lang === 'en') {
    const utilize = time === 'Utilize Action to Don or Doff';
    const both = /^(\d+ Minutes?) to Don or Doff$/.exec(time);
    const split = /^(\d+ Minutes?) to Don and (\d+ Minutes?) to Doff$/.exec(time);
    if (utilize) don = doff = { minutes: null, action: 'utilize' };
    else if (both) don = doff = donning(both[1]);
    else if (split) [don, doff] = [donning(split[1]), donning(split[2])];
    else throw new Error(`time to don not understood: "${time}"`);
  } else {
    const utilize = time === 's’enfile ou se retire au prix de l’action Utilisation';
    const both = /^s’enfile ou se retire en (\d+ minutes?)$/.exec(time);
    const split = /^s’enfile en (\d+ minutes?), se retire en (\d+ minutes?)$/.exec(time);
    if (utilize) don = doff = { minutes: null, action: 'utilize' };
    else if (both) don = doff = donning(both[1]);
    else if (split) [don, doff] = [donning(split[1]), donning(split[2])];
    else throw new Error(`time to don not understood: "${time}"`);
  }
  return { id: def.id, printedName: m[1], don, doff, text: { en: '', fr: '' } };
}

export const abilityOf = (word: string, lang: Lang): (typeof ABILITY_WORDS)[number]['id'] => {
  const found = ABILITY_WORDS.find((a) => a[lang] === word);
  if (!found) throw new Error(`unknown ability "${word}"`);
  return found.id;
};

/** Value of a price in copper pieces. */
export const priceInCopper = (p: Price): number => p.amount * (COINS.find((c) => c.id === p.coin)?.valueCp ?? NaN);
