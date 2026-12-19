import type { CustomOrigin } from '../../db/customOrigins';
import type { OriginLookup } from './catalog';

/**
 * Changes of the user's own options, told to the screens that hold them (`useOriginLookup`): the character
 * form stays mounted under the pickers, with a draft that may point to an option edited or deleted above it.
 */
export type OriginChange = { type: 'saved' | 'deleted'; origin: CustomOrigin };

type Listener = (change: OriginChange) => void;

const listeners = new Set<Listener>();
/** The options deleted since the app started, as they were then. A draft lives no longer than that. */
const deleted = new Map<number, CustomOrigin>();

export function announceOriginChange(change: OriginChange): void {
  if (change.type === 'deleted') deleted.set(change.origin.id, change.origin);
  for (const listener of [...listeners]) listener(change);
}

export function onOriginChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The list after a change; a deleted option is never put back. */
export function applyOriginChange(customs: readonly CustomOrigin[], { type, origin }: OriginChange): CustomOrigin[] {
  const others = customs.filter((c) => c.id !== origin.id);
  return type === 'deleted' ? others : [...others, origin].sort((a, b) => a.id - b.id);
}

/** The lookup with the deleted options: only to name a ref that has just gone. */
export function withDeletedOrigins(lookup: OriginLookup): OriginLookup {
  return { ...lookup, customs: new Map([...deleted, ...lookup.customs]) };
}
