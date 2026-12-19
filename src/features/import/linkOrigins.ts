import type { Locale } from '../../db/spells';
import {
  setDraftBackground,
  setDraftSpecies,
  setDraftSubclass,
  type CharacterDraft,
} from '../characters/form';
import {
  describeBackground,
  describeSpecies,
  describeSpeciesOption,
  describeSubclass,
  localized,
  recognizeBackground,
  recognizeSpecies,
  recognizeSubclass,
  speciesWithOption,
  type OriginCatalog,
} from '../origins';

/**
 * Links what an imported sheet says to the catalog entry (SRD or official index) of the character's edition when the text names exactly
 * one: species and option, background, and the subclass of each class (by name or alias, in that class). What
 * does not match stays free text, as before. The text of the sheet is never touched: it stays the original
 * text of its field (see `setDraftSpecies`), and the user sees the choice in the form and can change it. Only
 * the link and its label are set, so no number of the sheet changes.
 */
export function linkImportedOrigins(draft: CharacterDraft, catalog: OriginCatalog, locale: Locale): CharacterDraft {
  const edition = draft.edition;
  let next = draft;

  if (next.speciesRef === null && next.species.trim() !== '') {
    const found = recognizeSpecies(catalog, next.species, edition);
    const species = describeSpecies(catalog, found?.speciesRef);
    if (found && species) {
      const option = describeSpeciesOption(catalog, found.optionRef);
      const label = speciesWithOption(localized(species.name, locale), option ? localized(option.name, locale) : null);
      next = setDraftSpecies(next, found.speciesRef, found.optionRef, label);
    }
  }

  if (next.backgroundRef === null && next.background.trim() !== '') {
    const ref = recognizeBackground(catalog, next.background, edition);
    const background = describeBackground(catalog, ref);
    if (ref && background) next = setDraftBackground(next, ref, localized(background.name, locale));
  }

  for (const row of draft.classes) {
    if (row.classId === null || row.subclassRef !== null || row.subclass.trim() === '') continue;
    const ref = recognizeSubclass(catalog, row.subclass, edition, row.classId);
    const subclass = describeSubclass(catalog, ref);
    if (ref && subclass) next = setDraftSubclass(next, row.key, ref, localized(subclass.name, locale));
  }
  return next;
}
