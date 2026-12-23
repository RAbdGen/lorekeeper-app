import type { CharacterSpellStatus } from '../../db/characterSpells';
import type { NewCharacterInput } from '../../db/characters';
import type { SrdClassId } from '../../rules/classes';

/**
 * Common shape of every import (PDF sheet today, XML later): a source turns
 * the bytes of a file into a draft, which the review screen shows before
 * anything is saved.
 */

export type ImportWarningCode =
  /** A field of the sheet was not found; `field` names it. */
  | 'fieldMissing'
  /** The ability modifier printed on the sheet does not match its score. */
  | 'abilityModMismatch'
  | 'proficiencyBonusMismatch'
  /** Proficiency deduced from the total: Expertise (rank 2). */
  | 'skillExpertise'
  /** The total fits no proficiency rank: it is kept as a manual total. */
  | 'skillOverride'
  /** Non-proficient skills at half the Proficiency Bonus (Jack of All Trades): totals kept; `count` skills. */
  | 'skillHalfProficiency'
  | 'saveOverride'
  | 'hitDiceMismatch'
  | 'classUnknown'
  /** A class level below 1 on the sheet: the class is ignored. */
  | 'classLevelInvalid'
  /** A class level above the maximum: lowered to it. */
  | 'classLevelClamped'
  /** Experience points present but not a number. */
  | 'xpUnreadable'
  /** A coin amount present but not a number. */
  | 'coinUnreadable'
  | 'alignmentUnknown'
  | 'speedUnknown'
  | 'slotOverride'
  | 'spellNoLevel'
  /** Spells printed twice (domain spells): kept once, as always prepared; `count` of them. */
  | 'spellDuplicate'
  | 'spellClassUnknown'
  | 'attackNoBonus';

export interface ImportWarning {
  code: ImportWarningCode;
  /** Values for the message. `skill` and `ability` hold codes the screen translates. */
  params?: Record<string, string | number>;
}

/** A spell as written on the sheet, before it is matched with the spell database. */
export interface ImportedSpell {
  /** Name as printed (lower case, French for AideDD). */
  name: string;
  /** 0 = cantrip. */
  level: number;
  status: CharacterSpellStatus;
  sourceClass: SrdClassId | null;
}

export interface ImportedCharacterDraft {
  /** `ImportSource.id` that produced the draft. */
  source: string;
  /** Ready for `createCharacter`; edition and manual totals (overrides) included. */
  character: NewCharacterInput;
  spells: ImportedSpell[];
  warnings: ImportWarning[];
}

export interface ImportSource {
  id: string;
  /** MIME types offered by the file picker. */
  mimeTypes: string[];
  /** Throws `ImportError` when the file is not something this source can read. */
  parse(bytes: Uint8Array): Promise<ImportedCharacterDraft>;
}

export type ImportErrorCode =
  /** Not a PDF / not readable at all. */
  | 'unreadable'
  | 'encrypted'
  /** A PDF, but with no text or an unsupported structure. */
  | 'unsupported'
  /** A PDF with text, but not an AideDD character sheet. */
  | 'notASheet'
  /** An AideDD sheet printed at a scale too far from 100 % to be read. */
  | 'badScale'
  /** Unexpected failure while reading the sheet's content (a bug, not a bad file). */
  | 'parseFailed';

export class ImportError extends Error {
  code: ImportErrorCode;
  constructor(code: ImportErrorCode, message: string) {
    super(message);
    this.name = 'ImportError';
    this.code = code;
  }
}
