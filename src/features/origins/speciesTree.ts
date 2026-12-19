import { searchTokens } from '../spells/normalize';
import type { OriginEntry, OriginOption } from './entries';

/** A family with more options than this starts folded (ten draconic ancestries), unless it holds the current choice. */
export const FOLD_ABOVE = 4;

export type SpeciesRow =
  | {
      type: 'family';
      key: string;
      entry: OriginEntry;
      /** The species itself is the current choice (no option picked). */
      current: boolean;
      /** Options listed under it right now (all of them, or those that match the search). */
      optionCount: number;
      expanded: boolean;
    }
  | { type: 'option'; key: string; entry: OriginEntry; option: OriginOption; current: boolean };

export interface SpeciesRowsInput {
  query: string;
  currentRef: string | null;
  currentOption: string | null;
  /** What the user folded or unfolded, by species ref; wins over everything else. */
  toggled: Readonly<Record<string, boolean>>;
}

const matches = (names: readonly string[], tokens: readonly string[]) =>
  tokens.length === 0 || names.some((name) => tokens.every((token) => name.includes(token)));

/**
 * The rows of the species picker: each species (a family), and under it its options when it is unfolded.
 * `entries` are the ones the edition and the search already kept (see `filterOriginEntries`).
 *
 * - without a search, every option is listed; with one, the options that match it (all of them when the
 *   species itself matches);
 * - a family is unfolded unless it has more than `FOLD_ABOVE` options and does not hold the current choice;
 *   a search that finds an option and not the species unfolds the family so that the option is seen;
 * - the current choice is marked on the row that is it: the option, else the species.
 * Rows are distinct kinds with their own keys (a list can tell them apart), never sticky headers.
 */
export function speciesRows(entries: readonly OriginEntry[], input: SpeciesRowsInput): SpeciesRow[] {
  const tokens = searchTokens(input.query);
  const rows: SpeciesRow[] = [];
  for (const entry of entries) {
    const isCurrent = entry.ref === input.currentRef;
    const currentOption = isCurrent ? entry.options.find((o) => o.ref === input.currentOption) : undefined;
    const selfMatch = matches(entry.selfNames, tokens);
    const shown = entry.options.filter((o) => matches(o.searchNames, tokens));
    const foundByOption = tokens.length > 0 && !selfMatch && shown.length > 0;
    const expanded =
      shown.length > 0 &&
      (input.toggled[entry.ref] ?? (foundByOption || entry.options.length <= FOLD_ABOVE || currentOption !== undefined));
    rows.push({
      type: 'family',
      key: `family:${entry.ref}`,
      entry,
      current: isCurrent && !currentOption,
      optionCount: shown.length,
      expanded,
    });
    if (expanded) {
      for (const option of shown) {
        rows.push({ type: 'option', key: `option:${option.ref}`, entry, option, current: option === currentOption });
      }
    }
  }
  return rows;
}
