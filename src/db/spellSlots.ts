import { SPELL_LEVELS, effectiveSpellSlots, isSlotLevel, type SlotLevel } from '../rules/spellcasting';
import { NOW_SQL, getCharacter, type Character } from './characters';
import { recoverClassResources } from './classResources';
import { DataError, invalid, notFound } from './errors';
import { transaction, type SqlDatabase } from './types';

export interface SlotState {
  level: SlotLevel;
  max: number;
  used: number;
  /** max − used, never below 0 (used can exceed max after a class change). */
  available: number;
  /** The maximum is a manual override (imported sheet), not the 2024 tables. */
  overridden: boolean;
}

export interface PactSlotState {
  level: SlotLevel;
  max: number;
  used: number;
  available: number;
  overridden: boolean;
}

export interface SpellSlotState {
  /** Spellcasting slots, levels 1–9 (rows with max 0 included). */
  slots: SlotState[];
  /** Warlock Pact Magic slots, null without Warlock levels. */
  pact: PactSlotState | null;
}

/** The slots of a loaded character. */
export async function loadSlotState(db: SqlDatabase, character: Character): Promise<SpellSlotState> {
  const rows = await db.getAllAsync<{ slot_level: number; used: number }>(
    'SELECT slot_level, used FROM character_spell_slots WHERE character_id = ?',
    [character.id],
  );
  const usedBy = new Map(rows.map((r) => [r.slot_level, r.used]));
  const pactRow = await db.getFirstAsync<{ pact_slots_used: number }>(
    'SELECT pact_slots_used FROM characters WHERE id = ?',
    [character.id],
  );
  const max = effectiveSpellSlots(character.classes, character.edition, character.slotOverrides);
  const slots = SPELL_LEVELS.map((level) => {
    const used = usedBy.get(level) ?? 0;
    const m = max.slots[level - 1];
    return { level, max: m, used, available: Math.max(0, m - used), overridden: max.overridden[level - 1] };
  });
  const pactUsed = pactRow?.pact_slots_used ?? 0;
  return {
    slots,
    pact: max.pact
      ? {
          level: max.pact.slotLevel,
          max: max.pact.max,
          used: pactUsed,
          available: Math.max(0, max.pact.max - pactUsed),
          overridden: max.pactOverridden,
        }
      : null,
  };
}

async function requireLoaded(db: SqlDatabase, characterId: number): Promise<Character> {
  const character = await getCharacter(db, characterId);
  if (!character) throw notFound('Character', characterId);
  return character;
}

/** Maximum (computed from classes, or overridden), used (stored) and available slots. */
export async function getSpellSlots(db: SqlDatabase, characterId: number): Promise<SpellSlotState> {
  return loadSlotState(db, await requireLoaded(db, characterId));
}

function assertLevel(level: number): asserts level is SlotLevel {
  if (!isSlotLevel(level)) throw invalid(`Invalid slot level: ${level}`);
}

/** Spends one Spellcasting slot of `level`. Throws `no_slot_available` if none is left. */
export async function expendSpellSlot(
  db: SqlDatabase,
  characterId: number,
  level: number,
): Promise<SpellSlotState> {
  assertLevel(level);
  await transaction(db, async () => {
    const character = await requireLoaded(db, characterId);
    const before = await loadSlotState(db, character);
    if (before.slots[level - 1].available <= 0) {
      throw new DataError('no_slot_available', `No level ${level} spell slot left`);
    }
    await db.runAsync(
      `INSERT INTO character_spell_slots (character_id, slot_level, used) VALUES (?, ?, 1)
       ON CONFLICT (character_id, slot_level) DO UPDATE SET used = used + 1`,
      [characterId, level],
    );
    await db.runAsync(`UPDATE characters SET updated_at = ${NOW_SQL} WHERE id = ?`, [characterId]);
  });
  return getSpellSlots(db, characterId);
}

/** Gives back one used Spellcasting slot of `level` (manual correction, features). No-op at 0 used. */
export async function recoverSpellSlot(
  db: SqlDatabase,
  characterId: number,
  level: number,
): Promise<SpellSlotState> {
  assertLevel(level);
  await transaction(db, async () => {
    await requireLoaded(db, characterId);
    const run = await db.runAsync(
      'UPDATE character_spell_slots SET used = used - 1 WHERE character_id = ? AND slot_level = ? AND used > 0',
      [characterId, level],
    );
    if (run.changes > 0) {
      await db.runAsync(`UPDATE characters SET updated_at = ${NOW_SQL} WHERE id = ?`, [characterId]);
    }
  });
  return getSpellSlots(db, characterId);
}

/** Spends one Pact Magic slot. Throws `no_slot_available` if none is left (or no Warlock levels). */
export async function expendPactSlot(db: SqlDatabase, characterId: number): Promise<SpellSlotState> {
  await transaction(db, async () => {
    const character = await requireLoaded(db, characterId);
    const before = await loadSlotState(db, character);
    if (!before.pact || before.pact.available <= 0) {
      throw new DataError('no_slot_available', 'No Pact Magic slot left');
    }
    await db.runAsync(
      `UPDATE characters SET pact_slots_used = pact_slots_used + 1, updated_at = ${NOW_SQL} WHERE id = ?`,
      [characterId],
    );
  });
  return getSpellSlots(db, characterId);
}

export async function recoverPactSlot(db: SqlDatabase, characterId: number): Promise<SpellSlotState> {
  await transaction(db, async () => {
    await requireLoaded(db, characterId);
    await db.runAsync(
      `UPDATE characters SET pact_slots_used = pact_slots_used - 1, updated_at = ${NOW_SQL}
       WHERE id = ? AND pact_slots_used > 0`,
      [characterId],
    );
  });
  return getSpellSlots(db, characterId);
}

/**
 * Short Rest: regains the Pact Magic slots (SRD 5.2.1, Warlock, "Pact Magic"), the uses of the features that
 * recover on a Short Rest and what the class resources give back (`recoverClassResources`). Spending Hit Point Dice is not modeled yet.
 */
export async function shortRest(db: SqlDatabase, characterId: number): Promise<void> {
  await transaction(db, async () => {
    const run = await db.runAsync(
      `UPDATE characters SET pact_slots_used = 0, updated_at = ${NOW_SQL} WHERE id = ?`,
      [characterId],
    );
    if (run.changes === 0) throw notFound('Character', characterId);
    await db.runAsync("UPDATE character_features SET uses_spent = 0 WHERE character_id = ? AND recovery = 'short_rest'", [characterId]);
    await recoverClassResources(db, characterId, 'short');
  });
}

/**
 * Long Rest: all lost Hit Points, every spell slot (Pact Magic included), every class resource and the uses of the features that recover
 * on a rest. Spent Hit Point Dice all come back in 2024 (SRD 5.2.1, "Long Rest"), up to half of the total (at
 * least one) in 2014 (SRD 5.1). A druid is back in its normal form. Temporary Hit Points are reset to 0 (project decision for 2024).
 */
export async function longRest(db: SqlDatabase, characterId: number): Promise<void> {
  await transaction(db, () => recoverAll(db, characterId));
}

/**
 * A new session: a Long Rest, plus every Hit Point Die and the uses of every feature, even those that no rest gives
 * back. Inspiration, XP and prepared spells stay.
 */
export async function startNewSession(db: SqlDatabase, characterId: number): Promise<void> {
  await transaction(db, async () => {
    await recoverAll(db, characterId);
    await db.runAsync('UPDATE character_classes SET hit_dice_used = 0 WHERE character_id = ?', [characterId]);
    await db.runAsync('UPDATE character_features SET uses_spent = 0 WHERE character_id = ?', [characterId]);
    await db.runAsync('DELETE FROM character_resources WHERE character_id = ?', [characterId]);
  });
}

async function recoverAll(db: SqlDatabase, characterId: number): Promise<void> {
  const { edition, classes, defenses } = await requireLoaded(db, characterId);
  await db.runAsync(
    `UPDATE characters SET hp_current = hp_max, hp_temp = 0, wild_shape = 'null', defenses = ?, pact_slots_used = 0, death_save_successes = 0,
            death_save_failures = 0, updated_at = ${NOW_SQL} WHERE id = ?`,
    // No spell on the Armor Class lasts longer.
    [JSON.stringify({ ...defenses, spells: [] }), characterId],
  );
  await db.runAsync('DELETE FROM character_spell_slots WHERE character_id = ?', [characterId]);
  await recoverClassResources(db, characterId, 'long');
  await db.runAsync('UPDATE character_features SET uses_spent = 0 WHERE character_id = ? AND recovery IS NOT NULL', [characterId]);
  const total = classes.reduce((sum, c) => sum + c.level, 0);
  let regained = edition === '2014' ? Math.max(1, Math.floor(total / 2)) : total;
  for (const c of classes) {
    const back = Math.min(regained, c.hitDiceUsed);
    regained -= back;
    if (back > 0) await db.runAsync('UPDATE character_classes SET hit_dice_used = ? WHERE id = ?', [c.hitDiceUsed - back, c.id]);
  }
}
