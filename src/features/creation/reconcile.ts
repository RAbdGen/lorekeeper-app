import { SLUG_PREFIXES } from '../../db/spells';
import { isSrdClassId } from '../../rules/classes';
import { getCustomClasses } from '../../rules/customClasses';
import type { GuidedChoices } from './choices';
import {
  LANGUAGE_PICKS,
  backgroundTools,
  boostOptions,
  classChoiceSpecs,
  classSkillChoice,
  backgroundSkills,
  speciesSkillChoice,
  raceSkillSpec,
  classSpells,
  isStandardLanguage,
  maxGuidedLevel,
  primaryClass,
  spellCountsFor,
  spellListClass,
  srdClass,
} from './classData';
import type { StepContext } from './plan';
import { raceBonusSpec, validRaceBonus } from './raceBonuses';
import { backgroundPackages, classPackages, type PackageId, type StartingPackage } from './startingEquipment';

const unique = <T>(list: readonly T[]): T[] => [...new Set(list)];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The choices without what an earlier change made impossible: a skill the class no longer offers, a subclass
 * of a level not reached, a spell of the wrong list or beyond the counts, a boost on an ability the background
 * does not name, (2014) a racial increase that the race does not give. What is only missing or too few stays and is told by the errors of its step. The same
 * object when nothing goes. Pure, and run after every change, so no path leaves a stale choice behind.
 */
export function reconcileChoices(ctx: StepContext): GuidedChoices {
  const { choices, edition } = ctx;
  const chosen = primaryClass(choices);
  const next: GuidedChoices = { ...choices };

  // 2014: level 1 only, the steps above it are not written yet.
  const top = maxGuidedLevel(edition);
  if (choices.classes[0].level > top) next.classes = choices.classes.map((row, i) => (i === 0 ? { ...row, level: top } : row));
  // Before the spells: their number follows the ability scores, racial increases included.
  next.raceBonus = validRaceBonus(raceBonusSpec(ctx), choices.raceBonus);

  if (!chosen) {
    Object.assign(next, { classSkills: [], classOptions: {}, cantrips: [], spells: [] });
    // A class still named here is one of the user's own that was deleted.
    next.classes = next.classes.map((row, i) => ({ ...row, classId: i === 0 ? null : row.classId, subclass: null }));
  } else {
    const { classId } = chosen;
    const level = Math.min(chosen.level, top);
    // 2014 SRD classes are level 1 here, whatever their subclass level in the 2024 data.
    const subclassLevel = isSrdClassId(classId)
      ? edition === '2024'
        ? srdClass(classId).subclassLevel
        : 0
      : (getCustomClasses().get(classId)?.subclassLevel ?? 0);
    const skills = classSkillChoice(edition, classId);
    next.classSkills = unique(choices.classSkills.filter((s) => skills.from.includes(s))).slice(0, skills.count);

    const options: Record<string, string[]> = {};
    for (const spec of classChoiceSpecs(classId, level, edition)) {
      const valid = unique((choices.classOptions[spec.id] ?? []).filter((id) => spec.options.some((o) => o.id === id))).slice(0, spec.count);
      if (valid.length > 0) options[spec.id] = valid;
    }
    next.classOptions = options;

    if (level < subclassLevel && choices.classes[0].subclass !== null) {
      next.classes = next.classes.map((row, i) => (i === 0 ? { ...row, subclass: null } : row));
    }

    // The counts follow the options and, in 2014, the ability scores: the new choices are what they are worked out from.
    const counts = spellCountsFor({ ...ctx, choices: { ...choices, classes: next.classes, classOptions: options, raceBonus: next.raceBonus } });
    const listClass = spellListClass(next, classId);
    const list = classSpells(listClass, edition);
    const own = ctx.customSpells?.filter((s) => s.classes.includes(listClass));
    // A custom spell that was deleted, or moved to another class or level, goes like any other.
    const inList = (slug: string, test: (level: number) => boolean) =>
      slug.startsWith(SLUG_PREFIXES.custom)
        ? (own?.some((s) => s.slug === slug && test(s.level)) ?? true)
        : list.some((s) => s.slug === slug && test(s.level));
    next.cantrips = unique(choices.cantrips.filter((slug) => inList(slug, (l) => l === 0))).slice(0, counts.cantrips);
    next.spells = unique(choices.spells.filter((slug) => inList(slug, (l) => l >= 1 && l <= counts.maxLevel))).slice(0, counts.spells);
  }

  // The boost, the tool and the languages are 2024 choices: a 2014 character has none.
  const allowed = boostOptions(ctx);
  if (edition === '2014') next.boost = null;
  else if (choices.boost) {
    const { plusTwo, plusOne } = choices.boost;
    const keep = (a: typeof plusTwo) => (a !== null && allowed.includes(a) ? a : null);
    const boost = { ...choices.boost, plusTwo: keep(plusTwo), plusOne: keep(plusOne) === keep(plusTwo) ? null : keep(plusOne) };
    next.boost = boost.plusTwo !== plusTwo || boost.plusOne !== plusOne ? boost : choices.boost;
  }
  if (edition === '2014' || !backgroundTools(ctx).typed) next.backgroundTool = '';
  next.languages = edition === '2014' ? [] : unique(choices.languages.filter(isStandardLanguage)).slice(0, LANGUAGE_PICKS);

  // A package that the class or the background does not offer (the class or the background changed under it) goes.
  const offered = (packages: StartingPackage[], id: PackageId | null) => (packages.some((p) => p.id === id) ? id : null);
  next.equipment =
    edition === '2014'
      ? choices.equipment
      : { class: offered(classPackages(ctx), choices.equipment.class), background: offered(backgroundPackages(ctx), choices.equipment.background) };

  // The skill of the species is chosen before the class skills: only from its list, and not one that the background gives.
  // One that the class also took stays (the species wins): the class step flags the overlap, it never loses a pick silently.
  const fromSpecies = speciesSkillChoice(ctx);
  const taken = backgroundSkills(ctx);
  next.speciesSkill = choices.speciesSkill && fromSpecies?.includes(choices.speciesSkill) && !taken.includes(choices.speciesSkill) ? choices.speciesSkill : null;

  // 2014: the skills picked for the race (any, but none that the background or the race already gives); none for another race.
  const race = raceSkillSpec(ctx);
  next.raceSkills = unique(choices.raceSkills.filter((s) => !taken.includes(s) && !race.fixed.includes(s))).slice(0, race.pick);

  return same(next, choices) ? choices : next;
}
