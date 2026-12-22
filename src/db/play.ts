import { applyDamage, applyDeathSave, applyHealing, gainTempHp, type DeathSaveOutcome, type Vitals } from '../rules/vitals';
import { NOW_SQL } from './characters';
import { notFound } from './errors';
import { transaction, type SqlDatabase } from './types';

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
    const before = await db.getFirstAsync<Vitals>(
      `SELECT hp_max AS hpMax, hp_current AS hpCurrent, hp_temp AS hpTemp,
              death_save_successes AS deathSuccesses, death_save_failures AS deathFailures
       FROM characters WHERE id = ?`,
      [characterId],
    );
    if (!before) throw notFound('Character', characterId);
    const after = apply(before, change);
    changed = (Object.keys(before) as (keyof Vitals)[]).some((key) => before[key] !== after[key]);
    if (!changed) return;
    await db.runAsync(
      `UPDATE characters SET hp_current = ?, hp_temp = ?, death_save_successes = ?, death_save_failures = ?,
              updated_at = ${NOW_SQL} WHERE id = ?`,
      [after.hpCurrent, after.hpTemp, after.deathSuccesses, after.deathFailures, characterId],
    );
  });
  return changed;
}

/** Everything a play action can change, to undo it exactly. */
export interface PlaySnapshot {
  character: { hp: number; temp: number; successes: number; failures: number; pact: number };
  slots: { level: number; used: number }[];
  hitDice: { id: number; used: number }[];
  features: { id: number; used: number }[];
  resources: { id: string; used: number }[];
}

export async function takePlaySnapshot(db: SqlDatabase, characterId: number): Promise<PlaySnapshot> {
  const character = await db.getFirstAsync<PlaySnapshot['character']>(
    `SELECT hp_current AS hp, hp_temp AS temp, death_save_successes AS successes, death_save_failures AS failures,
            pact_slots_used AS pact FROM characters WHERE id = ?`,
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
  const { hp, temp, successes, failures, pact } = snapshot.character;
  await transaction(db, async () => {
    const run = await db.runAsync(
      `UPDATE characters SET hp_current = ?, hp_temp = ?, death_save_successes = ?, death_save_failures = ?,
              pact_slots_used = ?, updated_at = ${NOW_SQL} WHERE id = ?`,
      [hp, temp, successes, failures, pact, characterId],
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
