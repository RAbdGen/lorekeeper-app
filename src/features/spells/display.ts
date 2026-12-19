/**
 * Casting time for a list row: the part before the first comma, so that
 * "Reaction, which you take when…" reads "Reaction".
 */
export function shortCastingTime(castingTime: string): string {
  const comma = castingTime.indexOf(',');
  return (comma === -1 ? castingTime : castingTime.slice(0, comma)).trim();
}
