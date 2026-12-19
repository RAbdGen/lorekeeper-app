import { applyDamage, applyDeathSave, applyHealing, gainTempHp, vitalStatus, type Vitals } from '../vitals';

const v = (over: Partial<Vitals> = {}): Vitals => ({ hpMax: 20, hpCurrent: 20, hpTemp: 0, deathSuccesses: 0, deathFailures: 0, ...over });

describe('damage', () => {
  it('takes temporary Hit Points first', () => {
    expect(applyDamage(v({ hpTemp: 5 }), 3)).toMatchObject({ hpCurrent: 20, hpTemp: 2 });
    expect(applyDamage(v({ hpTemp: 5 }), 8)).toMatchObject({ hpCurrent: 17, hpTemp: 0 });
  });
  it('stops at 0 and starts dying with clean death saves', () => {
    const down = applyDamage(v({ hpCurrent: 4 }), 10);
    expect(down).toMatchObject({ hpCurrent: 0, deathSuccesses: 0, deathFailures: 0 });
    expect(vitalStatus(down)).toBe('dying');
  });
  it('kills outright when the excess reaches the maximum, not one point below', () => {
    expect(vitalStatus(applyDamage(v({ hpCurrent: 4 }), 23))).toBe('dying');
    expect(vitalStatus(applyDamage(v({ hpCurrent: 4 }), 24))).toBe('dead');
    expect(vitalStatus(applyDamage(v({ hpCurrent: 0 }), 20))).toBe('dead');
  });
  it('adds failures at 0, two on a critical hit, none when temporary Hit Points absorb it', () => {
    expect(applyDamage(v({ hpCurrent: 0 }), 5).deathFailures).toBe(1);
    expect(applyDamage(v({ hpCurrent: 0 }), 5, true).deathFailures).toBe(2);
    expect(applyDamage(v({ hpCurrent: 0, hpTemp: 5 }), 5).deathFailures).toBe(0);
  });
  it('makes a stable character roll again', () => {
    const hurt = applyDamage(v({ hpCurrent: 0, deathSuccesses: 3, deathFailures: 2 }), 1);
    expect(hurt).toMatchObject({ deathSuccesses: 0, deathFailures: 1 });
  });
  it('ignores zero and negative amounts', () => {
    expect(applyDamage(v({ hpCurrent: 0 }), 0)).toEqual(v({ hpCurrent: 0 }));
    expect(applyDamage(v(), -5)).toEqual(v());
  });
});

describe('healing', () => {
  it('stops at the maximum and clears death saves', () => {
    expect(applyHealing(v({ hpCurrent: 15 }), 50).hpCurrent).toBe(20);
    expect(applyHealing(v({ hpCurrent: 0, deathFailures: 2 }), 3)).toEqual(v({ hpCurrent: 3 }));
  });
  it('never lowers a current value above the maximum', () => {
    expect(applyHealing(v({ hpCurrent: 25 }), 3).hpCurrent).toBe(25);
  });
  it('keeps the higher temporary Hit Points', () => {
    expect(gainTempHp(v({ hpTemp: 8 }), 5).hpTemp).toBe(8);
    expect(gainTempHp(v({ hpTemp: 5 }), 8).hpTemp).toBe(8);
  });
});

describe('death saves', () => {
  const dying = v({ hpCurrent: 0, deathSuccesses: 2, deathFailures: 1 });
  it('follows the four outcomes', () => {
    expect(vitalStatus(applyDeathSave(dying, 'success'))).toBe('stable');
    expect(applyDeathSave(dying, 'failure').deathFailures).toBe(2);
    expect(vitalStatus(applyDeathSave(dying, 'natural1'))).toBe('dead');
    expect(applyDeathSave(dying, 'natural20')).toEqual(v({ hpCurrent: 1 }));
  });
  it('does nothing when not dying', () => {
    expect(applyDeathSave(v(), 'failure')).toEqual(v());
  });
});
