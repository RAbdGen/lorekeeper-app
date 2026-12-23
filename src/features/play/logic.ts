import type { SpellSlotState } from '../../db/spellSlots';
import type { ResourcePower } from '../characters/autoFeatures';

/** How much blood the edges show: nothing from half of the Hit Points up, everything at 0. */
export function bloodIntensity(hpCurrent: number, hpMax: number): number {
  if (hpMax <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - hpCurrent / (hpMax / 2)));
}

/** A quarter of the Hit Points or less: the blood beats. */
export const isCritical = (hpCurrent: number, hpMax: number): boolean => hpMax > 0 && hpCurrent * 4 <= hpMax;

/** Ticks or unticks an option: past `perSpell`, the oldest one leaves. Those that combine do not count. */
export function toggleMetamagic(chosen: readonly ResourcePower[], power: ResourcePower, perSpell: number): ResourcePower[] {
  if (chosen.includes(power)) return chosen.filter((p) => p !== power);
  if (power.metamagic?.combines) return [...chosen, power];
  const counted = chosen.filter((p) => !p.metamagic?.combines);
  const leaving = counted.slice(0, Math.max(0, counted.length + 1 - perSpell));
  return [...chosen.filter((p) => !leaving.includes(p)), power];
}

export type CastMode =
  | { kind: 'slot' | 'pact'; level: number; available: number; max: number }
  | { kind: 'cantrip' | 'ritual' | 'noSlot' };

/**
 * Ways to cast a spell, the cheapest slot first. "No slot" is always there for a leveled spell: feats, species
 * and magic items cast some without one. Empty slots stay in the list (shown disabled).
 */
export function castModes(spell: { level: number; ritual: boolean }, slots: SpellSlotState): CastMode[] {
  if (spell.level === 0) return [{ kind: 'cantrip' }];
  const modes: Extract<CastMode, { level: number }>[] = slots.slots
    .filter((s) => s.level >= spell.level && s.max > 0)
    .map(({ level, available, max }) => ({ kind: 'slot', level, available, max }));
  const { pact } = slots;
  if (pact && pact.max > 0 && pact.level >= spell.level) {
    modes.push({ kind: 'pact', level: pact.level, available: pact.available, max: pact.max });
  }
  modes.sort((a, b) => a.level - b.level);
  return [...modes, ...(spell.ritual ? [{ kind: 'ritual' } as const] : []), { kind: 'noSlot' }];
}

/** Types one more digit of an amount, three at most, without leading zeros. */
export const typeDigit = (amount: number, digit: number): number => (amount >= 100 ? amount : amount * 10 + digit);

/** The same for XP: six digits. */
export const typeXpDigit = (amount: number, digit: number): number => (amount >= 100_000 ? amount : amount * 10 + digit);

/**
 * Slots chosen for Arcane or Natural Recovery: whether one more of `level` fits in the budget and in the spent slots.
 * `chosen` holds one entry per slot, its level.
 */
export function canRecover(chosen: readonly number[], level: number, spent: number, budget: number): boolean {
  return chosen.reduce((sum, l) => sum + l, 0) + level <= budget && chosen.filter((l) => l === level).length < spent;
}

/** Blood, spell animations and vibrations of the play mode: on unless turned off in the settings. */
export const PLAY_EFFECTS = ['on', 'off'] as const;
export type PlayEffects = (typeof PLAY_EFFECTS)[number];
export const PLAY_EFFECTS_KEY = 'lorekeeper.play.effects';

interface EffectsStorage {
  getItemSync(key: string): string | null;
  setItem(key: string, value: string): Promise<void>;
}

export function readPlayEffects(storage: EffectsStorage): PlayEffects {
  try {
    return storage.getItemSync(PLAY_EFFECTS_KEY) === 'off' ? 'off' : 'on';
  } catch {
    return 'on';
  }
}

/** Best effort: a storage failure only costs the memory of the choice. */
export async function savePlayEffects(storage: EffectsStorage, effects: PlayEffects): Promise<void> {
  try {
    await storage.setItem(PLAY_EFFECTS_KEY, effects);
  } catch {
    // Ignored on purpose.
  }
}
