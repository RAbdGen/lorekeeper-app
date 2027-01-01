import { loadSrdOrigins } from '../../../data/origins';
import type { CustomOrigin } from '../../../db/customOrigins';
import { buildOriginCatalog, makeLookup } from '../../origins';
import {
  clearDraftSubclass,
  emptyClassDraft,
  emptyDraft,
  offeredOriginals,
  setDraftSpecies,
  setDraftSubclass,
  validateDraft,
  type CharacterDraft,
} from '../form';

// The SRD alone: these tests are about its entries, whatever the official index holds.
const catalog = buildOriginCatalog(loadSrdOrigins());
const empty = makeLookup(catalog, []);

/** An imported 2014 sheet: a wizard whose subclass and race are free texts. */
function importedDraft(): CharacterDraft {
  const base = emptyDraft('ft');
  return {
    ...base,
    name: 'Test',
    edition: '2014',
    species: 'Nain des collines',
    originals: { species: 'Nain des collines', background: null, subclasses: {} },
    hpMax: '10',
    classes: [{ ...emptyClassDraft('wizard'), subclass: 'Évocateur', original: 'Évocateur' }],
  };
}

describe('the originals the form offers back', () => {
  it('offers the sheet text while nothing is chosen, as before', () => {
    const draft = importedDraft();
    expect(offeredOriginals(draft, empty).subclasses[draft.classes[0].key]).toBe('Évocateur');
    expect(offeredOriginals(draft, empty).species).toBe('Nain des collines');
  });

  it('offers nothing when the catalog subclass chosen is the one the sheet names (alias of the other edition)', () => {
    const draft = importedDraft();
    const key = draft.classes[0].key;
    const chosen = setDraftSubclass(draft, key, 'srd:2014:school-of-evocation', 'École de l’Évocation');
    expect(offeredOriginals(chosen, empty).subclasses[key]).toBeNull();
    const evoker = setDraftSubclass(draft, key, 'srd:2024:evoker', 'Évocateur');
    expect(offeredOriginals(evoker, empty).subclasses[key]).toBeNull();
  });

  it('keeps offering the sheet text when another subclass is chosen, and once the choice is cleared', () => {
    const draft = importedDraft();
    const key = draft.classes[0].key;
    expect(offeredOriginals(setDraftSubclass(draft, key, 'srd:2014:champion', 'Champion'), empty).subclasses[key]).toBe('Évocateur');
    const cleared = clearDraftSubclass(setDraftSubclass(draft, key, 'srd:2014:school-of-evocation', 'x'), key);
    expect(offeredOriginals(cleared, empty).subclasses[key]).toBe('Évocateur');
  });

  it('does not offer it either when the user already has an option of that name, which stays as it is', () => {
    const own: CustomOrigin = {
      id: 7,
      ref: 'custom:7',
      kind: 'subclass',
      classId: 'wizard',
      parentRef: null,
      edition: null,
      name: { fr: 'Évocateur', en: 'Evoker' },
      description: { fr: '', en: '' },
      features: [],
      skills: [],
      spells: [],
      spellcasting: null,
      abilityBonuses: {},
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const lookup = makeLookup(catalog, [own]);
    const draft = importedDraft();
    const key = draft.classes[0].key;
    const chosen = setDraftSubclass(draft, key, 'custom:7', 'Évocateur');
    expect(offeredOriginals(chosen, lookup).subclasses[key]).toBeNull();
    expect(lookup.customs.get(7)).toBe(own);
  });

  it('a race and its subrace are not the race alone', () => {
    const draft = importedDraft();
    expect(offeredOriginals(setDraftSpecies(draft, 'srd:2014:dwarf', null, 'Nain'), empty).species).toBe('Nain des collines');
    expect(
      offeredOriginals(setDraftSpecies(draft, 'srd:2014:dwarf', 'srd:2014:dwarf/hill-dwarf', 'Nain des collines'), empty).species,
    ).toBeNull();
  });

  it('never changes the original texts that are saved', () => {
    const draft = importedDraft();
    const key = draft.classes[0].key;
    const chosen = setDraftSubclass(
      setDraftSpecies(draft, 'srd:2014:dwarf', 'srd:2014:dwarf/hill-dwarf', 'Nain des collines'),
      key,
      'srd:2014:school-of-evocation',
      'École de l’Évocation',
    );
    offeredOriginals(chosen, empty);
    const result = validateDraft(chosen, 'ft');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.patch.originals.species).toBe('Nain des collines');
      expect(result.patch.originals.subclasses).toEqual({ wizard: 'Évocateur' });
    }
  });
});
