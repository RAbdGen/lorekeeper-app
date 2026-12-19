import { findLabel, toBoxes, toInt, valueAbove } from '../layout';

describe('toInt', () => {
  it.each([
    ['12', 12],
    ['+3', 3],
    ['-1', -1],
    ['−1', -1],
    ['6 500', 6500],
    ['6 500', 6500],
    ['6 500', 6500],
    ['6 500', 6500],
    ['1,250', 1250],
    ['1.250', 1250],
    ['1 250 000', 1250000],
    ['  42  ', 42],
  ])('reads %j as %d', (raw, expected) => {
    expect(toInt(raw)).toBe(expected);
  });

  it.each([['1,5'], ['12 5'], ['1 25'], ['abc'], [''], ['1,2500'], ['+'], [null], [undefined]])('does not read %j', (raw) => {
    expect(toInt(raw as string | null | undefined)).toBeNull();
  });
});

describe('valueAbove', () => {
  const item = (str: string, x: number, y: number, fontSize: number) => ({ str, x, y, fontSize, width: str.length * fontSize * 0.5 });

  it('returns the value above a label, and null when only the label of the row above is there', () => {
    const items = toBoxes([item('Elfe', 10, 40, 6.6), item('RACE', 10, 50, 5.4), item('CLASSE', 10, 30, 5.4)]);
    expect(valueAbove(items, findLabel(items, 'RACE'))).toBe('Elfe');
    const empty = toBoxes([item('RACE', 10, 50, 5.4), item('CLASSE', 10, 30, 5.4)]);
    expect(valueAbove(empty, findLabel(empty, 'RACE'))).toBeNull();
  });

  it('keeps an upper-case value that is bigger than its label', () => {
    const items = toBoxes([item('CA', 10, 40, 12), item('CA', 10, 50, 6)]);
    expect(valueAbove(items, items[1])).toBe('CA');
  });
});
