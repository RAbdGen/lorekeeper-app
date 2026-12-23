import { isSrdClassId, type ClassId, type SrdClassId } from './classes';
import { getCustomClasses } from './customClasses';
import type { ClassLevel } from './spellcasting';

export const HIT_DICE = [6, 8, 10, 12] as const;
export type HitDie = (typeof HIT_DICE)[number];

/**
 * Hit Point Die per class: "Hit Point Die: D… per … level" line of each class
 * table, SRD 5.2.1 (Barbarian d12; Fighter, Paladin, Ranger d10; Bard,
 * Cleric, Druid, Monk, Rogue, Warlock d8; Sorcerer, Wizard d6). Same dice in
 * the 2014 rules.
 */
export const CLASS_HIT_DIE: Record<SrdClassId, HitDie> = {
  barbarian: 12,
  bard: 8,
  cleric: 8,
  druid: 8,
  fighter: 10,
  monk: 8,
  paladin: 10,
  ranger: 10,
  rogue: 8,
  sorcerer: 6,
  warlock: 8,
  wizard: 6,
};

/** d8 for one of the user's own classes that no longer exists. */
export function hitDie(classId: ClassId): HitDie {
  return isSrdClassId(classId) ? CLASS_HIT_DIE[classId] : (getCustomClasses().get(classId)?.hitDie ?? 8);
}

export interface HitDicePool {
  die: HitDie;
  /** One die per class level. */
  total: number;
  used: number;
  available: number;
}

/**
 * Hit Point Dice grouped by die size, largest first (a Fighter 3 / Wizard 2
 * has 3d10 and 2d6). Each class level gives one die (SRD 5.2.1, "Gaining a
 * Level"); several classes with the same die share a pool.
 */
export function hitDicePools(classes: readonly (ClassLevel & { hitDiceUsed?: number })[]): HitDicePool[] {
  const byDie = new Map<HitDie, { total: number; used: number }>();
  for (const c of classes) {
    const die = hitDie(c.classId);
    const pool = byDie.get(die) ?? { total: 0, used: 0 };
    pool.total += c.level;
    pool.used += Math.min(c.hitDiceUsed ?? 0, c.level);
    byDie.set(die, pool);
  }
  return [...byDie.entries()]
    .sort(([a], [b]) => b - a)
    .map(([die, { total, used }]) => ({ die, total, used, available: total - used }));
}

/**
 * Hit Point maximum with the fixed values, SRD 5.2.1 "Character Creation"
 * (PDF p. 23): at level 1 the starting class gives its die maximum + CON
 * modifier ("Hit Points at Level 1 by Class"); each further level gives
 * die / 2 + 1 + CON modifier, minimum 1 ("Fixed Hit Points by Class"). A
 * multiclass level never uses the level 1 value (SRD 5.2.1, "Multiclassing",
 * "Hit Points and Hit Point Dice").
 *
 * The first class of the list is the starting class. Players who roll keep
 * their own maximum: this is a suggestion, and the stored maximum wins.
 */
export function fixedHitPointMax(classes: readonly ClassLevel[], conMod: number): number {
  let total = 0;
  classes.forEach((c, index) => {
    const die = hitDie(c.classId);
    for (let level = 1; level <= c.level; level += 1) {
      const gain = index === 0 && level === 1 ? die + conMod : die / 2 + 1 + conMod;
      total += Math.max(1, gain);
    }
  });
  return total;
}
