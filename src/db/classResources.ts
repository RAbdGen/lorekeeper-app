import { classResources, type ClassResource, type ResourceId } from '../rules/classResources';
import { customClassNumber } from '../rules/classes';
import { featureLimit, type FeatureLimit } from '../rules/featureLimits';
import { NOW_SQL, getCharacter, type Character } from './characters';
import { parseCustomFeatures, type CustomFeature } from './customOrigins';
import { DataError, notFound } from './errors';
import { customRefId } from './originRefs';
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

/** The feature of the user's own option or class behind a key, null when it is gone. */
async function customFeature(db: SqlDatabase, key: string): Promise<CustomFeature | null> {
  const [owner, featureId] = key.split('#');
  const originId = customRefId(owner);
  const id = originId ?? customClassNumber(owner.replace(/^class:/, ''));
  if (id === null) return null;
  const row = await db.getFirstAsync<{ features: string }>(
    `SELECT features FROM ${originId === null ? 'custom_classes' : 'custom_origins'} WHERE id = ?`,
    [id],
  );
  return parseCustomFeatures(row?.features)?.find((f) => f.id === featureId) ?? null;
}

/** The uses of a feature worked out from the rules or from the user's own options, null when it is gone or has no limit. */
async function limitOf(db: SqlDatabase, character: Character, key: string): Promise<(Pick<FeatureLimit, 'maxUses' | 'oneOnShortRest'> & Pick<CustomFeature, 'recovery'>) | null> {
  const limit = featureLimit(character, key);
  if (limit) return limit;
  const custom = await customFeature(db, key);
  return custom?.maxUses === undefined ? null : { maxUses: custom.maxUses, recovery: custom.recovery };
}

/** Uses spent of the features that are not rows of the sheet, by feature key. Kept with the class resources, whose ids have no `#`. */
export async function getFeatureUses(db: SqlDatabase, characterId: number): Promise<Record<string, number>> {
  const rows = await db.getAllAsync<{ resource_id: string; used: number }>(
    "SELECT resource_id, used FROM character_resources WHERE character_id = ? AND instr(resource_id, '#') > 0",
    [characterId],
  );
  return Object.fromEntries(rows.map((r) => [r.resource_id, r.used]));
}

/** Spends (1) or gives back (-1) a use of such a feature. False when there is none left, or none spent. */
export async function changeRuleFeatureUses(db: SqlDatabase, characterId: number, key: string, delta: 1 | -1): Promise<boolean> {
  let changed = false;
  await transaction(db, async () => {
    const max = (await limitOf(db, await requireLoaded(db, characterId), key))?.maxUses;
    if (max === undefined) throw notFound('Feature', key);
    // The maximum may have been lowered since.
    const before = Math.min((await getFeatureUses(db, characterId))[key] ?? 0, max);
    const used = before + delta;
    if (used < 0 || used > max) return;
    changed = true;
    await db.runAsync(
      `INSERT INTO character_resources (character_id, resource_id, used) VALUES (?, ?, ?)
       ON CONFLICT (character_id, resource_id) DO UPDATE SET used = excluded.used`,
      [characterId, key, used],
    );
    await db.runAsync(`UPDATE characters SET updated_at = ${NOW_SQL} WHERE id = ?`, [characterId]);
  });
  return changed;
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
 * What a rest gives back (to call inside the transaction of the rest). Long: every class resource. Short: what each
 * one says (`all`, `one`, or nothing). A feature with uses says which rest gives them back.
 */
export async function recoverClassResources(db: SqlDatabase, characterId: number, rest: 'short' | 'long'): Promise<void> {
  const character = await requireLoaded(db, characterId);
  for (const [key, used] of Object.entries(await getFeatureUses(db, characterId))) {
    const limit = await limitOf(db, character, key);
    if (rest === 'short' && limit?.oneOnShortRest && used > 1) {
      // Held to the maximum first: it may have been lowered since.
      await db.runAsync('UPDATE character_resources SET used = ? WHERE character_id = ? AND resource_id = ?', [Math.min(used, limit.maxUses) - 1, characterId, key]);
      continue;
    }
    if (limit && !limit.oneOnShortRest && limit.recovery !== 'short_rest' && !(limit.recovery === 'long_rest' && rest === 'long')) continue;
    await db.runAsync('DELETE FROM character_resources WHERE character_id = ? AND resource_id = ?', [characterId, key]);
  }
  if (rest === 'long') {
    await db.runAsync("DELETE FROM character_resources WHERE character_id = ? AND instr(resource_id, '#') = 0", [characterId]);
    return;
  }
  for (const r of await load(db, character)) {
    if (r.used === 0 || r.recovery.short === 'none') continue;
    const used = r.recovery.short === 'all' ? 0 : r.used - 1;
    await db.runAsync('UPDATE character_resources SET used = ? WHERE character_id = ? AND resource_id = ?', [used, characterId, r.id]);
  }
}
