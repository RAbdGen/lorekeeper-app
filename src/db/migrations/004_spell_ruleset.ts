import type { Migration } from "./index";

/**
 * Schema v4: which spells a character may use (`spell_ruleset`).
 *
 * Additive only: one column, so every v3 character keeps all its values. The
 * ruleset starts equal to the character's `edition` (the spell choice follows
 * the edition until the user picks one), so a 2014 sheet keeps 2014 spells. It is distinct from `edition` (the rules the
 * sheet's numbers follow): a 2024 character set to `'homebrew'` sees the 2014
 * spells too.
 * - `'2024'`: 2024 spells (SRD and imported) and custom spells;
 * - `'2014'`: 2014 spells and custom spells;
 * - `'homebrew'`: all of them.
 *
 * Exception to "never edit a shipped migration": this one was never shipped (not
 * on `main`, in no APK or OTA), so the `UPDATE` below was added in place rather
 * than in a v6 migration. No installed database has run it.
 */
export const migration004SpellRuleset: Migration = {
  version: 4,
  name: 'spell_ruleset',
  async up(db) {
    await db.execAsync(
      "ALTER TABLE characters ADD COLUMN spell_ruleset TEXT NOT NULL DEFAULT '2024' CHECK (spell_ruleset IN ('2024', '2014', 'homebrew'))",
    );
    // Existing characters: the choice follows their edition (DEFAULT '2024' alone would flip 2014 sheets to 2024).
    await db.execAsync('UPDATE characters SET spell_ruleset = edition');
  },
};
