import { loadSrdEquipment, type Armor } from '../data/equipment';
import type { LocalizedText } from '../data/origins';
import { abilityModifier, type AbilityScores } from './abilities';
import { bestUnarmored, type UnarmoredDefense } from './combat';
import type { ComputedValue } from './skills';
import type { RulesEdition } from './spellcasting';

/** What a character wears, and what an ally or an item gives it. Changed from the sheet and from the play screen. */
export interface Defenses {
  /** An armor of the SRD, by id. */
  armor: string | null;
  shield: boolean;
  /** Spells on it now (`DEFENSE_SPELLS`), whoever cast them. A Long Rest ends them. */
  spells: DefenseSpellId[];
  /** Typed by the user: kept until it is removed. */
  effects: DefenseEffect[];
}

export interface DefenseEffect {
  name: string;
  /** `bonus`: added. `minimum`: the Armor Class cannot be lower. */
  kind: 'bonus' | 'minimum';
  value: number;
  on: boolean;
}

export const DEFENSE_SPELL_IDS = ['mage-armor', 'shield-of-faith', 'barkskin', 'shield', 'haste', 'warding-bond'] as const;
export type DefenseSpellId = (typeof DEFENSE_SPELL_IDS)[number];

const MAGE_ARMOR: UnarmoredDefense = { base: 13, abilities: ['dexterity'] };

/** SRD 5.1 and 5.2.1. Mage Armor is not here as a number: it replaces the base. */
export const DEFENSE_SPELLS: Record<DefenseSpellId, { name: LocalizedText; kind: 'base' | DefenseEffect['kind']; value: Record<RulesEdition, number> }> = {
  'mage-armor': { name: { en: 'Mage Armor', fr: 'Armure du mage' }, kind: 'base', value: { '2014': 13, '2024': 13 } },
  'shield-of-faith': { name: { en: 'Shield of Faith', fr: 'Bouclier de la foi' }, kind: 'bonus', value: { '2014': 2, '2024': 2 } },
  barkskin: { name: { en: 'Barkskin', fr: 'Peau d’écorce' }, kind: 'minimum', value: { '2014': 16, '2024': 17 } },
  shield: { name: { en: 'Shield', fr: 'Bouclier' }, kind: 'bonus', value: { '2014': 5, '2024': 5 } },
  haste: { name: { en: 'Haste', fr: 'Hâte' }, kind: 'bonus', value: { '2014': 2, '2024': 2 } },
  'warding-bond': { name: { en: 'Warding Bond', fr: 'Lien de protection' }, kind: 'bonus', value: { '2014': 1, '2024': 1 } },
};

export const NO_DEFENSES: Defenses = { armor: null, shield: false, spells: [], effects: [] };

export const MAX_EFFECTS = 20;
export const MAX_EFFECT_NAME = 60;
/** A bonus may be a penalty (Slow). */
export const EFFECT_RANGE: Record<DefenseEffect['kind'], readonly [number, number]> = { bonus: [-10, 10], minimum: [1, 30] };

const isEffect = (v: unknown): v is DefenseEffect => {
  if (typeof v !== 'object' || v === null) return false;
  const { name, kind, value, on } = v as DefenseEffect;
  if (kind !== 'bonus' && kind !== 'minimum') return false;
  const [min, max] = EFFECT_RANGE[kind];
  return typeof name === 'string' && name.trim() !== '' && name.length <= MAX_EFFECT_NAME && typeof on === 'boolean' && Number.isInteger(value) && value >= min && value <= max;
};

/** The stored defenses; undefined when the text is not one. `null`: nothing worn. */
export function parseDefenses(json: string | undefined): Defenses | undefined {
  try {
    const v = JSON.parse(json ?? 'null') as Defenses | null;
    if (v === null) return NO_DEFENSES;
    const ok =
      typeof v === 'object' &&
      (v.armor === null || (typeof v.armor === 'string' && /^[a-z-]+$/.test(v.armor))) &&
      typeof v.shield === 'boolean' &&
      Array.isArray(v.spells) &&
      v.spells.every((s) => DEFENSE_SPELL_IDS.includes(s)) &&
      new Set(v.spells).size === v.spells.length &&
      Array.isArray(v.effects) &&
      v.effects.length <= MAX_EFFECTS &&
      v.effects.every(isEffect);
    return ok ? { armor: v.armor, shield: v.shield, spells: v.spells, effects: v.effects.map(({ name, kind, value, on }) => ({ name, kind, value, on })) } : undefined;
  } catch {
    return undefined;
  }
}

/** Suits of armor, without the Shield. */
export const armors = (): Armor[] => loadSrdEquipment().armors.filter((a) => a.category !== 'shield');
export const ARMOR_GROUPS = ['light', 'medium', 'heavy'] as const;
const findArmor = (id: string | null): Armor | null => armors().find((a) => a.id === id) ?? null;
const SHIELD_BONUS = 2;

/** SRD table: the whole Dexterity modifier in Light Armor, 2 at most in Medium, none (not even a penalty) in Heavy. */
export function armorBase({ ac, dexterity, dexterityMax }: Armor, scores: AbilityScores): number {
  const modifier = abilityModifier(scores.dexterity);
  return ac + (dexterity === 'none' ? 0 : dexterity === 'max' ? Math.min(modifier, dexterityMax ?? 0) : modifier);
}

/** One line of what makes the Armor Class. Without a name: to be said by the screen. */
export interface ArmorClassPart {
  kind: 'typed' | 'armor' | 'unarmored' | 'base' | 'heldShield' | 'bonus' | 'minimum';
  name: LocalizedText | null;
  value: number;
}

export interface ArmorClassInput {
  edition: RulesEdition;
  scores: AbilityScores;
  /** The total typed on the sheet or read from an import: what is worn counts in it, not the shield switched on here. */
  override: number | null;
  /** "Unarmored Defense" and the like (`unarmoredDefenses`). */
  unarmored: readonly UnarmoredDefense[];
  defenses: Defenses;
}

export interface ArmorClassResult extends ComputedValue {
  parts: ArmorClassPart[];
  /** An armor is worn, as far as the sheet says: Mage Armor does nothing. */
  armored: boolean;
}

/** The Armor Class and what makes it. */
export function armorClass({ edition, scores, override, unarmored, defenses }: ArmorClassInput): ArmorClassResult {
  const { shield, spells, effects } = defenses;
  const armor = findArmor(defenses.armor);
  const bare = bestUnarmored(scores, unarmored, shield);
  const worn: ArmorClassPart = armor ? { kind: 'armor', name: armor.name, value: armorBase(armor, scores) } : { kind: 'unarmored', name: null, value: bare };
  // A typed total above what the body gives says that something is worn.
  const armored = override === null ? armor !== null : override > bestUnarmored(scores, unarmored, false);
  const mage = bestUnarmored(scores, [MAGE_ARMOR], shield);
  const withBase = (part: ArmorClassPart): ArmorClassPart =>
    spells.includes('mage-armor') && !armored && mage > part.value ? { kind: 'base', name: DEFENSE_SPELLS['mage-armor'].name, value: mage } : part;

  const extras: ArmorClassPart[] = [
    ...(shield ? [{ kind: 'heldShield' as const, name: null, value: SHIELD_BONUS }] : []),
    ...DEFENSE_SPELL_IDS.flatMap((id) => {
      const { name, kind, value } = DEFENSE_SPELLS[id];
      return spells.includes(id) && kind !== 'base' ? [{ kind, name, value: value[edition] }] : [];
    }),
    ...effects.filter((e) => e.on).map(({ name, kind, value }) => ({ kind, name: { en: name, fr: name }, value })),
  ];
  const total = (base: number) => {
    const sum = extras.reduce((n, p) => (p.kind === 'minimum' ? n : n + p.value), base);
    return Math.max(sum, ...extras.flatMap((p) => (p.kind === 'minimum' ? [p.value] : [])));
  };
  const base = withBase(override === null ? worn : { kind: 'typed', name: null, value: override });
  return { value: total(base.value), computed: total(worn.value), overridden: override !== null, parts: [base, ...extras], armored };
}
