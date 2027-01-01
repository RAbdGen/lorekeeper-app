import { createCharacter, updateCharacter } from '../../../db/characters';
import { migrateDatabase } from '../../../db/migrate';
import { changeVitals, restorePlaySnapshot, takePlaySnapshot, type PlaySnapshot } from '../../../db/play';
import { expendSpellSlot } from '../../../db/spellSlots';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { readUndo, saveUndo, UNDO_KEY, type UndoStep } from '../undoHistory';

const memory = () => {
  const values = new Map<string, string>();
  return { values, getItemSync: (k: string) => values.get(k) ?? null, setItem: async (k: string, v: string) => void values.set(k, v) };
};

it('undoes after coming back, unless the character was changed elsewhere', async () => {
  const db = new NodeSqliteDatabase();
  await migrateDatabase(db);
  try {
    const storage = memory();
    const { id } = await createCharacter(db, { name: 'Tamsin', hpMax: 20, hpCurrent: 20, classes: [{ classId: 'wizard', level: 3 }] });
    const steps: UndoStep[] = [];
    const act = async (text: string, action: () => Promise<unknown>) => {
      steps.push({ text, before: await takePlaySnapshot(db, id) });
      await action();
      await saveUndo(storage, { characterId: id, steps, after: await takePlaySnapshot(db, id) });
    };
    await act('hit', () => changeVitals(db, id, { kind: 'damage', amount: 7 }));
    await act('cast', () => expendSpellSlot(db, id, 2));
    const now = () => takePlaySnapshot(db, id);
    const back = readUndo(storage, id, await now());
    expect(back.map((s) => s.text)).toEqual(['hit', 'cast']);
    expect(readUndo(storage, id + 1, await now())).toEqual([]);

    await restorePlaySnapshot(db, id, back[1].before);
    await saveUndo(storage, { characterId: id, steps: back.slice(0, 1), after: await now() });
    expect(readUndo(storage, id, await now()).map((s) => s.text)).toEqual(['hit']);

    // Another name does not matter, other Hit Points do.
    await updateCharacter(db, id, { name: 'Tamsin II' });
    expect(readUndo(storage, id, await now())).toHaveLength(1);
    await updateCharacter(db, id, { hpCurrent: 5 });
    expect(readUndo(storage, id, await now())).toEqual([]);
  } finally {
    db.close();
  }
});

it('keeps the last characters only, and never fails', async () => {
  const storage = memory();
  const after = { slots: [] } as unknown as PlaySnapshot;
  for (let characterId = 1; characterId <= 7; characterId += 1) await saveUndo(storage, { characterId, steps: [{ text: 'x', before: after }], after });
  expect([1, 2, 3, 7].map((id) => readUndo(storage, id, after).length)).toEqual([0, 0, 1, 1]);
  for (const bad of ['{', '3', '[null, {"characterId":7}]']) {
    storage.values.set(UNDO_KEY, bad);
    expect(readUndo(storage, 7, after)).toEqual([]);
  }
  const broken = { getItemSync: () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); } };
  expect(readUndo(broken, 1, after)).toEqual([]);
  await expect(saveUndo(broken, { characterId: 1, steps: [], after })).resolves.toBeUndefined();
});
