import type { SqlDatabase } from './types';

/** Key / value facts about the database (table `app_meta`, schema v2). */
export const META_KEYS = {
  /** Version of the embedded SRD 5.2.1 (2024) spell data last written into `spells`. */
  srdSpellsVersion: 'srd_spells_version',
  /** Same for the SRD 5.1 (2014) spells, which are versioned and seeded on their own. */
  srd51SpellsVersion: 'srd51_spells_version',
} as const;

export async function getAppMeta(db: SqlDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_meta WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setAppMeta(db: SqlDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    `INSERT INTO app_meta (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    [key, value],
  );
}
