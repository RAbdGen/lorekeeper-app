import { COINS, PROFICIENCY_KINDS, type NewCharacterInput } from '../../db/characters';
import type { Locale } from '../../db/spells';
import { ABILITIES } from '../../rules/abilities';
import { SKILL_IDS } from '../../rules/skills';
import {
  emptyAttackDraft,
  emptyClassDraft,
  emptyDraft,
  emptyFeatureDraft,
  formatSpeed,
  setDraftEdition,
  type CharacterDraft,
  type SpeedUnit,
} from '../characters/form';
import type { OriginCatalog } from '../origins';
import { linkImportedOrigins } from './linkOrigins';

const text = (value: number | null | undefined): string => (value == null ? '' : String(value));

/**
 * The form draft of an imported character: starts from `emptyDraft()` (so that
 * fields the form adds later get their default) and overlays what the import
 * found. The review screen's "edit first" opens the form with it, and "save"
 * goes through the same `validateDraft` as the form.
 *
 * The edition goes through `setDraftEdition`, so the spell ruleset follows it
 * (a 2014 sheet gets 2014 spells) until the user picks one in the form.
 */
export function draftFromImport(
  character: NewCharacterInput,
  unit: SpeedUnit,
  /** Species, background and subclass recognised in the SRD of the edition are linked (see `linkImportedOrigins`). */
  link?: { catalog: OriginCatalog; locale: Locale },
): CharacterDraft {
  const draft = baseDraftFromImport(character, unit);
  return link ? linkImportedOrigins(draft, link.catalog, link.locale) : draft;
}

function baseDraftFromImport(character: NewCharacterInput, unit: SpeedUnit): CharacterDraft {
  const base: CharacterDraft = setDraftEdition(emptyDraft(unit), character.edition ?? '2014');
  const abilities = { ...base.abilities };
  for (const a of ABILITIES) if (character.abilities?.[a] !== undefined) abilities[a] = String(character.abilities[a]);

  const savingThrows = { ...base.savingThrows };
  for (const a of ABILITIES) {
    const s = character.savingThrows?.[a];
    if (s) savingThrows[a] = { proficient: s.proficient ?? false, override: text(s.override) };
  }
  const skills = { ...base.skills };
  for (const id of SKILL_IDS) {
    const s = character.skills?.[id];
    if (s) skills[id] = { rank: s.rank ?? 0, override: text(s.override) };
  }
  const proficiencies = { ...base.proficiencies };
  for (const kind of PROFICIENCY_KINDS) {
    const list = character.proficiencies?.[kind];
    if (list) proficiencies[kind] = list.join(', ');
  }
  const coins = { ...base.coins };
  for (const coin of COINS) {
    const amount = character.coins?.[coin];
    if (amount) coins[coin] = String(amount);
  }
  const classes = (character.classes ?? []).map((c) => ({
    ...emptyClassDraft(c.classId),
    subclass: c.subclass ?? '',
    // On the row until the save: the original follows the class, which the user may have to correct.
    original: c.subclass?.trim() || null,
    level: String(c.level),
    spellSaveDcOverride: text(c.spellSaveDcOverride),
    spellAttackOverride: text(c.spellAttackOverride),
  }));

  return {
    ...base,
    name: character.name,
    species: character.species ?? '',
    background: character.background ?? '',
    // What the sheet says: kept apart from the first moment, even if a choice replaces it before saving.
    originals: {
      species: character.species?.trim() || null,
      background: character.background?.trim() || null,
      subclasses: {},
    },
    alignment: character.alignment ?? null,
    abilities,
    classes: classes.length > 0 ? classes : base.classes,
    hpMax: text(character.hpMax),
    xp: character.xp ? String(character.xp) : '',
    armorClassOverride: text(character.armorClassOverride),
    speed: character.speedFt === undefined ? base.speed : formatSpeed(character.speedFt, unit),
    initiativeBonus: character.initiativeBonus ? String(character.initiativeBonus) : '',
    passivePerceptionOverride: text(character.passivePerceptionOverride),
    inspiration: character.inspiration ?? false,
    savingThrows,
    skills,
    proficiencies,
    features: (character.features ?? []).map((f) => ({
      ...emptyFeatureDraft(),
      name: f.name,
      description: f.description ?? '',
      source: f.source ?? 'other',
    })),
    attacks: (character.attacks ?? []).map((a) => ({
      ...emptyAttackDraft(),
      name: a.name,
      attackBonus: text(a.attackBonus),
      damage: a.damage ?? '',
      damageType: a.damageType ?? '',
      notes: a.notes ?? '',
    })),
    coins,
    slotOverrides: base.slotOverrides.map((_, i) => text(character.slotOverrides?.slots[i])),
    pactSlotsMax: text(character.slotOverrides?.pact?.max),
    pactSlotLevel: text(character.slotOverrides?.pact?.slotLevel),
    equipment: character.equipment ?? '',
    appearance: character.appearance ?? '',
    personality: character.personality ?? '',
    backstory: character.backstory ?? '',
    notes: character.notes ?? '',
  };
}
