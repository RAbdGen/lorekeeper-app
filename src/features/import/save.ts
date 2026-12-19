import { addCharacterSpell } from '../../db/characterSpells';
import { createCharacter, deleteCharacter, type NewCharacterInput } from '../../db/characters';
import type { SqlDatabase } from '../../db/types';
import { appendSpellNote, keptNames, spellsToAdd, type SpellPlanItem } from './spellPlan';

/**
 * Creates the imported character, then its spells. `createCharacter` and
 * `addCharacterSpell` each open their own transaction and cannot be nested,
 * so a failure while adding spells removes the new character again: an
 * import saves everything or nothing. Returns the new character id.
 */
export async function saveImportedCharacter(
  db: SqlDatabase,
  patch: NewCharacterInput,
  plan: readonly SpellPlanItem[],
  noteHeading: string,
): Promise<number> {
  const kept = keptNames(plan);
  const input = kept.length > 0 ? { ...patch, notes: appendSpellNote(patch.notes ?? '', kept, noteHeading) } : patch;
  const created = await createCharacter(db, input);
  try {
    const classIds = created.classes.map((c) => c.classId);
    for (const add of spellsToAdd(plan, classIds)) await addCharacterSpell(db, created.id, add);
  } catch (e) {
    try {
      await deleteCharacter(db, created.id);
    } catch (rollbackError) {
      // The original error is the one to report; a failed rollback is only logged.
      console.error('[import] rollback failed, a partial character may remain', rollbackError);
    }
    throw e;
  }
  return created.id;
}
