import type { SrdClassId } from '../rules/classes';
import type { SrdClass } from './classes';
import type { LocalizedText } from './origins';
import meta from './srd51-classes.meta.json';

/**
 * The 12 classes of the SRD 5.1 (2014 rules), in English and French, generated
 * by scripts/srd/classes51/ into `srd51-classes/<class>.json`. Never merged
 * with the 2024 ones (`classes.ts`), whose types and text markup it shares.
 * Subclasses are linked, not copied: see `srd-origins.json` (edition 2014).
 *
 * What differs from a 2024 class:
 * - `preparedSpells` is always null: the casters that learn spells have a
 *   `spells-known` column, the others prepare from a formula in the text;
 * - the value of a column can be `"unlimited"` (Rages at level 20);
 * - no feature gives a feat; a prerequisite `option` is a Pact Boon option.
 *
 * Source: SRD 5.1 under CC BY 4.0, see `attribution.ts` and NOTICE.md.
 */
export type Srd51Class = Pick<
  SrdClass,
  | 'id'
  | 'name'
  | 'hitDie'
  | 'savingThrows'
  | 'skills'
  | 'spellcasting'
  | 'subclassLevel'
  | 'subclassLevels'
  | 'subclasses'
  | 'columns'
  | 'levels'
  | 'features'
  | 'optionLists'
> & {
  edition: '2014';
  weapons: { text: LocalizedText };
  armor: { text: LocalizedText };
  /** Null when the class gives no tool proficiency. */
  tools: { text: LocalizedText } | null;
};

/** Version of the embedded data, read from the small metadata file. Every file carries it. */
export const SRD51_CLASSES_VERSION: string = meta.version;

type ClassFile = { version: string; class: Srd51Class };

// One literal `require` per file: the bundler needs them, and each module is only evaluated when it is asked for.
const CLASS_FILES: Record<SrdClassId, () => unknown> = {
  barbarian: () => require('./srd51-classes/barbarian.json'),
  bard: () => require('./srd51-classes/bard.json'),
  cleric: () => require('./srd51-classes/cleric.json'),
  druid: () => require('./srd51-classes/druid.json'),
  fighter: () => require('./srd51-classes/fighter.json'),
  monk: () => require('./srd51-classes/monk.json'),
  paladin: () => require('./srd51-classes/paladin.json'),
  ranger: () => require('./srd51-classes/ranger.json'),
  rogue: () => require('./srd51-classes/rogue.json'),
  sorcerer: () => require('./srd51-classes/sorcerer.json'),
  warlock: () => require('./srd51-classes/warlock.json'),
  wizard: () => require('./srd51-classes/wizard.json'),
};

/** One class with all its texts. */
export function loadSrd51Class(id: SrdClassId): Srd51Class {
  const file = CLASS_FILES[id]() as ClassFile;
  if (file.version !== SRD51_CLASSES_VERSION) {
    throw new Error(`srd51-classes/${id}.json (${file.version}) and srd51-classes.meta.json (${SRD51_CLASSES_VERSION}) differ: rerun scripts/srd/classes51/build.ts`);
  }
  return file.class;
}
