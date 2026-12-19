import { listSpells } from '../../db/spells';
import type { SqlDatabase } from '../../db/types';
import { buildSpellEntries, type SpellEntry } from './entries';

/**
 * Loads every spell once, in both locales (two queries, 339 SRD spells each),
 * so that the list can search and sort in JS without going back to SQLite.
 */
export async function loadSpellEntries(db: SqlDatabase): Promise<SpellEntry[]> {
  const [fr, en] = await Promise.all([listSpells(db, { locale: 'fr' }), listSpells(db, { locale: 'en' })]);
  return buildSpellEntries({ fr, en });
}
