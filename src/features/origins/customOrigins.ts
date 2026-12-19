import {
  createCustomOrigin,
  customOriginName,
  deleteCustomOrigin,
  updateCustomOrigin,
  type CustomOrigin,
  type CustomOriginPatch,
  type CustomOriginUse,
  type NewCustomOriginInput,
} from '../../db/customOrigins';
import type { Locale } from '../../db/spells';
import type { SqlDatabase } from '../../db/types';
import { findCustom, getOriginCatalog, makeLookup, type OriginCatalog, type OriginLookup } from './catalog';
import { announceOriginChange } from './originChanges';
import { resolveBackground, resolveSpecies, resolveSubclass } from './resolve';

/**
 * Writes on the user's own options, as the screens do them: each one is announced (`originChanges.ts`), so
 * that the lists and forms already mounted follow, whether or not the screen that wrote is still there.
 */
export async function createOrigin(db: SqlDatabase, input: NewCustomOriginInput): Promise<CustomOrigin> {
  const origin = await createCustomOrigin(db, input);
  announceOriginChange({ type: 'saved', origin });
  return origin;
}

export async function updateOrigin(db: SqlDatabase, id: number, patch: CustomOriginPatch): Promise<CustomOrigin> {
  const origin = await updateCustomOrigin(db, id, patch);
  announceOriginChange({ type: 'saved', origin });
  return origin;
}

/**
 * Deletes an option; the characters using it keep its label in `locale` as plain text. `catalog` is the one
 * the label is read from (the embedded one; a test passes its own).
 */
export async function deleteOrigin(
  db: SqlDatabase,
  id: number,
  locale: Locale,
  catalog: OriginCatalog = getOriginCatalog(),
): Promise<CustomOrigin> {
  const origin = await deleteCustomOrigin(db, id, {
    keepLabel: (use, customs) => keptLabel(makeLookup(catalog, customs), use, locale),
  });
  announceOriginChange({ type: 'deleted', origin });
  return origin;
}

/**
 * The text a field keeps when its ref goes: the label shown at that moment in `locale`, never recomposed
 * from the stored text (a snapshot of the choice, maybe older or in the other language).
 */
export function keptLabel(lookup: OriginLookup, use: CustomOriginUse, locale: Locale): string {
  switch (use.field) {
    case 'species': {
      const { label } = resolveSpecies(lookup, use, locale);
      if (label !== '') return label;
      const option = findCustom(lookup, use.speciesOptionRef);
      return option ? customOriginName(option, locale) : '';
    }
    case 'background':
      return resolveBackground(lookup, use, locale).label;
    case 'subclass':
      return resolveSubclass(lookup, use, locale).label;
  }
}
