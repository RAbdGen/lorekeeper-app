import type { Migration } from './index';

/**
 * Schema v11: `character_attacks.build`, what an attack is made of (JSON of `AttackBuild`, `src/rules/attacks.ts`),
 * so that its numbers follow the sheet. JSON `null`: the numbers typed by hand in the other columns, as every attack
 * so far. Additive only.
 */
export const migration011AttackBuilds: Migration = {
  version: 11,
  name: 'attack_builds',
  async up(db) {
    await db.execAsync("ALTER TABLE character_attacks ADD COLUMN build TEXT NOT NULL DEFAULT 'null';");
  },
};
