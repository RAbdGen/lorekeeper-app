import { isClassId, type ClassId } from '../rules/classes';
import { requireCharacter, touchCharacter } from './characters';
import { invalid, notFound } from './errors';
import { listSpells, type Locale, type SpellSummary } from './spells';
import { transaction, type SqlDatabase } from './types';

export const CHARACTER_SPELL_STATUSES = ['known', 'prepared', 'always_prepared'] as const;
export type CharacterSpellStatus = (typeof CHARACTER_SPELL_STATUSES)[number];

export interface CharacterSpell {
  id: number;
  characterId: number;
  spellId: number;
  status: CharacterSpellStatus;
  /** Class whose spellcasting ability applies; null = other source (feat, species…). */
  sourceClass: ClassId | null;
  spell: SpellSummary;
  /** Name of the user's subclass that gives it: worked out for the sheet, not a row (`id` is negative). See `withSubclassSpells`. */
  subclass?: string;
}

export interface AddCharacterSpellInput {
  spellId: number;
  status: CharacterSpellStatus;
  sourceClass?: ClassId | null;
}

interface CharacterSpellRow {
  id: number;
  character_id: number;
  spell_id: number;
  status: CharacterSpellStatus;
  source_class: string | null;
}

function assertStatus(status: string): void {
  if (!(CHARACTER_SPELL_STATUSES as readonly string[]).includes(status)) {
    throw invalid(`Invalid spell status: ${status}`);
  }
}

/**
 * Adds a spell to a character, or updates its status if the same
 * (spell, source class) pair is already there. `sourceClass` must be one of
 * the character's classes. Returns the character_spells id.
 */
export async function addCharacterSpell(
  db: SqlDatabase,
  characterId: number,
  input: AddCharacterSpellInput,
): Promise<number> {
  assertStatus(input.status);
  const sourceClass = input.sourceClass ?? null;
  if (sourceClass !== null && !isClassId(sourceClass)) throw invalid(`Invalid class: ${sourceClass}`);
  let id = 0;
  await transaction(db, async () => {
    await requireCharacter(db, characterId);
    const spell = await db.getFirstAsync<{ id: number }>('SELECT id FROM spells WHERE id = ?', [
      input.spellId,
    ]);
    if (!spell) throw notFound('Spell', input.spellId);
    if (sourceClass !== null) {
      const hasClass = await db.getFirstAsync<{ id: number }>(
        'SELECT id FROM character_classes WHERE character_id = ? AND class = ?',
        [characterId, sourceClass],
      );
      if (!hasClass) throw invalid(`Character ${characterId} has no ${sourceClass} levels`);
    }
    await db.runAsync(
      `INSERT INTO character_spells (character_id, spell_id, status, source_class)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (character_id, spell_id, COALESCE(source_class, '')) DO UPDATE SET status = excluded.status`,
      [characterId, input.spellId, input.status, sourceClass],
    );
    const row = await db.getFirstAsync<{ id: number }>(
      `SELECT id FROM character_spells
       WHERE character_id = ? AND spell_id = ? AND COALESCE(source_class, '') = ?`,
      [characterId, input.spellId, sourceClass ?? ''],
    );
    if (!row) throw notFound('Character spell', input.spellId);
    id = row.id;
    await touchCharacter(db, characterId);
  });
  return id;
}

/** A spell to attach to a character that is being created, by its slug (the ids differ from phone to phone). */
export interface SpellBySlug {
  slug: string;
  status: CharacterSpellStatus;
  sourceClass: ClassId;
}

/**
 * Attaches spells by slug to a character. It opens no transaction: it is meant for `createCharacter`'s
 * `alongside`, in the transaction of the creation. A slug that is not in the database refuses the whole creation.
 */
export async function attachSpellsBySlug(db: SqlDatabase, characterId: number, spells: readonly SpellBySlug[]): Promise<void> {
  for (const { slug, status, sourceClass } of spells) {
    assertStatus(status);
    if (!isClassId(sourceClass)) throw invalid(`Invalid class: ${sourceClass}`);
    const run = await db.runAsync(
      `INSERT INTO character_spells (character_id, spell_id, status, source_class)
       SELECT ?, id, ?, ? FROM spells WHERE slug = ?
       ON CONFLICT (character_id, spell_id, COALESCE(source_class, '')) DO NOTHING`,
      [characterId, status, sourceClass, slug],
    );
    if (run.changes === 0 && !(await db.getFirstAsync('SELECT id FROM spells WHERE slug = ?', [slug]))) throw notFound('Spell', slug);
  }
}

export async function removeCharacterSpell(db: SqlDatabase, characterSpellId: number): Promise<boolean> {
  let removed = false;
  await transaction(db, async () => {
    const row = await db.getFirstAsync<CharacterSpellRow>(
      'SELECT id, character_id FROM character_spells WHERE id = ?',
      [characterSpellId],
    );
    if (!row) return;
    await db.runAsync('DELETE FROM character_spells WHERE id = ?', [characterSpellId]);
    await touchCharacter(db, row.character_id);
    removed = true;
  });
  return removed;
}

/** The character's spells, sorted by level then name, text in `locale` with fallback. */
export async function listCharacterSpells(
  db: SqlDatabase,
  characterId: number,
  locale: Locale,
): Promise<CharacterSpell[]> {
  const rows = await db.getAllAsync<CharacterSpellRow>(
    'SELECT id, character_id, spell_id, status, source_class FROM character_spells WHERE character_id = ?',
    [characterId],
  );
  if (rows.length === 0) return [];
  const spells = await listSpells(db, { locale, ids: [...new Set(rows.map((r) => r.spell_id))] });
  const byId = new Map(spells.map((s) => [s.id, s]));
  // Not the order of the query: SQLite puts the accented names ("Éclair") after Z.
  spells.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, locale) || a.id - b.id);
  const order = new Map(spells.map((s, index) => [s.id, index]));
  return rows
    .filter((row) => byId.has(row.spell_id))
    .sort((a, b) => (order.get(a.spell_id) ?? 0) - (order.get(b.spell_id) ?? 0) || a.id - b.id)
    .map((row) => ({
      id: row.id,
      characterId: row.character_id,
      spellId: row.spell_id,
      status: row.status,
      sourceClass: row.source_class !== null && isClassId(row.source_class) ? row.source_class : null,
      spell: byId.get(row.spell_id) as SpellSummary,
    }));
}
