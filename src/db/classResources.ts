import { classResources, type ClassResource, type ResourceId } from '../rules/classResources';
import { NOW_SQL, getCharacter, type Character } from './characters';
import { DataError, notFound } from './errors';
import { transaction, type SqlDatabase } from './types';

export interface ResourceState extends ClassResource {
  /** Stored use, held to the maximum (it can exceed it after a level change). */
  used: number;
  available: number;
}

async function load(db: SqlDatabase, character: Character): Promise<ResourceState[]> {
  const resources = classResources(character.edition, character.classes);
  if (resources.length === 0) return [];
  const rows = await db.getAllAsync<{ resource_id: string; used: number }>(
    'SELECT resource_id, used FROM character_resources WHERE character_id = ?',
    [character.id],
  );
  const stored = new Map(rows.map((r) => [r.resource_id, r.used]));
  return resources.map((r) => {
    const used = Math.min(stored.get(r.id) ?? 0, r.max);
    return { ...r, used, available: r.max - used };
  });
}

async function requireLoaded(db: SqlDatabase, characterId: number): Promise<Character> {
  const character = await getCharacter(db, characterId);
  if (!character) throw notFound('Character', characterId);
  return character;
}

/** Maximum (computed from the classes), used (stored) and available of each class resource. */
export async function getClassResources(db: SqlDatabase, characterId: number): Promise<ResourceState[]> {
  return load(db, await requireLoaded(db, characterId));
}

async function change(db: SqlDatabase, characterId: number, id: ResourceId, delta: number): Promise<ResourceState[]> {
  let result: ResourceState[] = [];
  await transaction(db, async () => {
    result = await changeResource(db, characterId, id, delta);
  });
  return result;
}

/** `delta` more points used, never below 0. To call inside a transaction. */
export async function changeResource(db: SqlDatabase, characterId: number, id: ResourceId, delta: number): Promise<ResourceState[]> {
  const character = await requireLoaded(db, characterId);
  const before = await load(db, character);
  const found = before.find((r) => r.id === id);
  if (!found) throw new DataError('invalid_input', `No ${id} resource for this character`);
  if (delta > found.available) throw new DataError('no_resource_available', `Only ${found.available} ${id} left`);
  const used = Math.max(0, found.used + delta);
  if (used !== found.used) {
    await db.runAsync(
      `INSERT INTO character_resources (character_id, resource_id, used) VALUES (?, ?, ?)
       ON CONFLICT (character_id, resource_id) DO UPDATE SET used = excluded.used`,
      [characterId, id, used],
    );
    await db.runAsync(`UPDATE characters SET updated_at = ${NOW_SQL} WHERE id = ?`, [characterId]);
  }
  return before.map((r) => (r.id === id ? { ...r, used, available: r.max - used } : r));
}

/** Spends `amount` (a positive whole number). Throws `no_resource_available` when there is not enough left. */
export async function spendClassResource(db: SqlDatabase, characterId: number, id: ResourceId, amount = 1) {
  if (!Number.isInteger(amount) || amount < 1) throw new DataError('invalid_input', `Invalid amount: ${amount}`);
  return change(db, characterId, id, amount);
}

/** Gives back up to `amount` (a positive whole number); never more than what was spent. */
export async function regainClassResource(db: SqlDatabase, characterId: number, id: ResourceId, amount = 1) {
  if (!Number.isInteger(amount) || amount < 1) throw new DataError('invalid_input', `Invalid amount: ${amount}`);
  return change(db, characterId, id, -amount);
}

/**
 * What a rest gives back (to call inside the transaction of the rest). Long: everything. Short: what each
 * resource says (`all`, `one`, or nothing).
 */
export async function recoverClassResources(db: SqlDatabase, characterId: number, rest: 'short' | 'long'): Promise<void> {
  if (rest === 'long') {
    await db.runAsync('DELETE FROM character_resources WHERE character_id = ?', [characterId]);
    return;
  }
  for (const r of await load(db, await requireLoaded(db, characterId))) {
    if (r.used === 0 || r.recovery.short === 'none') continue;
    const used = r.recovery.short === 'all' ? 0 : r.used - 1;
    await db.runAsync('UPDATE character_resources SET used = ? WHERE character_id = ? AND resource_id = ?', [used, characterId, r.id]);
  }
}
