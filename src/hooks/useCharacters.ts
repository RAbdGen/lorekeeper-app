import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import {
  getCharacter,
  getClassResources,
  getFeatureUses,
  getSpell,
  getSpellSlots,
  listCharacterSpells,
  listCharacters,
  type Character,
  type CharacterSpell,
  type CharacterSummary,
  type Locale,
  type ResourceState,
  type SpellSlotState,
} from '@/db';
import { withSubclassSpells } from '@/features/characters';

type Load<T> = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | { status: 'ready'; data: T };

/**
 * Runs `load` each time the screen gains focus (first display and every
 * return from a pushed screen: edit, duplicate, spell picker), keeping the
 * previous data on screen while it reloads.
 */
export function useFocusedLoad<T>(load: () => Promise<T | null>): Load<T> & { reload: () => void } {
  const [state, setState] = useState<Load<T>>({ status: 'loading' });
  const [revision, setRevision] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      load().then(
        (data) => {
          if (!cancelled) setState(data === null ? { status: 'missing' } : { status: 'ready', data });
        },
        () => {
          if (!cancelled) setState((previous) => (previous.status === 'ready' ? previous : { status: 'error' }));
        },
      );
      return () => {
        cancelled = true;
      };
      // `revision` re-runs the load on demand (retry, after a write on the same screen).
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, revision]),
  );

  const reload = useCallback(() => setRevision((n) => n + 1), []);
  return { ...state, reload };
}

export function useCharacterList() {
  const db = useSQLiteContext();
  const load = useCallback(() => listCharacters(db), [db]);
  return useFocusedLoad<CharacterSummary[]>(load);
}

export interface CharacterSheetData {
  character: Character;
  /** The spells the character has, one per row of its sheet. */
  spells: CharacterSpell[];
  /** Those, and the ones its subclasses give: what the sheet and the play mode show. */
  sheetSpells: CharacterSpell[];
  /** The texts of those the user wrote or imported, by slug: what they add to an attack is read in them. */
  spellTexts: Record<string, string>;
  slots: SpellSlotState;
  resources: ResourceState[];
  /** Uses spent of the features of the user's own options, by feature key. */
  featureUses: Record<string, number>;
}

export function useCharacterSheet(characterId: number, locale: Locale) {
  const db = useSQLiteContext();
  const load = useCallback(async (): Promise<CharacterSheetData | null> => {
    if (!Number.isInteger(characterId)) return null;
    const character = await getCharacter(db, characterId);
    if (!character) return null;
    const [spells, slots, resources, featureUses] = await Promise.all([
      listCharacterSpells(db, characterId, locale),
      getSpellSlots(db, characterId),
      getClassResources(db, characterId),
      getFeatureUses(db, characterId),
    ]);
    const sheetSpells = await withSubclassSpells(db, character, spells, locale);
    const typed = await Promise.all(sheetSpells.filter((s) => s.spell.source !== 'srd').map((s) => getSpell(db, s.spellId, locale)));
    const spellTexts = Object.fromEntries(typed.flatMap((s) => (s ? [[s.slug, s.description]] : [])));
    return { character, spells, sheetSpells, spellTexts, slots, resources, featureUses };
  }, [db, characterId, locale]);
  return useFocusedLoad<CharacterSheetData>(load);
}
