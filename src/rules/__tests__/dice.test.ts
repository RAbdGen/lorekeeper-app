import { deathSaveOutcome, findDice, formatFormula, rollD20, rollFormula } from '../dice';

/** Dice that fall on the given faces of a die with `sides` sides, in order. */
const faces = (sides: number, ...values: number[]) => () => (values.shift()! - 1) / sides;
const found = (text: string) => findDice(text).map((f) => formatFormula(f));

describe('d20', () => {
  it('keeps one die, the best or the worst', () => {
    expect(rollD20(5, 'normal', faces(20, 14))).toEqual({ dice: [14], natural: 14, bonus: 5, total: 19 });
    expect(rollD20(-1, 'advantage', faces(20, 3, 17))).toEqual({ dice: [3, 17], natural: 17, bonus: -1, total: 16 });
    expect(rollD20(0, 'disadvantage', faces(20, 3, 17)).natural).toBe(3);
  });

  it('stays between 1 and 20 and reaches both ends', () => {
    expect(rollD20(0, 'normal', () => 0).natural).toBe(1);
    expect(rollD20(0, 'normal', () => 0.999999).natural).toBe(20);
    const seen = new Set(Array.from({ length: 4000 }, () => rollD20(0).natural));
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('reads a death save', () => {
    expect([1, 9, 10, 19, 20].map(deathSaveOutcome)).toEqual(['natural1', 'failure', 'success', 'success', 'natural20']);
  });
});

describe('dice in a text', () => {
  it.each([
    ['1d8+3', ['1d8 + 3']],
    ['1D8 + 3 tranchants', ['1d8 + 3']],
    ['2d6+1d4 − 1', ['2d6 + 1d4 − 1']],
    ['d12', ['1d12']],
    ['1d8/1d10+3', ['1d8', '1d10 + 3']],
    ['1d8+3 tranchants et 1d6 feu', ['1d8 + 3', '1d6']],
    ['1d8+3 feu, portée 6-18 m', ['1d8 + 3']],
    ['1d6 - 2 cibles', ['1d6 − 2']],
    ['5', []],
    ['', []],
    ['pied6, 0d6, 1d1', []],
  ])('%s', (text, expected) => expect(found(text)).toEqual(expected));

  it('doubles the dice of a critical hit, not the constant', () => {
    const [formula] = findDice('2d6+3');
    expect(formatFormula(formula, true)).toBe('4d6 + 3');
    expect(rollFormula(formula, true, faces(6, 1, 2, 3, 4))).toEqual({ dice: [{ values: [1, 2, 3, 4], sign: 1 }], constant: 3, total: 13 });
  });

  it('never goes below 0', () => {
    expect(rollFormula(findDice('1d4-3')[0], false, faces(4, 1)).total).toBe(0);
  });
});
