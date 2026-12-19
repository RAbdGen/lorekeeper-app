/**
 * The guided creation (2024 levels 1–3, 2014 level 1) is on since v0.1. Set it back to false to hide it:
 * "New character" then opens the free form directly.
 *
 * Drafts now exist on phones: every change of the shape of the choices needs a new `DRAFT_VERSION`
 * (see `draftJson.ts`).
 */
export const GUIDED_CREATION_ENABLED: boolean = true;

/** Where "New character" leads. */
export const newCharacterRoute = (guided: boolean = GUIDED_CREATION_ENABLED) =>
  guided ? ('/character/new' as const) : ('/character/free' as const);
