import type { SpellBySlug } from '../../db/characterSpells';
import type { Locale } from '../../db/spells';
import { ABILITIES, type Ability, type AbilityScores } from '../../rules/abilities';
import { isSrdClassId } from '../../rules/classes';
import { getCustomClasses } from '../../rules/customClasses';
import { SKILL_IDS } from '../../rules/skills';
import { weaponsOf } from '../../rules/weapons';
import {
  dropMissingCustomRefs,
  emptyDraft,
  formatSpeed,
  setDraftEdition,
  suggestedHpMax,
  type CharacterDraft,
  type FeatureDraft,
  type MissingRefsOptions,
  type SpeedUnit,
} from '../characters/form';
import { weaponAttack } from '../characters/weaponAttack';
import { findSpecies, findSpeciesOption, localized } from '../origins/catalog';
import type { GuidedChoices } from './choices';
import {
  COMMON_LANGUAGE,
  STANDARD_LANGUAGES,
  backgroundFeat,
  backgroundTools,
  classChoiceSpecs,
  classTraining,
  finalScores,
  originSkills,
  primaryClass,
  spellStatus2014,
  srdClass,
} from './classData';
import type { StepContext } from './plan';
import { packageDefenses, startingKit, startingWeapons } from './startingEquipment';
import { backgroundFields, speciesFields } from './steps';

/**
 * The character the choices make, as the draft of the form. Always worked out from an empty character and
 * the whole of the choices, never from a previous result: a choice undone leaves no trace, and the same
 * choices give the same character however many times it runs.
 *
 * A step that brings rules (class, abilities, equipment…) adds here what follows from its choices.
 */
export function deriveCharacter(ctx: StepContext, unit: SpeedUnit, locale: Locale = 'en'): CharacterDraft {
  const { choices, lookup } = ctx;
  const empty = setDraftEdition(emptyDraft(unit), ctx.edition);
  const species = findSpecies(lookup.catalog, choices.species?.ref);
  const option = species ? findSpeciesOption(lookup.catalog, choices.species?.optionRef) : null;
  const speedFt = option?.option.speedFt ?? species?.speedFt ?? null;
  const trained = new Set([...originSkills(ctx), ...choices.classSkills]);
  // A name left alone by a deleted option is what the sheet says, as on the sheets that used the option.
  const textOf = (choice: { ref: string | null; label: string } | null) => (choice?.ref === null ? choice.label : null);

  // The 2014 steps give the abilities, the saving throws and the hit points; the origin feat, the languages, the tools, the
  // class choices and the equipment are 2024 steps (the data has no 2014 ones): a 2014 character has them on the sheet.
  const rules2024 = ctx.edition === '2024';
  const draft: CharacterDraft = {
    ...empty,
    name: choices.name,
    ...speciesFields(ctx),
    ...backgroundFields(ctx),
    originals: { species: textOf(choices.species), background: textOf(choices.background), subclasses: {} },
    alignment: choices.alignment,
    classes: choices.classes.map((row) => ({
      key: row.key,
      classId: row.classId,
      subclass: row.subclass?.label ?? '',
      subclassRef: row.subclass?.ref ?? null,
      original: textOf(row.subclass),
      level: String(row.level),
      spellSaveDcOverride: '',
      spellAttackOverride: '',
    })),
    speed: speedFt === null ? empty.speed : formatSpeed(speedFt, unit),
    skills: Object.fromEntries(
      SKILL_IDS.map((skill) => [skill, { rank: trained.has(skill) ? 1 : 0, override: '' }]),
    ) as CharacterDraft['skills'],
    appearance: choices.appearance,
    personality: choices.personality,
    backstory: choices.backstory,
    ...classFields(ctx, locale),
    ...(rules2024 ? equipmentFields(ctx, locale, empty.coins) : null),
  };
  const weapons = weaponsOf(ctx.edition);
  const scores = Object.fromEntries(ABILITIES.map((a) => [a, Number(draft.abilities[a])])) as AbilityScores;
  // A key that depends on the weapon only: the same choices give the same character.
  draft.attacks = startingWeapons(ctx).flatMap((id) => weapons.filter((w) => w.id === id).map((w) => weaponAttack(w, scores, locale, `attack-${id}`)));
  return { ...draft, hpMax: String(suggestedHpMax(draft) ?? '') };
}

// A key that depends on the choices only: the same choices give the same character.
function classFields(ctx: StepContext, locale: Locale): Pick<CharacterDraft, 'abilities' | 'savingThrows'> & Partial<Pick<CharacterDraft, 'proficiencies' | 'features'>> {
  const { choices } = ctx;
  const chosen = primaryClass(choices);
  // The saving throws are the same in both editions (checked against the SRD 5.1, see `classSkillChoice`).
  // The features of one of the user's own classes are not copied: `autoFeatures` shows them from the class.
  const own = chosen ? getCustomClasses().get(chosen.classId) : undefined;
  const saves: readonly Ability[] = !chosen ? [] : isSrdClassId(chosen.classId) ? srdClass(chosen.classId).savingThrows : (own?.savingThrows ?? []);
  const scores = finalScores(ctx);
  const empty = emptyDraft('ft');
  const training = chosen ? classTraining(chosen.classId, locale) : { weapon: [], armor: [] };
  const common = {
    // Ability scores not set yet stay at 10, as in the empty form.
    abilities: Object.fromEntries(ABILITIES.map((a) => [a, String(scores[a] ?? 10)])) as CharacterDraft['abilities'],
    savingThrows: Object.fromEntries(
      ABILITIES.map((a) => [a, { proficient: saves.includes(a), override: '' }]),
    ) as CharacterDraft['savingThrows'],
  };
  if (ctx.edition === '2014') {
    // The texts of the user's own class are the same in both editions; the SRD weapon lists are 2024 ones.
    if (!own) return common;
    return { ...common, proficiencies: { ...empty.proficiencies, weapon: training.weapon.join(', '), armor: training.armor.join(', '), tool: own.tools } };
  }
  return {
    ...common,
    proficiencies: {
      ...empty.proficiencies,
      // 2014 stays out: its weapon lists differ (Monk, Rogue...) and none was checked against the SRD 5.1.
      weapon: training.weapon.join(', '),
      armor: training.armor.join(', '),
      language: [COMMON_LANGUAGE, ...choices.languages.flatMap((id) => STANDARD_LANGUAGES.find((l) => l.id === id)?.name ?? [])]
        .map((name) => localized(name, locale))
        .join(', '),
      tool: [...backgroundTools(ctx).fixed.map((name) => localized(name, locale)), choices.backgroundTool.trim(), own?.tools].filter(Boolean).join(', '),
    },
    features: choiceFeatures(ctx, locale),
  };
}

/** The equipment of the two packages as the sheet holds it: one line per item, the gold in the coins. */
function equipmentFields(ctx: StepContext, locale: Locale, coins: CharacterDraft['coins']): Pick<CharacterDraft, 'defenses' | 'equipment' | 'coins'> {
  const { lines, gold } = startingKit(ctx, locale);
  return { defenses: packageDefenses(ctx), equipment: lines.join('\n'), coins: { ...coins, gp: gold > 0 ? String(gold) : '' } };
}

const feature = (name: string, description: string, source: FeatureDraft['source'], key: string): FeatureDraft => ({
  key: `feature-${key}`,
  name,
  description,
  source,
  maxUses: '',
  recovery: null,
  cost: null,
  bonus: null,
});

/** The sheet's features that come from a choice: the Origin feat, and each class option picked. */
function choiceFeatures(ctx: StepContext, locale: Locale): FeatureDraft[] {
  const given = backgroundFeat(ctx);
  const name = (n: Parameters<typeof localized>[0]) => localized(n, locale);
  const features = given
    ? [feature(given.variant ? `${name(given.feat.name)} (${given.variant})` : name(given.feat.name), name(given.feat.text), 'feat', 'origin-feat')]
    : [];
  const chosen = primaryClass(ctx.choices);
  if (!chosen) return features;
  for (const spec of classChoiceSpecs(chosen.classId, chosen.level)) {
    for (const id of ctx.choices.classOptions[spec.id] ?? []) {
      const option = spec.options.find((o) => o.id === id);
      if (option) features.push(feature(name(option.name), name(option.text), spec.kind === 'feat' ? 'feat' : 'class', `${spec.id}-${id}`));
    }
  }
  return features;
}

export type GuidedSpell = SpellBySlug;

/** The spells the character starts with, by SRD slug: cantrips known, the others prepared, all through its class. */
export function deriveSpells({ choices, edition }: StepContext): GuidedSpell[] {
  const chosen = primaryClass(choices);
  if (!chosen) return [];
  const sourceClass = chosen.classId;
  return [
    ...choices.cantrips.map((slug) => ({ slug, status: 'known' as const, sourceClass })),
    ...choices.spells.map((slug) => ({ slug, status: edition === '2014' ? spellStatus2014(sourceClass) : ('prepared' as const), sourceClass })),
  ];
}

/**
 * The choices without the custom options that no longer exist, by the very rule of the form
 * (`dropMissingCustomRefs`): the name stays. The same choices when nothing is missing.
 */
export function dropMissingChoices(ctx: StepContext, existing: ReadonlySet<number>, options: MissingRefsOptions = {}): GuidedChoices {
  const before = deriveCharacter(ctx, 'ft');
  const after = dropMissingCustomRefs(before, existing, options);
  if (after === before) return ctx.choices;
  // A choice whose name is unknown is no choice: it is asked again.
  const textOnly = (label: string) => (label.trim() === '' ? null : { ref: null, label });
  const { choices } = ctx;
  const species = textOnly(after.species);
  return {
    ...choices,
    species: after.speciesRef === before.speciesRef ? choices.species : species && { ...species, optionRef: null },
    background: after.backgroundRef === before.backgroundRef ? choices.background : textOnly(after.background),
    equipment: after.backgroundRef === before.backgroundRef ? choices.equipment : { ...choices.equipment, background: null },
    classes: choices.classes.map((row, i) =>
      after.classes[i].subclassRef === before.classes[i].subclassRef ? row : { ...row, subclass: textOnly(after.classes[i].subclass) },
    ),
  };
}
