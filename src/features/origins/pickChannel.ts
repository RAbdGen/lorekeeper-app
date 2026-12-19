/**
 * Hands a choice made on a picker screen back to the screen that opened it
 * (the character form), across the navigation stack.
 *
 * The form stays mounted under the picker screens, with its draft in local
 * state: it opens a request with a handler and passes the request id as a
 * route parameter; the picker delivers the choice to that id and goes back.
 * Route parameters cannot carry it back (going back does not merge params
 * into the screen below), and a module variable keyed by request keeps two
 * pickers (a species and a subclass) from mixing their answers. If the app was
 * reloaded in between, the request is gone and the choice is simply dropped.
 */
export type PickResult = (
  | { kind: 'species'; speciesRef: string; optionRef: string | null }
  | { kind: 'background'; ref: string }
  | { kind: 'subclass'; ref: string }
  /** A custom species option created from a species detail, selected on return. */
  | { kind: 'species_option'; ref: string }
) & {
  /** Label in the current language, kept by the form as the text fallback of the ref. */
  label: string;
};

type Handler = (result: PickResult) => void;

const handlers = new Map<string, Handler>();
let seed = 0;

export function openPickRequest(handler: Handler): string {
  seed += 1;
  const id = `pick-${seed}`;
  handlers.set(id, handler);
  return id;
}

export function closePickRequest(id: string): void {
  handlers.delete(id);
}

/** Delivers once: the request is closed afterwards. False when nobody waits for it any more. */
export function deliverPick(id: string | undefined, result: PickResult): boolean {
  if (!id) return false;
  const handler = handlers.get(id);
  if (!handler) return false;
  handlers.delete(id);
  handler(result);
  return true;
}

export function hasPickRequest(id: string | undefined): boolean {
  return id !== undefined && handlers.has(id);
}
