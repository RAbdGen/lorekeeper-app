/** `2026-12-01T14:30:05.123Z` → `2026-12-01-143005`, safe in a file name. UTC. */
export const stamp = (iso: string): string => `${iso.slice(0, 10)}-${iso.slice(11, 19).replace(/:/g, '')}`;

const RESCUE_RE = /^rescue-(\d+)\.json$/;

export const rescueName = (iso: string): string => `rescue-${Date.parse(iso)}.json`;

export const rescueDate = (name: string): string => new Date(Number(RESCUE_RE.exec(name)?.[1] ?? 0)).toISOString();

/** The safety copies of a folder, oldest first; anything else in it is ignored. */
export const sortRescues = (names: readonly string[]): string[] =>
  names
    .filter((name) => RESCUE_RE.test(name))
    .sort((a, b) => Number(RESCUE_RE.exec(a)?.[1]) - Number(RESCUE_RE.exec(b)?.[1]));
