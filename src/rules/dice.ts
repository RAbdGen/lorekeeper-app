import type { DeathSaveOutcome } from './vitals';

/** Dice of the free roller. */
export const DICE = [4, 6, 8, 10, 12, 20, 100] as const;

export type RollMode = 'normal' | 'advantage' | 'disadvantage';

/** Between 0 (included) and 1 (excluded), as `Math.random`. Given by the tests. */
export type Random = () => number;

const die = (sides: number, random: Random) => 1 + Math.floor(random() * sides);

export interface D20Roll {
  /** One die, or two with advantage or disadvantage. */
  dice: number[];
  /** The die kept. */
  natural: number;
  bonus: number;
  /** Dice added to it (Bless). Missing: none. */
  extra?: FormulaRoll['dice'];
  total: number;
}

export function rollD20(bonus: number, mode: RollMode = 'normal', random: Random = Math.random, terms: readonly DiceTerm[] = []): D20Roll {
  const dice = Array.from({ length: mode === 'normal' ? 1 : 2 }, () => die(20, random));
  const natural = mode === 'disadvantage' ? Math.min(...dice) : Math.max(...dice);
  if (terms.length === 0) return { dice, natural, bonus, total: natural + bonus };
  const extra = terms.map(({ count, sides, sign }) => ({ values: Array.from({ length: count }, () => die(sides, random)), sign }));
  return { dice, natural, bonus, extra, total: natural + bonus + sumOf(extra) };
}

export function deathSaveOutcome(natural: number): DeathSaveOutcome {
  if (natural === 20) return 'natural20';
  if (natural === 1) return 'natural1';
  return natural >= 10 ? 'success' : 'failure';
}

export interface DiceTerm {
  count: number;
  sides: number;
  sign: 1 | -1;
}

/** "2d6 + 1d4 + 3". */
export interface DiceFormula {
  terms: DiceTerm[];
  constant: number;
}

const MAX_COUNT = 99;
const MAX_SIDES = 1000;
const TERM = String.raw`(?:\d{1,2}\s*d\s*\d{1,4}|d\s*\d{1,4}|\d{1,3})`;
// A formula starts with dice; "d" must not be the end of a word ("pied6"), nor the number the start of one ("1d6x").
const FORMULA = new RegExp(String.raw`(?<![a-zà-ÿ\d])(?:\d{1,2}\s*)?d\s*\d{1,4}(?:\s*[+\-−–]\s*${TERM}(?![a-zà-ÿ\d]))*(?![a-zà-ÿ\d])`, 'gi');

/**
 * The dice in a free text: "1d8+3 tranchants" gives one formula, "1d8/1d10+3" or "1d8+3 et 1d6 feu" two. What is
 * not dice is ignored; a die without sides or a silly count too.
 */
export function findDice(text: string): DiceFormula[] {
  return [...text.matchAll(FORMULA)].flatMap(([match]) => {
    const terms: DiceTerm[] = [];
    let constant = 0;
    for (const [, sign, body] of match.replace(/\s+/g, '').matchAll(/([+\-−–]?)([^+\-−–]+)/g)) {
      const s = sign === '' || sign === '+' ? 1 : -1;
      const parts = /^(\d*)d(\d+)$/i.exec(body);
      if (parts) terms.push({ count: parts[1] === '' ? 1 : Number(parts[1]), sides: Number(parts[2]), sign: s });
      else constant += s * Number(body);
    }
    return terms.every((t) => t.count >= 1 && t.count <= MAX_COUNT && t.sides >= 2 && t.sides <= MAX_SIDES) ? [{ terms, constant }] : [];
  });
}

const signed = (value: string, sign: 1 | -1, first: boolean) => (first ? (sign === 1 ? value : `−${value}`) : ` ${sign === 1 ? '+' : '−'} ${value}`);

/** "2d6 + 3". A critical hit rolls the dice twice, not the constant. */
export function formatFormula({ terms, constant }: DiceFormula, critical = false): string {
  const dice = terms.map((t, i) => signed(`${critical ? t.count * 2 : t.count}d${t.sides}`, t.sign, i === 0)).join('');
  return constant === 0 ? dice : dice + signed(String(Math.abs(constant)), constant > 0 ? 1 : -1, dice === '');
}

export interface FormulaRoll {
  /** One list per term, in its order. */
  dice: { values: number[]; sign: 1 | -1 }[];
  constant: number;
  /** Never below 0. */
  total: number;
}

const sumOf = (dice: FormulaRoll['dice']): number => dice.reduce((total, t) => total + t.sign * t.values.reduce((a, b) => a + b, 0), 0);

/** Great Weapon Fighting: a 1 or a 2 is rolled again once (2014), or read as a 3 (2024). */
export type LowDice = 'reroll' | 'three';

export function rollFormula({ terms, constant }: DiceFormula, critical = false, random: Random = Math.random, low?: LowDice): FormulaRoll {
  const roll = (sides: number) => {
    const value = die(sides, random);
    return value > 2 || !low ? value : low === 'three' ? 3 : die(sides, random);
  };
  const dice = terms.map(({ count, sides, sign }) => ({
    values: Array.from({ length: critical ? count * 2 : count }, () => roll(sides)),
    sign,
  }));
  const sum = sumOf(dice) + constant;
  return { dice, constant, total: Math.max(0, sum) };
}

/** A bonus typed by the player: "1d6", "+2", "1d4+1". Null when it is not one; an empty text is none. */
export function parseBonus(text: string): DiceFormula | null {
  const typed = text.replace(/\s+/g, '').replace(/[−–]/g, '-');
  if (typed === '') return { terms: [], constant: 0 };
  if (/^[+-]?\d{1,3}$/.test(typed)) return { terms: [], constant: Number(typed) };
  if (!/^[+-]?\d{0,2}d\d{1,3}([+-](\d{0,2}d\d{1,3}|\d{1,3}))*$/i.test(typed)) return null;
  const [formula] = findDice(typed.replace(/^[+-]/, ''));
  if (!formula) return null;
  return typed.startsWith('-') ? { ...formula, terms: formula.terms.map((t, i) => (i === 0 ? { ...t, sign: -1 as const } : t)) } : formula;
}
