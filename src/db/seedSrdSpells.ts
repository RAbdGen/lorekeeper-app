import { loadSrd51Spells, SRD51_SPELLS_VERSION } from '../data/srd51Spells';
import { loadSrdSpells, SRD_SPELLS_VERSION } from '../data/srdSpells';
import { getAppMeta, META_KEYS, setAppMeta } from './appMeta';
import { upsertSrdSpells, type SrdSpellInput } from './spells';
import type { SqlDatabase } from './types';

/** Where the seed gets its data: the embedded SRD by default, a stub in tests. */
export interface SrdSeedSource {
  /** Data version, recorded in `app_meta` under `key` once the data is written. */
  version: string;
  /** `app_meta` key of this source; the SRD 5.2.1 key when omitted. Each source has its own. */
  key?: string;
  /** Only called when the stored version differs. */
  load(): readonly SrdSpellInput[];
}

/** SRD 5.2.1, 2024 rules. */
export const EMBEDDED_SRD_SOURCE: SrdSeedSource = {
  version: SRD_SPELLS_VERSION,
  key: META_KEYS.srdSpellsVersion,
  load: loadSrdSpells,
};

/** SRD 5.1, 2014 rules: its own version key, so a change to one never re-seeds the other. */
export const EMBEDDED_SRD51_SOURCE: SrdSeedSource = {
  version: SRD51_SPELLS_VERSION,
  key: META_KEYS.srd51SpellsVersion,
  load: loadSrd51Spells,
};

export interface SeedResult {
  /** `seeded`: the data was written; `up-to-date`: the stored version already matches, nothing was read or written. */
  status: 'seeded' | 'up-to-date';
  version: string;
  inserted: number;
  updated: number;
}

/**
 * Writes the spells of one SRD source (English and French) into the database
 * when their data version differs from the one recorded in `app_meta`, so a
 * normal start only costs one small read.
 *
 * Safe on existing data:
 * - rows are matched by slug and keep their `id`, so `character_spells` stay
 *   valid; SRD slugs can never collide with `custom-` / `imported-` slugs
 *   (CHECK constraint of schema v1), so user spells are never touched. The
 *   2014 spells (`srd51-` slugs) are rows of their own: the 2024 and 2014
 *   versions of a spell never overwrite each other;
 * - the version is recorded after the data. If the app is killed in between,
 *   the next start repeats the idempotent upsert.
 *
 * Spells that a later SRD version might remove are kept (a character may know
 * them); only additions and corrections are applied.
 */
export async function seedSrdSpells(
  db: SqlDatabase,
  source: SrdSeedSource = EMBEDDED_SRD_SOURCE,
): Promise<SeedResult> {
  const key = source.key ?? META_KEYS.srdSpellsVersion;
  const stored = await getAppMeta(db, key);
  if (stored === source.version) {
    return { status: 'up-to-date', version: source.version, inserted: 0, updated: 0 };
  }
  const { inserted, updated } = await upsertSrdSpells(db, source.load());
  await setAppMeta(db, key, source.version);
  return { status: 'seeded', version: source.version, inserted, updated };
}

/** The 2014 seed failed; the app still starts, and the seed is replayed at the next start. */
export interface SeedFailure {
  status: 'failed';
  error: unknown;
}

/**
 * Seeds the SRD 5.2.1 (2024) spells, then the SRD 5.1 (2014) ones; each is skipped when already up to date.
 *
 * The 2014 seed is secondary: if it fails it is logged and swallowed, so a bad 2014 dataset never blocks the
 * whole app. Its version is not recorded on failure, so the next start retries. The 2024 seed still throws.
 */
export async function seedEmbeddedSrdSpells(
  db: SqlDatabase,
  sources: { srd: SrdSeedSource; srd51: SrdSeedSource } = { srd: EMBEDDED_SRD_SOURCE, srd51: EMBEDDED_SRD51_SOURCE },
): Promise<{ srd: SeedResult; srd51: SeedResult | SeedFailure }> {
  const srd = await seedSrdSpells(db, sources.srd);
  try {
    return { srd, srd51: await seedSrdSpells(db, sources.srd51) };
  } catch (error) {
    console.error('SRD 5.1 (2014) spell seed failed; it will be retried at the next start.', error);
    return { srd, srd51: { status: 'failed', error } };
  }
}
