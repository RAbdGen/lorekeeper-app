import { loadSrdClass } from '../data/classes';
import { abilityModifier, type Ability, type AbilityScores } from './abilities';
import type { SrdClassId } from './classes';
import { proficiencyBonus } from './proficiency';
import type { RulesEdition } from './spellcasting';

/** How many times a feature of the SRD can be used, and the rest that gives its uses back. */
export interface FeatureLimit {
  maxUses: number;
  recovery: 'short_rest' | 'long_rest';
  /** A Short Rest gives back one use, a Long Rest all of them (Second Wind, 2024). */
  oneOnShortRest?: boolean;
}

interface Context {
  /** Level in the class for a class or a subclass, of the character for a species. */
  level: number;
  characterLevel: number;
  abilities: AbilityScores;
}

type Spec = (ctx: Context) => FeatureLimit;

const long = (uses: (ctx: Context) => number): Spec => (ctx) => ({ maxUses: uses(ctx), recovery: 'long_rest' });
const short = (uses: (ctx: Context) => number): Spec => (ctx) => ({ maxUses: uses(ctx), recovery: 'short_rest' });
const once = () => 1;
/** "A number of times equal to your … modifier (minimum of once)". */
const modifier = (ability: Ability) => ({ abilities }: Context) => Math.max(1, abilityModifier(abilities[ability]));
const proficiency = ({ characterLevel }: Context) => proficiencyBonus(characterLevel);
/** One more at each of these levels. */
const from = (...levels: number[]) => ({ level }: Context) => levels.filter((l) => level >= l).length;
const column = (classId: SrdClassId, id: string) => ({ level }: Context) => Number(loadSrdClass(classId).levels[level - 1]?.values[id] ?? 0);

const BOTH: Record<string, Spec> = {
  // SRD 5.1 and 5.2.1: on a Short Rest as well from level 5 (Font of Inspiration).
  'class:bard#bardic-inspiration': (ctx) => ({ maxUses: modifier('charisma')(ctx), recovery: ctx.level >= 5 ? 'short_rest' : 'long_rest' }),
  'class:cleric#divine-intervention': long(once),
  'class:fighter#action-surge': short(from(1, 17)),
  'class:fighter#indomitable': long(from(9, 13, 17)),
  'class:rogue#stroke-of-luck': short(once),
  // One casting of each arcanum.
  'class:warlock#mystic-arcanum': long(from(11, 13, 15, 17)),
  // Two spells, once each.
  'class:wizard#signature-spells': short(() => 2),
};

/**
 * The features of the SRD with a number of uses, by feature key (`db/featureKeys.ts`). What `classResources.ts` already
 * counts (Rage, Ki, Channel Divinity…) is not here. Each line is the sentence of the feature about rests.
 */
const LIMITS: Record<RulesEdition, Record<string, Spec>> = {
  2024: {
    ...BOTH,
    'class:barbarian#persistent-rage': long(once),
    'class:druid#wild-resurgence': long(once),
    'class:druid#archdruid': long(once),
    'class:fighter#second-wind': (ctx) => ({ maxUses: column('fighter', 'second-wind')(ctx), recovery: 'long_rest', oneOnShortRest: true }),
    'class:monk#uncanny-metabolism': long(once),
    'class:paladin#paladins-smite': long(once),
    'class:paladin#faithful-steed': long(once),
    'class:ranger#favored-enemy': long(column('ranger', 'favored-enemy')),
    'class:ranger#tireless': long(modifier('wisdom')),
    'class:ranger#natures-veil': long(modifier('wisdom')),
    'class:sorcerer#innate-sorcery': long(() => 2),
    'class:sorcerer#sorcerous-restoration': long(once),
    'class:warlock#magical-cunning': long(once),
    'class:warlock#contact-patron': long(once),
    'srd:2024:path-of-the-berserker#intimidating-presence': long(once),
    'srd:2024:warrior-of-the-open-hand#wholeness-of-body': long(modifier('wisdom')),
    'srd:2024:oath-of-devotion#holy-nimbus': long(once),
    'srd:2024:draconic-sorcery#dragon-wings': long(once),
    'srd:2024:draconic-sorcery#dragon-companion': long(once),
    'srd:2024:fiend-patron#dark-ones-own-luck': long(modifier('charisma')),
    'srd:2024:fiend-patron#hurl-through-hell': long(once),
    'srd:2024:dragonborn#breath-weapon': long(proficiency),
    'srd:2024:dragonborn#draconic-flight': long(from(5)),
    'srd:2024:dwarf#stonecunning': long(proficiency),
    // The spells of the lineage gained at levels 3 and 5, once each.
    'srd:2024:elf#elven-lineage': long(from(3, 5)),
    'srd:2024:gnome/forest-gnome#option': long(proficiency),
    'srd:2024:goliath#giant-ancestry': long(proficiency),
    'srd:2024:goliath#large-form': long(from(5)),
    'srd:2024:orc#adrenaline-rush': short(proficiency),
    'srd:2024:orc#relentless-endurance': long(once),
    'srd:2024:tiefling#fiendish-legacy': long(from(3, 5)),
  },
  2014: {
    ...BOTH,
    'class:fighter#second-wind': short(once),
    'class:paladin#divine-sense': long(({ abilities }) => Math.max(0, 1 + abilityModifier(abilities.charisma))),
    'class:paladin#cleansing-touch': long(modifier('charisma')),
    'class:warlock#eldritch-master': long(once),
    'srd:2014:way-of-the-open-hand#wholeness-of-body': long(once),
    'srd:2014:oath-of-devotion#holy-nimbus': long(once),
    'srd:2014:the-fiend#dark-ones-own-luck': short(once),
    'srd:2014:the-fiend#hurl-through-hell': long(once),
    'srd:2014:dragonborn#breath-weapon': short(once),
    'srd:2014:half-orc#relentless-endurance': long(once),
    'srd:2014:tiefling#infernal-legacy': long(from(3, 5)),
  },
};

export const limitedFeatureKeys = (edition: RulesEdition): string[] => Object.keys(LIMITS[edition]);

interface LimitedCharacter {
  edition: RulesEdition;
  level: number;
  abilities: AbilityScores;
  classes: readonly { classId: string; level: number; subclassRef?: string | null }[];
  speciesRef: string | null;
  speciesOptionRef: string | null;
}

/** The limit of a feature of the SRD for a character, null when it has none, no use yet at its level, or not the feature. */
export function featureLimit(character: LimitedCharacter, key: string): FeatureLimit | null {
  const spec = LIMITS[character.edition][key];
  if (!spec) return null;
  const owner = key.split('#')[0];
  const row = character.classes.find((c) => owner === `class:${c.classId}` || owner === c.subclassRef);
  if (!row && owner !== character.speciesRef && owner !== character.speciesOptionRef) return null;
  // At least level 1: a sheet without a class still has a species.
  const characterLevel = Math.max(1, character.level);
  const limit = spec({ level: row?.level ?? characterLevel, characterLevel, abilities: character.abilities });
  return limit.maxUses > 0 ? limit : null;
}
