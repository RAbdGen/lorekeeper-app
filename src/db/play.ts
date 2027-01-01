import { damageShaped, findBeast, healShaped, parseWildShape, type WildShape } from '../rules/wildShape';
import { applyDamage, applyDeathSave, applyHealing, gainTempHp, type DeathSaveOutcome, type Vitals } from '../rules/vitals';
import { NO_DEFENSES, parseDefenses, type Defenses } from '../rules/defenses';
import { NOW_SQL, getCharacter } from './characters';
import { changeResource } from './classResources';
import { invalid, notFound } from './errors';
import { toSqlBool, transaction, type SqlDatabase } from './types';

export type VitalsChange =
  | { kind: 'damage'; amount: number; critical?: boolean }
  | { kind: 'heal' | 'temp'; amount: number }
  | { kind: 'deathSave'; outcome: DeathSaveOutcome };

function apply(v: Vitals, change: VitalsChange): Vitals {
  switch (change.kind) {
    case 'damage':
      return applyDamage(v, change.amount, change.critical);
    case 'heal':
      return applyHealing(v, change.amount);
    case 'temp':
      return gainTempHp(v, change.amount);
    case 'deathSave':
      return applyDeathSave(v, change.outcome);
  }
}

/** Reads, applies the rules and writes in one transaction, so quick taps add up. False when nothing changed. */
export async function changeVitals(db: SqlDatabase, characterId: number, change: VitalsChange): Promise<boolean> {
  let changed = false;
  await transaction(db, async () => {
    const row = await db.getFirstAsync<Vitals & { wildShape: string }>(
      `SELECT wild_shape AS wildShape, hp_max AS hpMax, hp_current AS hpCurrent, hp_temp AS hpTemp,
              death_save_successes AS deathSuccesses, death_save_failures AS deathFailures
       FROM characters WHERE id = ?`,
      [characterId],
    );
    if (!row) throw notFound('Character', characterId);
    const { wildShape, ...before } = row;
    const shape = knownShape(wildShape);
    const { vitals: after, shape: next } =
      shape && change.kind === 'damage'
        ? damageShaped(before, shape, change.amount, change.critical)
        : shape && change.kind === 'heal'
          ? healShaped(before, shape, change.amount)
          : { vitals: apply(before, change), shape };
    const stored = JSON.stringify(next);
    changed = (shape !== null && stored !== JSON.stringify(shape)) || (Object.keys(before) as (keyof Vitals)[]).some((key) => before[key] !== after[key]);
    if (!changed) return;
    await db.runAsync(
      `UPDATE characters SET hp_current = ?, hp_temp = ?, death_save_successes = ?, death_save_failures = ?, wild_shape = ?,
              updated_at = ${NOW_SQL} WHERE id = ?`,
      [after.hpCurrent, after.hpTemp, after.deathSuccesses, after.deathFailures, stored, characterId],
    );
  });
  return changed;
}

/** The shape of a stored text; null as well when its animal is not in the data any more. */
function knownShape(json: string): WildShape | null {
  const shape = parseWildShape(json);
  return shape && findBeast(shape.beast) ? shape : null;
}

/**
 * Takes the form of an animal: one use of Wild Shape. 2014: with the Hit Points of the animal. 2024: with temporary Hit
 * Points equal to the Druid level. Throws `no_resource_available` when no use is left.
 */
export async function takeWildShape(db: SqlDatabase, characterId: number, beast: string): Promise<void> {
  const found = findBeast(beast);
  if (!found) throw invalid(`Unknown animal: ${beast}`);
  await transaction(db, async () => {
    const character = await getCharacter(db, characterId);
    if (!character) throw notFound('Character', characterId);
    await changeResource(db, characterId, 'wild_shape', 1);
    const is2014 = character.edition === '2014';
    const druid = character.classes.find((c) => c.classId === 'druid')?.level ?? 0;
    const shape: WildShape = { beast, hp: is2014 ? found.hp.average : null };
    await db.runAsync(`UPDATE characters SET wild_shape = ?, hp_temp = MAX(hp_temp, ?), updated_at = ${NOW_SQL} WHERE id = ?`, [
      JSON.stringify(shape),
      is2014 ? 0 : druid,
      characterId,
    ]);
  });
}

/** Back to the normal form. False when the character was in it. */
export async function leaveWildShape(db: SqlDatabase, characterId: number): Promise<boolean> {
  const run = await db.runAsync(`UPDATE characters SET wild_shape = 'null', updated_at = ${NOW_SQL} WHERE id = ? AND wild_shape <> 'null'`, [characterId]);
  return run.changes > 0;
}

/** What is worn or cast on it, worked out from what is stored: quick taps add up. */
export async function changeDefenses(db: SqlDatabase, characterId: number, change: (defenses: Defenses) => Defenses): Promise<void> {
  await transaction(db, async () => {
    const row = await db.getFirstAsync<{ defenses: string }>('SELECT defenses FROM characters WHERE id = ?', [characterId]);
    if (!row) throw notFound('Character', characterId);
    const json = JSON.stringify(change(parseDefenses(row.defenses) ?? NO_DEFENSES));
    if (!parseDefenses(json)) throw invalid('Invalid defenses');
    await db.runAsync(`UPDATE characters SET defenses = ?, updated_at = ${NOW_SQL} WHERE id = ?`, [json, characterId]);
  });
}

export async function setInspiration(db: SqlDatabase, characterId: number, on: boolean): Promise<void> {
  const run = await db.runAsync(`UPDATE characters SET inspiration = ?, updated_at = ${NOW_SQL} WHERE id = ?`, [toSqlBool(on), characterId]);
  if (run.changes === 0) throw notFound('Character', characterId);
}

/** As the bound of a backup (`backup/schema.ts`). */
const MAX_XP = 1_000_000_000;

/** Adds or takes away XP, never below 0. The level does not change. False when nothing changed. */
export async function changeXp(db: SqlDatabase, characterId: number, delta: number): Promise<boolean> {
  if (!Number.isInteger(delta)) throw invalid(`Invalid XP: ${delta}`);
  const run = await db.runAsync(
    `UPDATE characters SET xp = MIN(MAX(xp + ?1, 0), ?2), updated_at = ${NOW_SQL} WHERE id = ?3 AND xp <> MIN(MAX(xp + ?1, 0), ?2)`,
    [delta, MAX_XP, characterId],
  );
  return run.changes > 0;
}

/** Spends (1) or gives back (-1) a use of a feature of the sheet. False when there is none left, or none spent. */
export async function changeFeatureUses(db: SqlDatabase, characterId: number, featureId: number, delta: 1 | -1): Promise<boolean> {
  const run = await db.runAsync(
    `UPDATE character_features SET uses_spent = uses_spent + ?1
     WHERE id = ?2 AND character_id = ?3 AND max_uses IS NOT NULL AND uses_spent + ?1 BETWEEN 0 AND max_uses`,
    [delta, featureId, characterId],
  );
  return run.changes > 0;
}

/** Everything a play action can change, to undo it exactly. */
export interface PlaySnapshot {
  character: { hp: number; temp: number; successes: number; failures: number; pact: number; inspiration: number; xp: number; wildShape: string; defenses: string };
  slots: { level: number; used: number }[];
  hitDice: { id: number; used: number }[];
  features: { id: number; used: number }[];
  resources: { id: string; used: number }[];
}

export async function takePlaySnapshot(db: SqlDatabase, characterId: number): Promise<PlaySnapshot> {
  const character = await db.getFirstAsync<PlaySnapshot['character']>(
    `SELECT hp_current AS hp, hp_temp AS temp, death_save_successes AS successes, death_save_failures AS failures,
            pact_slots_used AS pact, inspiration, xp, wild_shape AS wildShape, defenses FROM characters WHERE id = ?`,
    [characterId],
  );
  if (!character) throw notFound('Character', characterId);
  return {
    character,
    slots: await db.getAllAsync('SELECT slot_level AS level, used FROM character_spell_slots WHERE character_id = ?', [characterId]),
    hitDice: await db.getAllAsync('SELECT id, hit_dice_used AS used FROM character_classes WHERE character_id = ?', [characterId]),
    features: await db.getAllAsync('SELECT id, uses_spent AS used FROM character_features WHERE character_id = ?', [characterId]),
    resources: await db.getAllAsync('SELECT resource_id AS id, used FROM character_resources WHERE character_id = ? ORDER BY resource_id', [characterId]),
  };
}

export async function restorePlaySnapshot(db: SqlDatabase, characterId: number, snapshot: PlaySnapshot): Promise<void> {
  const { hp, temp, successes, failures, pact, inspiration, xp, wildShape, defenses } = snapshot.character;
  await transaction(db, async () => {
    const run = await db.runAsync(
      `UPDATE characters SET hp_current = ?, hp_temp = ?, death_save_successes = ?, death_save_failures = ?,
              pact_slots_used = ?, inspiration = ?, xp = ?, wild_shape = ?, defenses = ?, updated_at = ${NOW_SQL} WHERE id = ?`,
      [hp, temp, successes, failures, pact, inspiration, xp, wildShape, defenses, characterId],
    );
    if (run.changes === 0) throw notFound('Character', characterId);
    await db.runAsync('DELETE FROM character_spell_slots WHERE character_id = ?', [characterId]);
    for (const { level, used } of snapshot.slots) {
      await db.runAsync('INSERT INTO character_spell_slots (character_id, slot_level, used) VALUES (?, ?, ?)', [characterId, level, used]);
    }
    await db.runAsync('DELETE FROM character_resources WHERE character_id = ?', [characterId]);
    for (const { id, used } of snapshot.resources) {
      await db.runAsync('INSERT INTO character_resources (character_id, resource_id, used) VALUES (?, ?, ?)', [characterId, id, used]);
    }
    for (const { id, used } of snapshot.hitDice) {
      await db.runAsync('UPDATE character_classes SET hit_dice_used = ? WHERE id = ? AND character_id = ?', [used, id, characterId]);
    }
    for (const { id, used } of snapshot.features) {
      await db.runAsync('UPDATE character_features SET uses_spent = ? WHERE id = ? AND character_id = ?', [used, id, characterId]);
    }
  });
}
