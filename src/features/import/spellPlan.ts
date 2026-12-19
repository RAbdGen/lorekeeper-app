import type { AddCharacterSpellInput } from '../../db/characterSpells';
import type { ClassId } from '../../rules/classes';
import type { MatchedSpell, SpellMatch } from './matchSpells';
import type { ImportedSpell } from './types';

/** What to do with one spell of the sheet when saving. */
export type SpellResolution =
  | { kind: 'spell'; spellId: number }
  /** Not in the database: keep its name in the character's notes. */
  | { kind: 'note' }
  | { kind: 'skip' };

export interface SpellPlanItem {
  imported: ImportedSpell;
  match: SpellMatch;
  resolution: SpellResolution;
}

/**
 * Starting point of the review: a found spell is added, an ambiguous one
 * starts on its best candidate (the user can change it), a missing one is
 * kept as a note so that nothing printed on the sheet is lost silently.
 */
export function planSpells(matched: readonly MatchedSpell[]): SpellPlanItem[] {
  return matched.map(({ imported, match }) => ({
    imported,
    match,
    resolution:
      match.kind === 'found'
        ? { kind: 'spell', spellId: match.spell.id }
        : match.kind === 'ambiguous'
          ? { kind: 'spell', spellId: match.candidates[0].id }
          : { kind: 'note' },
  }));
}

export function withResolution(
  plan: readonly SpellPlanItem[],
  index: number,
  resolution: SpellResolution,
): SpellPlanItem[] {
  return plan.map((item, i) => (i === index ? { ...item, resolution } : item));
}

export interface IndexedPlanItem extends SpellPlanItem {
  index: number;
}

/** The three groups of the review screen, each item keeping its index in the plan. */
export function groupPlan(plan: readonly SpellPlanItem[]): {
  found: IndexedPlanItem[];
  toChoose: IndexedPlanItem[];
  notFound: IndexedPlanItem[];
} {
  const out = { found: [] as IndexedPlanItem[], toChoose: [] as IndexedPlanItem[], notFound: [] as IndexedPlanItem[] };
  plan.forEach((item, index) => {
    const indexed = { ...item, index };
    if (item.match.kind === 'found') out.found.push(indexed);
    else if (item.match.kind === 'ambiguous') out.toChoose.push(indexed);
    else out.notFound.push(indexed);
  });
  return out;
}

/** Spells to add to the character. A source class the character no longer has is dropped. */
export function spellsToAdd(plan: readonly SpellPlanItem[], classIds: readonly ClassId[]): AddCharacterSpellInput[] {
  const seen = new Set<string>();
  const out: AddCharacterSpellInput[] = [];
  for (const { imported, resolution } of plan) {
    if (resolution.kind !== 'spell') continue;
    const sourceClass = imported.sourceClass && classIds.includes(imported.sourceClass) ? imported.sourceClass : null;
    const key = `${resolution.spellId}:${sourceClass ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ spellId: resolution.spellId, status: imported.status, sourceClass });
  }
  return out;
}

export function keptNames(plan: readonly SpellPlanItem[]): ImportedSpell[] {
  return plan.filter((p) => p.resolution.kind === 'note').map((p) => p.imported);
}

/** Appends the kept spell names to the notes, under `heading` (already translated). */
export function appendSpellNote(notes: string, kept: readonly ImportedSpell[], heading: string): string {
  if (kept.length === 0) return notes;
  const list = kept.map((s) => `${s.name} (${s.level})`).join(', ');
  const line = `${heading} ${list}`;
  return notes.trim() === '' ? line : `${notes.trim()}\n${line}`;
}
