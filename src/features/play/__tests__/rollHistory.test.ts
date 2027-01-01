import { addRoll, MAX_ROLLS, readRolls, ROLL_HISTORY_KEY, saveRolls, type RollEntry } from '../rollHistory';

const entry = (total: number): RollEntry => ({ characterId: 1, at: total, title: 'Jet test', total, detail: `d20 (${total})` });

it('keeps the last rolls, the newest first, and reads them back', async () => {
  const values = new Map<string, string>();
  const storage = { getItemSync: (k: string) => values.get(k) ?? null, setItem: async (k: string, v: string) => void values.set(k, v) };
  let rolls = readRolls(storage);
  expect(rolls).toEqual([]);
  for (let i = 0; i < MAX_ROLLS + 5; i += 1) rolls = addRoll(rolls, entry(i));
  expect([rolls.length, rolls[0].total]).toEqual([MAX_ROLLS, MAX_ROLLS + 4]);
  await saveRolls(storage, rolls);
  expect(readRolls(storage)).toEqual(rolls);
  values.set(ROLL_HISTORY_KEY, JSON.stringify([entry(3), { total: 'x' }, null]));
  expect(readRolls(storage)).toEqual([entry(3)]);
  values.set(ROLL_HISTORY_KEY, '{');
  expect(readRolls(storage)).toEqual([]);
});

it('never fails with the storage', async () => {
  const broken = { getItemSync: () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); } };
  expect(readRolls(broken)).toEqual([]);
  await expect(saveRolls(broken, [entry(1)])).resolves.toBeUndefined();
});
