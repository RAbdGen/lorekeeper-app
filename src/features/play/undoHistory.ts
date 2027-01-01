import type { PlaySnapshot } from '../../db/play';

/** An action of play mode, with what it takes to undo it. */
export interface UndoStep {
  text: string;
  before: PlaySnapshot;
}

interface StoredUndo {
  characterId: number;
  /** The oldest first. */
  steps: UndoStep[];
  /** What the last action left. Anything else found later was changed elsewhere (sheet, edit form, import…). */
  after: PlaySnapshot;
}

export const UNDO_KEY = 'lorekeeper.play.undo';
export const MAX_UNDO = 30;
/** The characters played last: what is kept never grows. */
const MAX_CHARACTERS = 5;

interface UndoStorage {
  getItemSync(key: string): string | null;
  setItem(key: string, value: string): Promise<void>;
}

const same = (a: PlaySnapshot, b: PlaySnapshot) => JSON.stringify(a) === JSON.stringify(b);

function readAll(storage: UndoStorage): StoredUndo[] {
  try {
    const list: unknown = JSON.parse(storage.getItemSync(UNDO_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((u: StoredUndo | null) => Number.isInteger(u?.characterId) && Array.isArray(u?.steps) && u?.after) : [];
  } catch {
    return [];
  }
}

/**
 * What can still be undone for a character, `now` being its state. Nothing when it was changed outside play mode since:
 * undoing would silently bring old values back over that change.
 */
export function readUndo(storage: UndoStorage, characterId: number, now: PlaySnapshot): UndoStep[] {
  const found = readAll(storage).find((u) => u.characterId === characterId);
  return found && same(found.after, now) ? found.steps : [];
}

/** Best effort: a storage failure only costs the undo after leaving the screen. */
export async function saveUndo(storage: UndoStorage, entry: StoredUndo): Promise<void> {
  try {
    const others = readAll(storage).filter((u) => u.characterId !== entry.characterId);
    await storage.setItem(UNDO_KEY, JSON.stringify([entry, ...others].slice(0, MAX_CHARACTERS)));
  } catch {
    // Ignored on purpose.
  }
}
