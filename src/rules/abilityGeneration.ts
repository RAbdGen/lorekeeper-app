import { ABILITIES, type Ability } from './abilities';

/**
 * The three ways to set the ability scores of a new character (SRD 5.2.1, "Character Creation", step 3:
 * Standard Array, Random Generation, Point Cost). `manual` covers the random method and any score
 * the table agreed on: the rules do not check it beyond the range of a rolled score.
 */
export const ABILITY_METHODS = ['standard', 'pointBuy', 'manual'] as const;
export type AbilityMethod = (typeof ABILITY_METHODS)[number];

/** Standard Array: 15, 14, 13, 12, 10, 8, each score once. */
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

/** Point Cost: 27 points, scores from 8 to 15 (SRD 5.2.1 "Ability Score Point Cost" table). */
export const POINT_BUY_BUDGET = 27;
export const POINT_BUY_MIN = 8;
export const POINT_BUY_MAX = 15;
const POINT_COST: Readonly<Record<number, number>> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };

/** Random generation: 4d6 drop the lowest gives 3 to 18. */
export const MANUAL_MIN = 3;
export const MANUAL_MAX = 18;

/** Points a score costs; null outside 8–15. */
export function pointCost(score: number): number | null {
  return POINT_COST[score] ?? null;
}

export type Scores = Record<Ability, number | null>;

export const emptyScores = (value: number | null = null): Scores =>
  Object.fromEntries(ABILITIES.map((a) => [a, value])) as Scores;

/** The scores a method starts from. */
export function startScores(method: AbilityMethod): Scores {
  return emptyScores(method === 'standard' ? null : method === 'pointBuy' ? POINT_BUY_MIN : 10);
}

/** Points spent; null when a score is missing or outside 8–15. */
export function pointBuySpent(scores: Scores): number | null {
  let total = 0;
  for (const ability of ABILITIES) {
    const score = scores[ability];
    const cost = score === null ? null : pointCost(score);
    if (cost === null) return null;
    total += cost;
  }
  return total;
}

export type ScoresProblem = 'incomplete' | 'invalid' | 'overBudget';

/** What is wrong with the scores of a method, null when they are complete and allowed. */
export function scoresProblem(method: AbilityMethod, scores: Scores): ScoresProblem | null {
  const values = ABILITIES.map((a) => scores[a]);
  if (method === 'standard') {
    if (values.some((v) => v === null)) return 'incomplete';
    const sorted = [...values].sort((a, b) => (b as number) - (a as number));
    return STANDARD_ARRAY.every((v, i) => sorted[i] === v) ? null : 'invalid';
  }
  if (values.some((v) => v === null)) return 'incomplete';
  if (method === 'manual') return values.every((v) => Number.isInteger(v) && (v as number) >= MANUAL_MIN && (v as number) <= MANUAL_MAX) ? null : 'invalid';
  const spent = pointBuySpent(scores);
  if (spent === null) return 'invalid';
  return spent > POINT_BUY_BUDGET ? 'overBudget' : null;
}

/** Gives a value of the standard array to an ability; the ability that had it loses it, a second tap frees it. */
export function assignStandard(scores: Scores, ability: Ability, value: number): Scores {
  const next = { ...scores };
  if (scores[ability] === value) {
    next[ability] = null;
    return next;
  }
  for (const other of ABILITIES) if (next[other] === value) next[other] = null;
  next[ability] = value;
  return next;
}

/**
 * One point more or less on an ability, by the rules of the point cost: from 8 to 15, within the budget.
 * Null when the move is not allowed.
 */
export function pointBuyMove(scores: Scores, ability: Ability, delta: 1 | -1): Scores | null {
  const score = scores[ability];
  if (score === null) return null;
  const target = score + delta;
  if (pointCost(target) === null) return null;
  const next = { ...scores, [ability]: target };
  const spent = pointBuySpent(next);
  return spent !== null && spent <= POINT_BUY_BUDGET ? next : null;
}
