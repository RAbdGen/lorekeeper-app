import {
  createCharacterDraft,
  getCharacterDraft,
  listCharacterDrafts,
  saveCharacterDraft,
  type CharacterDraftRow,
} from '../../db/characterDrafts';
import type { CharacterEdition } from '../../db/characters';
import type { SqlDatabase } from '../../db/types';
import { getOriginCatalog, makeLookup } from '../origins/catalog';
import { emptyChoices, isPristine, type GuidedChoices } from './choices';
import { DRAFT_VERSION, DraftReadError, parseChoices, serializeChoices, type UnreadableReason } from './draftJson';
import { STEP_PLANS, visibleSteps } from './plan';
import { reconcileChoices } from './reconcile';
import { stepLogic, stepsWritten, type WrittenStepId } from './steps';

export interface GuidedDraft {
  id: number;
  edition: CharacterEdition;
  /** Step the user was on; maybe one this version no longer has (see `resumeStep`). */
  step: string;
  choices: GuidedChoices;
  updatedAt: string;
}

/** An unreadable draft stays in the database until the user deletes it. */
export type StoredDraft =
  | { status: 'ready'; draft: GuidedDraft }
  | { status: 'unreadable'; id: number; edition: CharacterEdition; reason: UnreadableReason; updatedAt: string };

export function readDraft(row: CharacterDraftRow): StoredDraft {
  const { id, edition, step, updatedAt } = row;
  try {
    if (row.mode !== 'guided') throw new DraftReadError('version', `Mode ${row.mode}`);
    return { status: 'ready', draft: { id, edition, step, updatedAt, choices: parseChoices(row.draftVersion, row.json) } };
  } catch (e) {
    console.warn(`[creation] draft ${id} unreadable`, e instanceof Error ? e.message : e);
    return { status: 'unreadable', id, edition, updatedAt, reason: e instanceof DraftReadError ? e.reason : 'damaged' };
  }
}

/** The drafts to resume, most recent first; those in which nothing was chosen are left out. */
export async function listDrafts(db: SqlDatabase): Promise<StoredDraft[]> {
  const drafts = (await listCharacterDrafts(db)).map(readDraft);
  return drafts.filter((d) => d.status === 'unreadable' || !isPristine(d.draft.choices));
}

/**
 * A draft stored when the steps came in another order may stand past steps that are now earlier and not done (the
 * class choices used to come before the background). It resumes at the first of them; a draft on the recap stays there.
 * The draft written by this version never has such a step: each step is done before the next one is reached.
 */
export function rewindDraft(draft: GuidedDraft): GuidedDraft {
  const { edition, step } = draft;
  const order = STEP_PLANS[edition].map((s) => s.id);
  const at = order.findIndex((id) => id === step);
  if (step === 'recap' || at < 0) return draft;
  const ctx = { edition, choices: draft.choices, lookup: makeLookup(getOriginCatalog(), []) };
  const reconciled = { ...ctx, choices: reconcileChoices(ctx) };
  const undone = visibleSteps(reconciled, stepsWritten(edition)).find(
    (id) => order.indexOf(id) <= at && stepLogic(id as WrittenStepId).errors(reconciled).length > 0,
  );
  return undone && undone !== step ? { ...draft, step: undone } : draft;
}

export async function loadDraft(db: SqlDatabase, id: number): Promise<StoredDraft | null> {
  const row = await getCharacterDraft(db, id);
  const found = row && readDraft(row);
  return found?.status === 'ready' ? { status: 'ready', draft: rewindDraft(found.draft) } : found;
}

const contentOf = (step: string, choices: GuidedChoices) => ({ step, draftVersion: DRAFT_VERSION, json: serializeChoices(choices) });

/**
 * Id of the draft to start with: a draft of this edition in which nothing was chosen is used again, so that
 * opening the guided creation and leaving it does not pile up empty drafts.
 */
export async function startDraft(db: SqlDatabase, edition: CharacterEdition): Promise<number> {
  for (const row of await listCharacterDrafts(db)) {
    if (row.edition !== edition) continue;
    const found = readDraft(row);
    if (found.status === 'ready' && isPristine(found.draft.choices)) return found.draft.id;
  }
  return createCharacterDraft(db, { mode: 'guided', edition, ...contentOf(STEP_PLANS[edition][0].id, emptyChoices()) });
}

export interface DraftState {
  step: string;
  choices: GuidedChoices;
}

export function saveDraft(db: SqlDatabase, id: number, { step, choices }: DraftState): Promise<void> {
  return saveCharacterDraft(db, id, contentOf(step, choices));
}
