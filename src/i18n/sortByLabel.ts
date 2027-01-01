/** The ids of the rules follow the English names; a list on screen follows the names it shows. */
export function sortByLabel<T>(items: readonly T[], labelOf: (item: T) => string, locale: string): T[] {
  return [...items].sort((a, b) => labelOf(a).localeCompare(labelOf(b), locale));
}
