const listeners = new Set<() => void>();

/** Calls `listener` after an import: what a mounted tab keeps in memory (spells, edition) is out of date. */
export function onDataImported(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyDataImported(): void {
  listeners.forEach((listener) => listener());
}
