import { ABILITIES } from '../abilities';
import {
  POINT_BUY_BUDGET,
  STANDARD_ARRAY,
  assignStandard,
  emptyScores,
  pointBuyMove,
  pointBuySpent,
  pointCost,
  scoresProblem,
  startScores,
  type Scores,
} from '../abilityGeneration';

const scores = (values: number[]): Scores => Object.fromEntries(ABILITIES.map((a, i) => [a, values[i]])) as Scores;

describe('point buy (SRD 5.2.1 point cost table)', () => {
  it('costs 0 at 8, 5 at 13, 7 at 14 and 9 at 15, nothing outside 8-15', () => {
    expect([8, 9, 10, 11, 12, 13, 14, 15].map(pointCost)).toEqual([0, 1, 2, 3, 4, 5, 7, 9]);
    expect([7, 16, 0].map(pointCost)).toEqual([null, null, null]);
  });

  it('is 27 points at most', () => {
    expect(pointBuySpent(startScores('pointBuy'))).toBe(0);
    expect(scoresProblem('pointBuy', scores([15, 15, 15, 8, 8, 8]))).toBeNull(); // exactly 27
    expect(pointBuySpent(scores([15, 15, 15, 8, 8, 8]))).toBe(POINT_BUY_BUDGET);
    expect(scoresProblem('pointBuy', scores([15, 15, 15, 9, 8, 8]))).toBe('overBudget'); // 28
    expect(scoresProblem('pointBuy', scores([16, 8, 8, 8, 8, 8]))).toBe('invalid');
    expect(scoresProblem('pointBuy', scores([7, 8, 8, 8, 8, 8]))).toBe('invalid');
    expect(scoresProblem('pointBuy', emptyScores())).toBe('incomplete');
  });

  it('moves one point at a time, within the range and the budget', () => {
    const start = startScores('pointBuy');
    expect(pointBuyMove(start, 'strength', -1)).toBeNull();
    expect(pointBuyMove(start, 'strength', 1)).toMatchObject({ strength: 9 });
    const full = scores([15, 15, 15, 8, 8, 8]);
    expect(pointBuyMove(full, 'intelligence', 1)).toBeNull(); // 28 points
    expect(pointBuyMove(full, 'strength', 1)).toBeNull(); // 16
    expect(pointBuyMove(full, 'strength', -1)).toMatchObject({ strength: 14 });
    expect(pointBuyMove(emptyScores(), 'strength', 1)).toBeNull();
  });
});

describe('standard array', () => {
  it('is complete when every score is used once, in any order', () => {
    expect(scoresProblem('standard', scores([8, 10, 12, 13, 14, 15]))).toBeNull();
    expect(scoresProblem('standard', scores([15, 14, 13, 12, 10, 10]))).toBe('invalid');
    expect(scoresProblem('standard', scores([15, 14, 13, 12, 10, 9]))).toBe('invalid');
    expect(scoresProblem('standard', { ...scores([15, 14, 13, 12, 10, 8]), charisma: null })).toBe('incomplete');
    expect([...STANDARD_ARRAY]).toEqual([15, 14, 13, 12, 10, 8]);
  });

  it('gives a score to one ability only, and a second tap frees it', () => {
    let s = assignStandard(emptyScores(), 'strength', 15);
    s = assignStandard(s, 'dexterity', 15);
    expect(s).toMatchObject({ strength: null, dexterity: 15 });
    expect(assignStandard(s, 'dexterity', 15).dexterity).toBeNull();
  });
});

describe('manual scores', () => {
  it('are 3 to 18', () => {
    expect(scoresProblem('manual', startScores('manual'))).toBeNull();
    expect(scoresProblem('manual', scores([18, 3, 10, 10, 10, 10]))).toBeNull();
    expect(scoresProblem('manual', scores([19, 10, 10, 10, 10, 10]))).toBe('invalid');
    expect(scoresProblem('manual', scores([2, 10, 10, 10, 10, 10]))).toBe('invalid');
    expect(scoresProblem('manual', scores([10.5, 10, 10, 10, 10, 10]))).toBe('invalid');
  });
});
