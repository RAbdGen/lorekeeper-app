import { attachSpellsBySlug, type SpellBySlug } from './characterSpells';
import { CHARACTER_EDITIONS, NOW_SQL, createCharacter, type Character, type CharacterEdition, type NewCharacterInput } from './characters';
import { invalid, notFound } from './errors';
import type { SqlDatabase } from './types';

/**
 * Characters being created (schema v7). This layer stores the JSON of a draft as it is given and returns it
 * as it is stored: what it holds is checked by `src/features/creation/draftJson.ts`, so that a draft that
 * cannot be read is shown to the user, never thrown away.
 *
 * Every write is one statement and opens no transaction: a draft is saved while other screens may be in
 * one (expo-sqlite transactions are not exclusive, and cannot be nested).
 */
export const CREATION_MODES = ['guided', 'free'] as const;
export type CreationMode = (typeof CREATION_MODES)[number];

/** A draft as stored: nothing but the column types is known. */
export interface CharacterDraftRow {
  id: number;
  mode: CreationMode;
  edition: CharacterEdition;
  step: string;
  /** Version of the shape of `json`. */
  draftVersion: number;
  json: string;
  createdAt: string;
  updatedAt: string;
}

export interface CharacterDraftContent {
  step: string;
  draftVersion: number;
  json: string;
}

export interface NewCharacterDraft extends CharacterDraftContent {
  mode: CreationMode;
  edition: CharacterEdition;
}

const COLUMNS = `id, mode, edition, step, draft_version AS draftVersion, json, created_at AS createdAt, updated_at AS updatedAt`;

function assertContent({ step, draftVersion, json }: CharacterDraftContent): void {
  if (typeof step !== 'string' || step === '') throw invalid('A draft needs a step');
  if (!Number.isInteger(draftVersion) || draftVersion < 1) throw invalid(`Invalid draft version: ${draftVersion}`);
  if (typeof json !== 'string') throw invalid('A draft needs a JSON text');
}

/** Most recently changed first. */
export async function listCharacterDrafts(db: SqlDatabase): Promise<CharacterDraftRow[]> {
  return db.getAllAsync<CharacterDraftRow>(`SELECT ${COLUMNS} FROM character_drafts ORDER BY updated_at DESC, id DESC`, []);
}

export async function getCharacterDraft(db: SqlDatabase, id: number): Promise<CharacterDraftRow | null> {
  return db.getFirstAsync<CharacterDraftRow>(`SELECT ${COLUMNS} FROM character_drafts WHERE id = ?`, [id]);
}

/** Returns the id of the new draft. */
export async function createCharacterDraft(db: SqlDatabase, draft: NewCharacterDraft): Promise<number> {
  assertContent(draft);
  if (!(CREATION_MODES as readonly string[]).includes(draft.mode)) throw invalid(`Invalid mode: ${draft.mode}`);
  if (!(CHARACTER_EDITIONS as readonly string[]).includes(draft.edition)) throw invalid(`Invalid edition: ${draft.edition}`);
  const run = await db.runAsync(
    'INSERT INTO character_drafts (mode, edition, step, draft_version, json) VALUES (?, ?, ?, ?, ?)',
    [draft.mode, draft.edition, draft.step, draft.draftVersion, draft.json],
  );
  return run.lastInsertRowId;
}

/** Replaces what a draft holds; `not_found` when it was deleted in the meantime (it is not created again). */
export async function saveCharacterDraft(db: SqlDatabase, id: number, content: CharacterDraftContent): Promise<void> {
  assertContent(content);
  const run = await db.runAsync(
    `UPDATE character_drafts SET step = ?, draft_version = ?, json = ?, updated_at = ${NOW_SQL} WHERE id = ?`,
    [content.step, content.draftVersion, content.json, id],
  );
  if (run.changes === 0) throw notFound('Character draft', id);
}

/** False when there is no such draft. */
export async function deleteCharacterDraft(db: SqlDatabase, id: number): Promise<boolean> {
  const run = await db.runAsync('DELETE FROM character_drafts WHERE id = ?', [id]);
  return run.changes > 0;
}

// Two transactions at once would break each other (the connection has only one): the second call gets the first one.
const finishing = new Map<number, Promise<Character>>();

/**
 * Creates the character of a draft and deletes the draft, in one transaction, with the spells it starts
 * with. A draft makes one character at most: a call made during another one gets the same character, a
 * later one fails (`not_found`).
 */
export function createCharacterFromDraft(
  db: SqlDatabase,
  draftId: number,
  input: NewCharacterInput,
  spells: readonly SpellBySlug[] = [],
): Promise<Character> {
  const running = finishing.get(draftId);
  if (running) return running;
  const creation = createCharacter(db, input, {
    alongside: async (characterId) => {
      if (!(await deleteCharacterDraft(db, draftId))) throw notFound('Character draft', draftId);
      await attachSpellsBySlug(db, characterId, spells);
    },
  }).finally(() => finishing.delete(draftId));
  finishing.set(draftId, creation);
  return creation;
}
