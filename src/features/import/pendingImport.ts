import type { PickedFile } from './pickFile';

/**
 * The file chosen in the picker, handed to the import screen without going
 * through the route. A route parameter is URL-encoded and decoded again by
 * the router, and the picker's URI is already percent-encoded
 * (`Name%20(1).pdf`): it would be decoded twice and no longer name the file.
 * A module variable carries it instead; the screen takes it once on opening.
 */
let pending: Pick<PickedFile, 'uri' | 'size' | 'name'> | null = null;

export function setPendingImport(file: Pick<PickedFile, 'uri' | 'size' | 'name'>): void {
  pending = file;
}

/** The waiting file, once: the next call returns null until a new file is set. */
export function takePendingImport(): Pick<PickedFile, 'uri' | 'size' | 'name'> | null {
  const file = pending;
  pending = null;
  return file;
}
