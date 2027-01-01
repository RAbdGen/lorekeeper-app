import { parseInteger, totalDraftLevel, type CharacterDraft } from '@/features/characters';
import type { OriginLookup, PickResult } from '@/features/origins';
import {
  ABILITIES,
  MAX_CHARACTER_LEVEL,
  proficiencyBonus,
  spellcastingOf,
  type AbilityScores,
  type ClassId,
} from '@/rules';

export type Update = (change: (draft: CharacterDraft) => CharacterDraft) => void;

export type SectionId =
  | 'identity'
  | 'classes'
  | 'abilities'
  | 'combat'
  | 'saves'
  | 'skills'
  | 'spellcasting'
  | 'spells'
  | 'features'
  | 'attacks'
  | 'proficiencies'
  | 'inventory'
  | 'story';

/** Which section shows the error of a field path, so that a failed save opens it. */
export function sectionOf(path: string): SectionId {
  const head = path.split('.')[0];
  if (head === 'name') return 'identity';
  if (head === 'classes') return path.includes('Override') ? 'spellcasting' : 'classes';
  if (head === 'abilities') return 'abilities';
  if (head === 'savingThrows') return 'saves';
  if (head === 'skills') return 'skills';
  if (head === 'slotOverrides' || head === 'pactSlotsMax' || head === 'pactSlotLevel') return 'spellcasting';
  if (head === 'features') return 'features';
  if (head === 'attacks') return 'attacks';
  if (head === 'coins') return 'inventory';
  return 'combat';
}

export const OPEN_BY_DEFAULT: SectionId[] = ['identity', 'classes', 'abilities', 'combat'];

/** Values the placeholders show ("Auto (+5)") while the user types. */
export interface Derived {
  scores: AbilityScores;
  pb: number;
  casters: ClassId[];
}

export function derive(draft: CharacterDraft): Derived {
  const scores = {} as AbilityScores;
  for (const ability of ABILITIES) {
    const value = parseInteger(draft.abilities[ability]);
    scores[ability] = Number.isNaN(value) || value < 1 || value > 30 ? 10 : value;
  }
  const level = Math.min(MAX_CHARACTER_LEVEL, Math.max(1, totalDraftLevel(draft)));
  const casters = draft.classes.flatMap((c) =>
    c.classId && spellcastingOf(c.classId, c.subclassRef).progression !== 'none' ? [c.classId] : [],
  );
  return { scores, pb: proficiencyBonus(level), casters };
}

export interface SectionProps {
  draft: CharacterDraft;
  update: Update;
  errorText: (path: string) => string | null;
  derived: Derived;
  lookup: OriginLookup;
  /** Opens a pick request; the handler receives the picker's choice. */
  request: (handler: (result: PickResult) => void) => string;
}
