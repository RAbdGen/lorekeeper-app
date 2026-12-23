import type { ClassId } from '../rules/classes';
import { MAX_RECOVERED_SLOT_LEVEL, creatableSlots, recoveryBudget } from '../rules/slotRecovery';
import { NOW_SQL, getCharacter, type Character } from './characters';
import { changeResource } from './classResources';
import { DataError, invalid, notFound } from './errors';
import { loadSlotState } from './spellSlots';
import { transaction, type SqlDatabase } from './types';

export type SlotRecoveryId = 'arcane_recovery' | 'natural_recovery';

const CLASS_OF: Record<SlotRecoveryId, ClassId> = { arcane_recovery: 'wizard', natural_recovery: 'druid' };

const classLevel = (character: Pick<Character, 'classes'>, id: ClassId): number =>
  character.classes.find((c) => c.classId === id)?.level ?? 0;

/** Combined level of the slots that Arcane or Natural Recovery gives back to this character. */
export const slotRecoveryBudget = (character: Pick<Character, 'classes'>, id: SlotRecoveryId): number =>
  recoveryBudget(classLevel(character, CLASS_OF[id]));

/** The slots this character can make from Sorcery Points, none without Sorcerer levels. */
export const creatableSlotsOf = (character: Pick<Character, 'classes' | 'edition'>) =>
  creatableSlots(character.edition, classLevel(character, 'sorcerer'));

async function load(db: SqlDatabase, characterId: number): Promise<Character> {
  const character = await getCharacter(db, characterId);
  if (!character) throw notFound('Character', characterId);
  return character;
}

/** `count` slots of `level` more used (or fewer, below 0). No transaction. */
async function changeUsedSlots(db: SqlDatabase, characterId: number, level: number, count: number): Promise<void> {
  await db.runAsync(
    `INSERT INTO character_spell_slots (character_id, slot_level, used) VALUES (?1, ?2, MAX(?3, 0))
     ON CONFLICT (character_id, slot_level) DO UPDATE SET used = MAX(used + ?3, 0)`,
    [characterId, level, count],
  );
  await db.runAsync(`UPDATE characters SET updated_at = ${NOW_SQL} WHERE id = ?`, [characterId]);
}

/** Arcane or Natural Recovery: gives back the slots chosen (one entry per slot, its level) and spends its use. */
export async function recoverSlots(db: SqlDatabase, characterId: number, id: SlotRecoveryId, levels: readonly number[]): Promise<void> {
  await transaction(db, async () => {
    const character = await load(db, characterId);
    const { slots } = await loadSlotState(db, character);
    const total = levels.reduce((sum, level) => sum + level, 0);
    if (levels.length === 0 || total > slotRecoveryBudget(character, id)) throw invalid(`Cannot recover ${total} slot levels`);
    for (const level of new Set(levels)) {
      const count = levels.filter((l) => l === level).length;
      const slot = slots.find((s) => s.level === level);
      if (!slot || level > MAX_RECOVERED_SLOT_LEVEL || count > spentSlots(slot)) throw invalid(`Cannot recover ${count} slots of level ${level}`);
      // `used` can exceed the maximum after a level change: what comes back must be available.
      await changeUsedSlots(db, characterId, level, spentSlots(slot) - count - slot.used);
    }
    await changeResource(db, characterId, id, 1);
  });
}

/** Slots of a level that can come back, held to its maximum. */
export const spentSlots = (slot: { max: number; used: number }): number => Math.min(slot.used, slot.max);

/**
 * Font of Magic: Sorcery Points into a slot.
 * shortcut: only gives back a spent slot, a slot above the maximum needs a count of its own (rare: all slots full).
 */
export async function createSlot(db: SqlDatabase, characterId: number, level: number): Promise<void> {
  await transaction(db, async () => {
    const character = await load(db, characterId);
    const made = creatableSlotsOf(character).find((s) => s.level === level);
    const slot = (await loadSlotState(db, character)).slots.find((s) => s.level === level);
    if (!made || !slot || spentSlots(slot) === 0) throw invalid(`Cannot create a slot of level ${level}`);
    await changeResource(db, characterId, 'sorcery_points', made.cost);
    await changeUsedSlots(db, characterId, level, spentSlots(slot) - 1 - slot.used);
  });
}

/** Font of Magic: a slot into as many Sorcery Points as its level, never above the maximum. */
export async function convertSlot(db: SqlDatabase, characterId: number, level: number): Promise<void> {
  await transaction(db, async () => {
    const slot = (await loadSlotState(db, await load(db, characterId))).slots.find((s) => s.level === level);
    if (!slot || slot.available === 0) throw new DataError('no_slot_available', `No level ${level} spell slot left`);
    await changeResource(db, characterId, 'sorcery_points', -level);
    await changeUsedSlots(db, characterId, level, 1);
  });
}
