import type { SqlDatabase } from './types';

/** Fields of `character_original_texts` (schema v6). */
export type OriginalField = 'species' | 'background' | 'subclass';

/**
 * Stores the original text of a field that has none yet; one that exists is never replaced. `classId` is
 * the class of a subclass, '' for the other fields. No transaction.
 */
export async function addMissingOriginal(
  db: SqlDatabase,
  characterId: number,
  field: OriginalField,
  classId: string,
  text: string | null | undefined,
): Promise<void> {
  const value = text?.trim();
  if (!value) return;
  await db.runAsync(
    `INSERT INTO character_original_texts (character_id, field, class_id, text)
     SELECT ?, ?, ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM character_original_texts WHERE character_id = ? AND field = ? AND class_id = ?)`,
    [characterId, field, classId, value, characterId, field, classId],
  );
}
