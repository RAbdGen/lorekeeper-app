/** A roll made in play mode, as its history shows it. */
export interface RollEntry {
  characterId: number;
  /** When it landed (ms). */
  at: number;
  title: string;
  total: number;
  /** "d20 (3, 17) + 5". */
  detail: string;
}

export const ROLL_HISTORY_KEY = 'lorekeeper.play.rolls';
/** The last ones, all characters together: what is kept never grows. */
export const MAX_ROLLS = 100;

interface RollStorage {
  getItemSync(key: string): string | null;
  setItem(key: string, value: string): Promise<void>;
}

const isEntry = (value: unknown): value is RollEntry => {
  const e = (value ?? {}) as RollEntry;
  return [e.characterId, e.at, e.total].every(Number.isFinite) && typeof e.title === 'string' && typeof e.detail === 'string';
};

/** The newest first. What cannot be read is no history: it never keeps anyone from playing. */
export function readRolls(storage: RollStorage): RollEntry[] {
  try {
    const list: unknown = JSON.parse(storage.getItemSync(ROLL_HISTORY_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(isEntry).slice(0, MAX_ROLLS) : [];
  } catch {
    return [];
  }
}

/** Best effort: a storage failure only costs the history. */
export async function saveRolls(storage: RollStorage, rolls: readonly RollEntry[]): Promise<void> {
  try {
    await storage.setItem(ROLL_HISTORY_KEY, JSON.stringify(rolls));
  } catch {
    // Ignored on purpose.
  }
}

export const addRoll = (rolls: readonly RollEntry[], entry: RollEntry): RollEntry[] => [entry, ...rolls].slice(0, MAX_ROLLS);
