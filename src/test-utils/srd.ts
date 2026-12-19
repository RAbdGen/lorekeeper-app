import type { SrdSpellInput } from '../db/spells';
import { loadSrdSpells } from '../data/srdSpells';
import { NodeSqliteDatabase } from './nodeSqlite';
import { migrateDatabase } from '../db/migrate';
import { seedEmbeddedSrdSpells, seedSrdSpells } from '../db/seedSrdSpells';
import { loadSpellEntries } from '../features/spells/loadEntries';
import type { SpellEntry } from '../features/spells/entries';

/** The real SRD data (not a fixture): what the app ships. */
export function srdSpell(slug: string): SrdSpellInput {
  const found = loadSrdSpells().find((s) => s.slug === slug);
  if (!found) throw new Error(`No SRD spell ${slug}`);
  return found;
}

let cache: Promise<SpellEntry[]> | undefined;

/** Entries built through the real repository on an in-memory SQLite seeded with the SRD. */
export function srdEntries(): Promise<SpellEntry[]> {
  cache ??= (async () => {
    const db = new NodeSqliteDatabase();
    try {
      await migrateDatabase(db);
      await seedSrdSpells(db);
      return await loadSpellEntries(db);
    } finally {
      db.close();
    }
  })();
  return cache;
}

let cacheBoth: Promise<SpellEntry[]> | undefined;

/** Same, with the SRD 5.1 (2014) spells next to the SRD 5.2.1 (2024) ones: what the app has after its first start. */
export function allSrdEntries(): Promise<SpellEntry[]> {
  cacheBoth ??= (async () => {
    const db = new NodeSqliteDatabase();
    try {
      await migrateDatabase(db);
      await seedEmbeddedSrdSpells(db);
      return await loadSpellEntries(db);
    } finally {
      db.close();
    }
  })();
  return cacheBoth;
}
