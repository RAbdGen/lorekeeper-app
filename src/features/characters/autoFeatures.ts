import { loadSrdClass, type ClassFeature, type ListedOption, type SrdClass } from '../../data/classes';
import { loadSrd51Class } from '../../data/classes51';
import type { LocalizedText } from '../../data/origins';
import type { Character, CharacterFeature } from '../../db/characters';
import type { CustomFeature } from '../../db/customOrigins';
import { featureKey } from '../../db/featureKeys';
import type { Locale } from '../../db/spells';
import { sortByLabel } from '../../i18n/sortByLabel';
import { isCustomClassId, isSrdClassId, type ClassId, type SrdClassId } from '../../rules/classes';
import type { ResourceId } from '../../rules/classResources';
import { getCustomClasses } from '../../rules/customClasses';
import type { FeatureBonus } from '../../rules/featureBonus';
import { featureLimit } from '../../rules/featureLimits';
import type { RulesEdition } from '../../rules/spellcasting';
import { findCustom, findSpecies, findSpeciesOption, findSubclass, localized, type OriginLookup } from '../origins/catalog';
import { resolveSpecies, resolveSubclass } from '../origins/resolve';
import { normalizeText } from '../spells/normalize';

/** A feature the rules or the user's own options give at the level of the character. Worked out, never stored. */
export interface AutoFeature {
  /** See `featureKeys.ts`. */
  key: string;
  name: string;
  /** Null for a trait without a level. */
  level: number | null;
  text: string;
  /** Text typed by the user: no tables. */
  custom: boolean;
  /** Its uses, and the points that a feature of the user's own options costs. */
  /** What a feature of the user's own options adds to the attacks, `gained` levels after the one that gives it. */
  bonus?: { value: FeatureBonus; gained: number };
  limits?: Pick<CustomFeature, 'maxUses' | 'recovery'> & { oneOnShortRest?: boolean; cost?: { resource: ResourceId; amount: number } };
}

export interface AutoFeatureGroup {
  key: string;
  /** Class, subclass or species, in the current language. */
  title: string;
  features: AutoFeature[];
}

const classData = (edition: RulesEdition, id: SrdClassId): Pick<SrdClass, 'name' | 'features' | 'optionLists'> =>
  edition === '2024' ? loadSrdClass(id) : loadSrd51Class(id);

/** 2014 race traits already on the sheet as numbers, or that every race has. */
const SHEET_TRAITS = new Set(['ability-score-increase', 'age', 'alignment', 'size', 'speed', 'languages']);

/**
 * The 2014 features that only say "choose a subclass". Not the Divine Domain nor the Sacred Oath: they also hold rules
 * (domain spells, Channel Divinity) that no other feature repeats.
 */
const SUBCLASS_ENTRIES_2014 = new Set([
  'primal-path',
  'bard-college',
  'druid-circle',
  'martial-archetype',
  'monastic-tradition',
  'ranger-archetype',
  'roguish-archetype',
  'sorcerous-origin',
  'otherworldly-patron',
  'arcane-tradition',
]);

/** The class says "you gain a subclass": the subclass itself is shown instead. */
const isSubclassEntry = (feature: ClassFeature) => feature.id.endsWith('-subclass') || SUBCLASS_ENTRIES_2014.has(feature.id);

/** The text of a feature, then its options, each with its name at the start of the paragraph as the SRD does. */
function featureText(feature: ClassFeature, locale: Locale): string {
  const options = (feature.options?.list ?? []).map((o) => `${localized(o.name, locale)}. ${localized(o.text, locale)}`);
  return [localized(feature.text, locale), ...options].join('\n');
}

type Sheet = Pick<Character, 'edition' | 'level' | 'abilities' | 'classes' | 'species' | 'speciesRef' | 'speciesOptionRef'> & {
  features: readonly { name: string }[];
};

/**
 * The features of each class up to its level, of its subclass and of the species, by where they come from. A
 * feature that the sheet already holds under the same name (typed, imported or chosen in guided creation) is
 * left out: the user's own text wins. An option without data (outside the SRD) gives nothing.
 */
export function autoFeatures(character: Sheet, lookup: OriginLookup, locale: Locale): AutoFeatureGroup[] {
  const own = new Set(character.features.map((f) => normalizeText(f.name)));
  const isOwn = (name: LocalizedText) => [name.fr, name.en].some((n) => n.trim() !== '' && own.has(normalizeText(n)));
  const make = (owner: string, f: { id: string; name: LocalizedText }, level: number | null, text: string, own?: AutoFeature['limits']): AutoFeature[] => {
    if (isOwn(f.name)) return [];
    const key = featureKey(owner, f.id);
    const limits = own ?? featureLimit(character, key);
    return [{ key, name: localized(f.name, locale), level, text, custom: own !== undefined, ...(limits && { limits }) }];
  };
  /** The cost of a feature, `own` being the resource of its class, when that class still has one. */
  const costOf = ({ cost }: CustomFeature, classId: ClassId | null) => {
    if (cost?.resource !== 'own') return cost && { resource: cost.resource, amount: cost.amount };
    return classId && isCustomClassId(classId) && getCustomClasses().get(classId)?.resource ? { resource: classId, amount: cost.amount } : undefined;
  };
  const userFeatures = (owner: string, features: readonly CustomFeature[], level: number, classId: ClassId | null): AutoFeature[] =>
    features.filter((f) => f.level <= level).flatMap((f) =>
      make(owner, f, f.level, localized(f.description, locale), { maxUses: f.maxUses, recovery: f.recovery, cost: costOf(f, classId) }).map((made) =>
        f.bonus ? { ...made, bonus: { value: f.bonus, gained: level - f.level } } : made,
      ),
    );
  const customFeatures = (ref: string | null, level: number, classId: ClassId | null = null): AutoFeature[] =>
    userFeatures(ref!, findCustom(lookup, ref)?.features ?? [], level, classId);

  const groups: AutoFeatureGroup[] = [];
  const add = (key: string, title: string, features: AutoFeature[]) => {
    if (features.length > 0) groups.push({ key, title, features });
  };

  for (const row of character.classes) {
    const { classId } = row;
    const owner = `class:${classId}`;
    if (isSrdClassId(classId)) {
      const data = classData(character.edition, classId);
      add(
        owner,
        localized(data.name, locale),
        data.features
          .filter((f) => f.levels[0] <= row.level && !isSubclassEntry(f))
          .flatMap((f) => make(owner, f, f.levels[0], featureText(f, locale))),
      );
    } else {
      // The same in both editions.
      const mine = getCustomClasses().get(classId);
      if (mine) add(owner, localized(mine.name, locale), userFeatures(owner, mine.features, row.level, classId));
    }
    const ref = row.subclassRef;
    const subclass = findSubclass(lookup.catalog, ref);
    const label = resolveSubclass(lookup, row, locale).label;
    add(`${owner}/subclass`, label, [
      ...(subclass?.classId === row.classId ? subclass.features : [])
        .filter((f) => f.level <= row.level)
        .flatMap((f) => make(ref!, f, f.level, localized(f.text, locale))),
      ...customFeatures(ref, row.level, classId),
    ]);
  }

  const species = findSpecies(lookup.catalog, character.speciesRef);
  const option = findSpeciesOption(lookup.catalog, character.speciesOptionRef)?.option;
  add('species', resolveSpecies(lookup, character, locale).label, [
    ...(species?.traits ?? [])
      .filter((trait) => !SHEET_TRAITS.has(trait.id))
      .flatMap((trait) => make(character.speciesRef!, trait, null, localized(trait.text, locale))),
    ...customFeatures(character.speciesRef, character.level),
    ...(option?.text ? make(character.speciesOptionRef!, { id: 'option', name: option.name }, null, localized(option.text, locale)) : []),
    ...(option?.traits ?? [])
      .filter((trait) => !SHEET_TRAITS.has(trait.id))
      .flatMap((trait) => make(character.speciesOptionRef!, trait, null, localized(trait.text, locale))),
    ...customFeatures(character.speciesOptionRef, character.level),
  ]);
  return groups;
}

/**
 * The features with a number of uses, to count on the play screen. A note of the sheet without uses does not hide the
 * one of the rules.
 */
export function limitedFeatures(character: Omit<Sheet, 'features'> & { features: readonly CharacterFeature[] }, lookup: OriginLookup, locale: Locale): AutoFeature[] {
  const counted = { ...character, features: character.features.filter((f) => f.maxUses !== null) };
  return autoFeatures(counted, lookup, locale).flatMap((g) => g.features.filter((f) => f.limits?.maxUses));
}

/** A way to spend points of a class resource: a feature of the rules, or one typed on the sheet with a cost. */
export interface ResourcePower {
  key: string;
  resource: ResourceId;
  name: string;
  /** Null: the level of the spell it is added to (Twinned Spell, 2014). */
  cost: number | null;
  text: string;
  custom: boolean;
  /** Added to a spell as it is cast; `combines`: on top of another option. */
  metamagic?: { combines: boolean };
}

interface PowerSpec {
  /** Key of the feature it comes from. */
  feature: string;
  /** Its option, when the feature has several. */
  option?: string;
  /** The start of its paragraph, when the text of the feature holds several powers (2014). */
  paragraph?: LocalizedText;
  cost: number;
}

interface ResourceSpec {
  classId: SrdClassId;
  resource: ResourceId;
  powers: Record<RulesEdition, readonly PowerSpec[]>;
}

/** What Focus Points (SRD 5.2.1) and Ki Points (SRD 5.1) pay for. The texts and the levels come from the features themselves. */
const FOCUS_POWERS: ResourceSpec['powers'] = {
  2024: [
    { feature: 'class:monk#monks-focus', option: 'flurry-of-blows', cost: 1 },
    { feature: 'class:monk#monks-focus', option: 'patient-defense', cost: 1 },
    { feature: 'class:monk#monks-focus', option: 'step-of-the-wind', cost: 1 },
    { feature: 'class:monk#deflect-attacks', cost: 1 },
    { feature: 'class:monk#stunning-strike', cost: 1 },
    { feature: 'class:monk#disciplined-survivor', cost: 1 },
    { feature: 'srd:2024:warrior-of-the-open-hand#quivering-palm', cost: 4 },
    { feature: 'class:monk#superior-defense', cost: 3 },
  ],
  2014: [
    { feature: 'class:monk#ki', paragraph: { en: 'Flurry of Blows', fr: 'Déluge de coups' }, cost: 1 },
    { feature: 'class:monk#ki', paragraph: { en: 'Patient Defense', fr: 'Défense patiente' }, cost: 1 },
    { feature: 'class:monk#ki', paragraph: { en: 'Step of the Wind', fr: 'Porté par le vent' }, cost: 1 },
    { feature: 'class:monk#deflect-missiles', cost: 1 },
    { feature: 'class:monk#stunning-strike', cost: 1 },
    { feature: 'class:monk#diamond-soul', cost: 1 },
    { feature: 'srd:2014:way-of-the-open-hand#quivering-palm', cost: 3 },
    { feature: 'class:monk#empty-body', cost: 4 },
  ],
};

/** The effects of Channel Divinity, those of the SRD subclasses included. */
const CLERIC_CHANNEL: ResourceSpec['powers'] = {
  2024: [
    { feature: 'class:cleric#channel-divinity', option: 'divine-spark', cost: 1 },
    { feature: 'class:cleric#channel-divinity', option: 'turn-undead', cost: 1 },
    { feature: 'srd:2024:life-domain#preserve-life', cost: 1 },
  ],
  2014: [
    { feature: 'class:cleric#channel-divinity', paragraph: { en: 'Turn Undead', fr: 'Renvoi des morts-vivants' }, cost: 1 },
    { feature: 'srd:2014:life-domain#channel-divinity-preserve-life', cost: 1 },
  ],
};
const PALADIN_CHANNEL: ResourceSpec['powers'] = {
  2024: [
    { feature: 'class:paladin#channel-divinity', option: 'divine-sense', cost: 1 },
    { feature: 'srd:2024:oath-of-devotion#sacred-weapon', cost: 1 },
    { feature: 'class:paladin#abjure-foes', cost: 1 },
  ],
  2014: [
    { feature: 'srd:2014:oath-of-devotion#channel-divinity', paragraph: { en: 'Sacred Weapon', fr: 'Arme sacrée' }, cost: 1 },
    { feature: 'srd:2014:oath-of-devotion#channel-divinity', paragraph: { en: 'Turn the Unholy', fr: 'Renvoi des impies' }, cost: 1 },
  ],
};

const RESOURCE_POWERS: readonly ResourceSpec[] = [
  { classId: 'monk', resource: 'focus_points', powers: FOCUS_POWERS },
  { classId: 'cleric', resource: 'channel_divinity', powers: CLERIC_CHANNEL },
  { classId: 'paladin', resource: 'paladin_channel_divinity', powers: PALADIN_CHANNEL },
];

/** "Channel Divinity: Turn Undead" (SRD 5.1), already under the name of the resource. */
const withoutChannel = (text: string) => text.replace(/^(Conduit divin : |Channel Divinity: )/, '');

const ownPower = (f: CharacterFeature): ResourcePower | null =>
  f.cost && { key: `own:${f.id}`, resource: f.cost.resource, name: f.name, cost: f.cost.amount, text: f.description, custom: true };

type PowerSheet = Omit<Sheet, 'features'> & Pick<Character, 'features' | 'metamagic'>;

/**
 * The powers of the character: those of the Monk, the Cleric and the Paladin it has at its level, the features of the user's own options with a
 * cost, its Metamagic options, then its own features with a cost.
 */
export function resourcePowers(
  character: PowerSheet,
  lookup: OriginLookup,
  locale: Locale,
): ResourcePower[] {
  const { edition } = character;
  const specs = RESOURCE_POWERS.flatMap(({ classId, resource, powers }) => {
    const row = character.classes.find((c) => c.classId === classId);
    return row ? [{ resource, level: row.level, cls: classData(edition, classId), list: powers[edition] }] : [];
  });
  // Without the own features: a power keeps its cost even when the sheet has a note of the same name.
  const known = new Map(
    specs.length > 0 ? autoFeatures({ ...character, features: [] }, lookup, locale).flatMap((g) => g.features.map((f) => [f.key, f] as const)) : [],
  );
  const powers = specs.flatMap(({ resource, level, cls, list }) =>
    list.flatMap<ResourcePower>(({ feature: key, option: optionId, paragraph, cost }) => {
      const feature = known.get(key);
      if (!feature) return [];
      const base = { resource, cost, custom: false };
      if (paragraph) {
        // Its paragraph, and those that follow up to the next power of the same feature.
        const startOf = (name: LocalizedText) => `${localized(name, locale)}. `;
        const others = list.flatMap((p) => (p.feature === key && p.paragraph && p.paragraph !== paragraph ? [startOf(p.paragraph)] : []));
        const lines = feature.text.split('\n').map(withoutChannel);
        const from = lines.findIndex((line) => line.startsWith(startOf(paragraph)));
        if (from < 0) return [];
        const next = lines.findIndex((line, i) => i > from && others.some((start) => line.startsWith(start)));
        const text = lines.slice(from, next < 0 ? undefined : next).join('\n').slice(startOf(paragraph).length);
        return [{ ...base, key: `${key}/${paragraph.en}`, name: localized(paragraph, locale), text }];
      }
      if (!optionId) return [{ ...base, key, name: withoutChannel(feature.name), text: feature.text }];
      // A later feature may improve the same option (Heightened Focus).
      const versions = cls.features.filter((f) => f.levels[0] <= level).flatMap((f) => f.options?.list.filter((o) => o.id === optionId) ?? []);
      if (versions.length === 0) return [];
      return [{ ...base, key: `${key}/${optionId}`, name: localized(versions[0].name, locale), text: versions.map((v) => localized(v.text, locale)).join('\n') }];
    }),
  );
  // A feature typed on the sheet with a cost replaces the one of the same name; a plain note does not.
  const paid = autoFeatures({ ...character, features: character.features.filter((f) => f.cost) }, lookup, locale);
  for (const { key, name, text, limits } of paid.flatMap((g) => g.features)) {
    if (limits?.cost) powers.push({ key, name, text, resource: limits.cost.resource, cost: limits.cost.amount, custom: true });
  }
  const own = character.features.flatMap((f) => ownPower(f) ?? []);
  const metamagic = metamagicOf(character, locale);
  if (!metamagic) return [...powers, ...own];
  return [...powers, ...own.filter((p) => p.resource !== 'sorcery_points'), ...metamagic.known];
}

/** SRD 5.2.1 and 5.1, Sorcerer, "Metamagic": options known from each level on, the highest first. */
const METAMAGIC_KNOWN: Record<RulesEdition, readonly [level: number, count: number][]> = {
  2024: [[17, 6], [10, 4], [2, 2]],
  2014: [[17, 4], [10, 3], [3, 2]],
};
/** Both editions: usable "even if you have already used a different Metamagic option". */
const COMBINING_METAMAGIC = new Set(['empowered-spell', 'seeking-spell']);

export interface MetamagicChoices {
  /** Every option of the edition. */
  options: { id: string; power: ResourcePower }[];
  /** How many options the level gives. */
  allowed: number;
}

export interface Metamagic {
  /** The options the character knows, then its own features that cost Sorcery Points. */
  known: ResourcePower[];
  /** How many options its level gives. */
  allowed: number;
  /** Options on one spell, those that combine left out. */
  perSpell: number;
}

const metamagicList = (edition: RulesEdition): ListedOption[] =>
  classData(edition, 'sorcerer').optionLists.find((l) => l.id === 'metamagic-options')!.options;

/** What a Sorcerer of this level chooses among, null before it has Metamagic. */
export function metamagicChoices(edition: RulesEdition, level: number, locale: Locale): MetamagicChoices | null {
  const allowed = METAMAGIC_KNOWN[edition].find(([from]) => level >= from)?.[1];
  if (allowed === undefined) return null;
  const options = sortByLabel(metamagicList(edition), (o) => localized(o.name, locale), locale).map((o) => ({
    id: o.id,
    power: {
      key: `metamagic/${o.id}`,
      resource: 'sorcery_points' as const,
      name: localized(o.name, locale),
      cost: o.cost,
      text: localized(o.text, locale),
      custom: false,
      metamagic: { combines: COMBINING_METAMAGIC.has(o.id) },
    },
  }));
  return { options, allowed };
}

/** The Metamagic of a Sorcerer that has the feature, null for anyone else. */
export function metamagicOf(character: PowerSheet, locale: Locale): Metamagic | null {
  const { edition } = character;
  const level = character.classes.find((c) => c.classId === 'sorcerer')?.level ?? 0;
  const choices = metamagicChoices(edition, level, locale);
  if (!choices) return null;
  const { options, allowed } = choices;
  const named = (name: string) => metamagicList(edition).find((o) => [o.name.fr, o.name.en].some((n) => normalizeText(n) === normalizeText(name)))?.id;
  const own = character.features.filter((f) => f.cost?.resource === 'sorcery_points');
  const typed = new Set(own.map((f) => named(f.name)));
  return {
    known: [
      // An option also typed on the sheet is there once, with the user's own text.
      ...options.filter((o) => character.metamagic.includes(o.id) && !typed.has(o.id)).map((o) => o.power),
      ...own.map((f) => ({ ...ownPower(f)!, metamagic: { combines: COMBINING_METAMAGIC.has(named(f.name) ?? '') } })),
    ],
    allowed,
    // SRD 5.2.1, "Sorcery Incarnate" (level 7): two while Innate Sorcery is active.
    perSpell: edition === '2024' && level >= 7 ? 2 : 1,
  };
}

/** Points an option costs on a spell cast at `spellLevel` (0 for a cantrip, which costs as level 1). */
export const metamagicCost = (power: ResourcePower, spellLevel: number): number => power.cost ?? Math.max(1, spellLevel);
