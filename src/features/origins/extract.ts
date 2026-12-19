import type {
  AbilityBonuses,
  Background,
  BackgroundTool,
  GrantedSpell,
  OriginEdition,
  SizeCategory,
  Species,
  SpeciesOption,
  Subclass,
  SubclassFeature,
} from '../../data/origins';
import type { Ability } from '../../rules/abilities';
import type { SkillId } from '../../rules/skills';

/**
 * Structured data of an origin, for the character creation assistant to come.
 * Nothing here is applied to a character yet: the pickers only show it.
 */

/** Slug of a granted spell in the spell base: the 2014 SRD spells are stored with the `srd51-` prefix. */
export function grantedSpellSlug(edition: OriginEdition, slug: string): string {
  return edition === '2014' && !slug.startsWith('srd51-') ? `srd51-${slug}` : slug;
}

export interface GrantedSpellRef extends GrantedSpell {
  /** Slug of `/spell/[slug]` for the origin's edition. */
  spellSlug: string;
}

/** Granted spells with their page slug, by unlocking level. */
export function grantedSpells(edition: OriginEdition, spells: readonly GrantedSpell[]): GrantedSpellRef[] {
  return spells.map((s) => ({ ...s, spellSlug: grantedSpellSlug(edition, s.slug) })).sort((a, b) => a.level - b.level);
}

/** Fixed increases add up; choices are listed one after the other. Null when neither has any. */
export function mergeAbilityBonuses(...all: (AbilityBonuses | null | undefined)[]): AbilityBonuses | null {
  const fixed: Partial<Record<Ability, number>> = {};
  const choices: AbilityBonuses['choices'] = [];
  for (const bonuses of all) {
    if (!bonuses) continue;
    for (const [ability, amount] of Object.entries(bonuses.fixed) as [Ability, number][]) {
      fixed[ability] = (fixed[ability] ?? 0) + amount;
    }
    // Copies: the catalog is shared by the whole app.
    choices.push(...bonuses.choices.map((c) => ({ ...c, except: [...c.except] })));
  }
  return Object.keys(fixed).length === 0 && choices.length === 0 ? null : { fixed, choices };
}

export interface SpeciesGrants {
  edition: OriginEdition;
  speciesId: string;
  option: { id: string; kind: SpeciesOption['kind'] } | null;
  sizes: SizeCategory[];
  /** The option's speed when it replaces the species' one. */
  speedFt: number;
  /** 2014: race and subrace increases together; null in 2024 (the background gives them). */
  abilityBonuses: AbilityBonuses | null;
  /** Species and option spells, by unlocking character level. */
  spells: GrantedSpellRef[];
  /** Ids of the traits (species, then option). */
  traitIds: string[];
  /** Draconic ancestry: resistance and breath weapon. */
  damageType: string | null;
}

export function speciesGrants(species: Species, option: SpeciesOption | null = null): SpeciesGrants {
  return {
    edition: species.edition,
    speciesId: species.id,
    option: option ? { id: option.id, kind: option.kind } : null,
    sizes: [...species.sizes],
    speedFt: option?.speedFt ?? species.speedFt,
    abilityBonuses: mergeAbilityBonuses(species.abilityBonuses, option?.abilityBonuses),
    spells: grantedSpells(species.edition, [...species.spells, ...(option?.spells ?? [])]),
    traitIds: [...species.traits.map((t) => t.id), ...(option?.traits.map((t) => t.id) ?? [])],
    damageType: option?.damageType ?? null,
  };
}

/** The granted spells a character of `characterLevel` has unlocked. */
export function spellsUnlockedAt(spells: readonly GrantedSpellRef[], characterLevel: number): GrantedSpellRef[] {
  return spells.filter((s) => s.level <= characterLevel);
}

export interface BackgroundGrants {
  edition: OriginEdition;
  backgroundId: string;
  /** 2024: the three abilities to raise (+2/+1 or +1/+1/+1). Empty in 2014. */
  abilityOptions: Ability[];
  feat: { id: string; variant: 'cleric' | 'druid' | 'wizard' | null } | null;
  skills: SkillId[];
  tools: BackgroundTool[];
  languageChoices: number;
  /** 2024: gold of package A, and gold instead of it (B). */
  goldPackage: number | null;
  goldAlternative: number | null;
}

export function backgroundGrants(background: Background): BackgroundGrants {
  return {
    edition: background.edition,
    backgroundId: background.id,
    abilityOptions: [...background.abilityOptions],
    feat: background.feat ? { ...background.feat } : null,
    skills: [...background.skills],
    tools: background.tools.map((t) => ({ ...t })),
    languageChoices: background.languageChoices,
    goldPackage: background.goldPackage,
    goldAlternative: background.goldAlternative,
  };
}

/** The three 2024 ways to apply a background's increases: +2 / +1 to two of the abilities, or +1 to all three. */
export function backgroundIncreaseOptions(abilities: readonly Ability[]): Partial<Record<Ability, number>>[] {
  if (abilities.length !== 3) return [];
  const options: Partial<Record<Ability, number>>[] = [];
  for (const plusTwo of abilities) {
    for (const plusOne of abilities) {
      if (plusOne !== plusTwo) options.push({ [plusTwo]: 2, [plusOne]: 1 });
    }
  }
  options.push(Object.fromEntries(abilities.map((a) => [a, 1])));
  return options;
}

export interface FeatureLevel {
  level: number;
  features: SubclassFeature[];
}

/** Features grouped by class level, in level order (the SRD order within a level). */
export function subclassFeaturesByLevel(subclass: Subclass): FeatureLevel[] {
  const groups = new Map<number, SubclassFeature[]>();
  for (const feature of subclass.features) {
    const list = groups.get(feature.level) ?? [];
    list.push(feature);
    groups.set(feature.level, list);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([level, features]) => ({ level, features }));
}

/** Features gained at `classLevel` and those still to come. */
export function subclassFeaturesAt(
  subclass: Subclass,
  classLevel: number,
): { gained: SubclassFeature[]; upcoming: SubclassFeature[] } {
  return {
    gained: subclass.features.filter((f) => f.level <= classLevel),
    upcoming: subclass.features.filter((f) => f.level > classLevel),
  };
}
