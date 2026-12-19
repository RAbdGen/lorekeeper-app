/** Hit Points at the table: damage, healing, temporary Hit Points and death saving throws (same rules in SRD 5.1 and 5.2.1). */
export interface Vitals {
  hpMax: number;
  hpCurrent: number;
  hpTemp: number;
  deathSuccesses: number;
  deathFailures: number;
}

export type VitalStatus = 'up' | 'dying' | 'stable' | 'dead';

export const DEATH_SAVE_OUTCOMES = ['success', 'failure', 'natural20', 'natural1'] as const;
export type DeathSaveOutcome = (typeof DEATH_SAVE_OUTCOMES)[number];

export function vitalStatus(v: Vitals): VitalStatus {
  if (v.hpCurrent > 0) return 'up';
  if (v.deathFailures >= 3) return 'dead';
  return v.deathSuccesses >= 3 ? 'stable' : 'dying';
}

const whole = (amount: number) => Math.max(0, Math.trunc(amount));

/** A stable creature starts again from zero when it is hurt. */
function addFailures(v: Vitals, count: number): Vitals {
  const stable = vitalStatus(v) === 'stable';
  return {
    ...v,
    deathSuccesses: stable ? 0 : v.deathSuccesses,
    deathFailures: Math.min(3, (stable ? 0 : v.deathFailures) + count),
  };
}

/**
 * Temporary Hit Points go first. What is left over at 0 Hit Points kills outright when it reaches the Hit Point
 * maximum; damage taken while at 0 is a failed death save, two on a critical hit.
 */
export function applyDamage(v: Vitals, amount: number, critical = false): Vitals {
  const absorbed = Math.min(v.hpTemp, whole(amount));
  const through = whole(amount) - absorbed;
  const next = { ...v, hpTemp: v.hpTemp - absorbed };
  if (through === 0 || vitalStatus(v) === 'dead') return next;
  const overflow = through - v.hpCurrent;
  const outright = v.hpMax > 0 && overflow >= v.hpMax;
  if (v.hpCurrent === 0) return outright ? { ...next, deathFailures: 3 } : addFailures(next, critical ? 2 : 1);
  return {
    ...next,
    hpCurrent: Math.max(0, v.hpCurrent - through),
    deathSuccesses: 0,
    deathFailures: outright ? 3 : 0,
  };
}

/** Also brings a dead character back (Revivify…): the table decides, the app follows. */
export function applyHealing(v: Vitals, amount: number): Vitals {
  if (whole(amount) === 0) return v;
  // A current value typed above the maximum is never lowered by healing.
  const hpCurrent = Math.max(v.hpCurrent, Math.min(v.hpMax, v.hpCurrent + whole(amount)));
  return hpCurrent > 0 ? { ...v, hpCurrent, deathSuccesses: 0, deathFailures: 0 } : v;
}

/** Temporary Hit Points do not add up: the higher amount stays. */
export function gainTempHp(v: Vitals, amount: number): Vitals {
  return { ...v, hpTemp: Math.max(v.hpTemp, whole(amount)) };
}

export function applyDeathSave(v: Vitals, outcome: DeathSaveOutcome): Vitals {
  if (vitalStatus(v) !== 'dying') return v;
  if (outcome === 'natural20') return applyHealing(v, 1);
  if (outcome === 'success') return { ...v, deathSuccesses: v.deathSuccesses + 1 };
  return addFailures(v, outcome === 'natural1' ? 2 : 1);
}
