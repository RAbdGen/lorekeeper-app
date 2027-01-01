import { ABILITIES, type Ability } from '../../rules/abilities';
import { MAX_ABILITY_BONUS, type ScoreBonuses } from '../../db/customOrigins';
import { findCustom, findSpecies, findSpeciesOption } from '../origins/catalog';
import type { StepContext } from './plan';

/** The most a typed increase can be (a race the SRD does not know: only its player knows). */
export const MAX_FREE_BONUS = MAX_ABILITY_BONUS;

/** What a 2014 race (and its subrace) does to the ability scores. */
export interface RaceBonusSpec {
  /** Increases the data gives: race and subrace added up. */
  fixed: Record<Ability, number>;
  /** "Two other abilities of your choice, +1" (Half-Elf): `count` different abilities of +`amount`, not those in `except`. */
  pick: { count: number; amount: number; except: readonly Ability[] } | null;
  /** Nothing says what the race or the subrace gives (neither the SRD nor the user's own option): the increases are typed. */
  free: 'race' | 'subrace' | null;
}

const NONE: RaceBonusSpec = { fixed: Object.fromEntries(ABILITIES.map((a) => [a, 0])) as Record<Ability, number>, pick: null, free: null };

export function raceBonusSpec({ edition, choices: { species }, lookup }: StepContext): RaceBonusSpec {
  if (edition !== '2014' || species === null) return NONE;
  const race = findSpecies(lookup.catalog, species.ref);
  const option = findSpeciesOption(lookup.catalog, species.optionRef)?.option ?? null;
  /** Those entered on an option of the user; null when it has none. */
  const entered = (ref: string | null): ScoreBonuses | null => {
    const bonuses = findCustom(lookup, ref)?.abilityBonuses ?? {};
    return Object.keys(bonuses).length > 0 ? bonuses : null;
  };
  const own = [entered(species.ref), entered(species.optionRef)];
  const free = race === null && !own[0] ? 'race' : species.optionRef !== null && option === null && !own[1] ? 'subrace' : null;
  const sources = [race?.abilityBonuses, option?.abilityBonuses].flatMap((b) => b ?? []);
  const fixed = { ...NONE.fixed };
  for (const given of [...sources.map((s) => s.fixed), ...own.flatMap((b) => b ?? [])]) for (const [ability, n] of Object.entries(given)) fixed[ability as Ability] += n;
  // The SRD has one such choice (Half-Elf), checked by a test: the first one is the one.
  const choice = sources.flatMap((b) => b.choices)[0];
  return { fixed, pick: !free && choice ? { count: choice.count, amount: choice.amount, except: choice.except } : null, free };
}

/** The abilities picked or typed, as they should be: what the rules allow, in the order of the abilities. */
export function validRaceBonus(spec: RaceBonusSpec, stored: Readonly<Partial<Record<Ability, number>>>): Partial<Record<Ability, number>> {
  const entries = ABILITIES.flatMap((a) => {
    const n = stored[a];
    if (n === undefined) return [];
    if (spec.free) return Number.isInteger(n) && n >= 1 && n <= MAX_FREE_BONUS ? [[a, n] as const] : [];
    if (spec.pick) return n === spec.pick.amount && !spec.pick.except.includes(a) ? [[a, n] as const] : [];
    return [];
  });
  return Object.fromEntries(spec.pick ? entries.slice(0, spec.pick.count) : entries);
}

/** What the race adds to each ability: the fixed increases and what was picked or typed. */
export function raceBonuses(ctx: StepContext): Record<Ability, number> {
  const { fixed } = raceBonusSpec(ctx);
  const chosen = ctx.choices.raceBonus;
  return Object.fromEntries(ABILITIES.map((a) => [a, fixed[a] + (chosen[a] ?? 0)])) as Record<Ability, number>;
}
