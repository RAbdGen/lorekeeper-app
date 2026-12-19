import type { SpellSlotState } from '../../../db/spellSlots';
import { bloodIntensity, bloodPath, castModes, isCritical, readPlayEffects, typeDigit } from '..';

const slots = (max: number[], used: number[] = [], pact: SpellSlotState['pact'] = null): SpellSlotState => ({
  slots: max.map((m, i) => ({
    level: (i + 1) as SpellSlotState['slots'][number]['level'],
    max: m,
    used: used[i] ?? 0,
    available: Math.max(0, m - (used[i] ?? 0)),
    overridden: false,
  })),
  pact,
});

it('bleeds only under half of the Hit Points, and beats from a quarter', () => {
  expect([20, 10, 5, 0].map((hp) => bloodIntensity(hp, 20))).toEqual([0, 0, 0.5, 1]);
  expect(bloodIntensity(0, 0)).toBe(0);
  expect([6, 5, 0].map((hp) => isCritical(hp, 20))).toEqual([false, true, true]);
});

it('draws a stable path with finite coordinates', () => {
  expect(bloodPath(400, 800, 14, 7)).toBe(bloodPath(400, 800, 14, 7));
  expect(bloodPath(400, 800, 14, 7)).not.toMatch(/NaN|undefined|Infinity/);
});

it('offers slots of the spell level and above, with the Pact Magic ones in order', () => {
  const pact = { level: 2 as const, max: 2, used: 2, available: 0, overridden: false };
  const modes = castModes({ level: 2, ritual: true }, slots([4, 3, 2, 0], [0, 3], pact));
  expect(modes).toEqual([
    { kind: 'slot', level: 2, available: 0, max: 3 },
    { kind: 'pact', level: 2, available: 0, max: 2 },
    { kind: 'slot', level: 3, available: 2, max: 2 },
    { kind: 'ritual' },
    { kind: 'noSlot' },
  ]);
  expect(castModes({ level: 0, ritual: false }, slots([4]))).toEqual([{ kind: 'cantrip' }]);
  expect(castModes({ level: 3, ritual: false }, slots([4], [], pact))).toEqual([{ kind: 'noSlot' }]);
});

it('types at most three digits', () => {
  expect([1, 2, 3, 4].reduce(typeDigit, 0)).toBe(123);
  expect(typeDigit(0, 0)).toBe(0);
});

it('keeps the effects on when the storage fails', () => {
  const storage = (read: () => string | null) => ({ getItemSync: read, setItem: async () => undefined });
  expect(readPlayEffects(storage(() => 'off'))).toBe('off');
  expect(readPlayEffects(storage(() => null))).toBe('on');
  expect(readPlayEffects(storage(() => { throw new Error('broken'); }))).toBe('on');
});
