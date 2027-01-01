import { classResources } from '../classResources';
import type { ClassId } from '../classes';

const of = (edition: '2024' | '2014', classId: ClassId, level: number) => classResources(edition, [{ classId, level }]);
const maxes = (edition: '2024' | '2014', classId: ClassId, levels: number[]) => levels.map((l) => of(edition, classId, l)[0]?.max ?? 0);

describe('classResources', () => {
  it('gives nothing to the other classes, nor at level 1 to the Monk, Sorcerer and Druid', () => {
    for (const edition of ['2024', '2014'] as const) {
      for (const classId of ['bard', 'fighter', 'ranger', 'rogue', 'warlock'] as const) {
        expect(of(edition, classId, 5)).toEqual([]);
      }
      for (const classId of ['monk', 'sorcerer', 'druid'] as const) expect(of(edition, classId, 1)).toEqual([]);
    }
    expect(classResources('2024', [])).toEqual([]);
  });

  it('reads the 2024 maximums of the SRD class tables', () => {
    expect(maxes('2024', 'monk', [2, 3, 10, 20])).toEqual([2, 3, 10, 20]);
    expect(maxes('2024', 'sorcerer', [2, 5, 20])).toEqual([2, 5, 20]);
    expect(maxes('2024', 'barbarian', [1, 3, 6, 12, 17, 20])).toEqual([2, 3, 4, 5, 6, 6]);
    expect(maxes('2024', 'druid', [2, 6, 17])).toEqual([2, 3, 4]);
    expect(maxes('2024', 'paladin', [1, 5, 20])).toEqual([5, 25, 100]);
  });

  it('uses the SRD 5.1 values in 2014', () => {
    expect(maxes('2014', 'monk', [2, 3, 20])).toEqual([2, 3, 20]);
    expect(maxes('2014', 'sorcerer', [2, 9])).toEqual([2, 9]);
    expect(maxes('2014', 'barbarian', [1, 2, 3, 5, 6, 11, 12, 16, 17, 19])).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
    expect(maxes('2014', 'druid', [2, 20])).toEqual([2, 2]);
    expect(maxes('2014', 'paladin', [1, 5])).toEqual([5, 25]);
  });

  it('counts Channel Divinity for the Cleric and the Paladin', () => {
    const of2 = (edition: '2024' | '2014', classId: 'cleric' | 'paladin', level: number) =>
      of(edition, classId, level).find((r) => r.id.endsWith('channel_divinity'));
    const max = (edition: '2024' | '2014', classId: 'cleric' | 'paladin', levels: number[]) => levels.map((l) => of2(edition, classId, l)?.max ?? 0);
    expect(max('2014', 'cleric', [1, 2, 5, 6, 17, 18, 20])).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect(max('2024', 'cleric', [1, 2, 6, 18])).toEqual([0, 2, 3, 4]);
    expect(max('2014', 'paladin', [2, 3, 20])).toEqual([0, 1, 1]);
    expect(max('2024', 'paladin', [2, 3, 11])).toEqual([0, 2, 3]);
    expect(of2('2014', 'cleric', 2)).toMatchObject({ name: { en: 'Channel Divinity', fr: 'Conduit divin' }, recovery: { short: 'all' } });
    expect(of2('2024', 'cleric', 2)?.recovery.short).toBe('one');
  });

  it('has no Rage counter for a 2014 Barbarian 20 (unlimited), but has one in 2024', () => {
    expect(of('2014', 'barbarian', 20)).toEqual([]);
    expect(of('2024', 'barbarian', 20)).toHaveLength(1);
  });

  it('names the resources in both languages', () => {
    expect(of('2024', 'monk', 3)[0].name).toEqual({ en: 'Focus Points', fr: 'Points de Credo' });
    expect(of('2014', 'monk', 3)[0].name).toEqual({ en: 'Ki Points', fr: 'Points de ki' });
    expect(of('2024', 'sorcerer', 3)[0].name.fr).toBe('Points de Sorcellerie');
    expect(of('2014', 'paladin', 3)[0].name).toEqual({ en: 'Lay On Hands', fr: 'Imposition des mains' });
    expect(of('2014', 'druid', 3)[0].name.fr).toBe('Forme sauvage');
    expect(of('2014', 'barbarian', 3)[0].name.fr).toBe('Rage');
  });

  it('says how each one comes back', () => {
    const recovery = (edition: '2024' | '2014', classId: ClassId) => of(edition, classId, 5)[0].recovery;
    expect(recovery('2024', 'monk')).toEqual({ short: 'all', long: 'all' });
    expect(recovery('2014', 'monk')).toEqual({ short: 'all', long: 'all' });
    expect(recovery('2024', 'sorcerer').short).toBe('none');
    expect(recovery('2024', 'barbarian').short).toBe('one');
    expect(recovery('2014', 'barbarian').short).toBe('none');
    expect(recovery('2024', 'druid').short).toBe('one');
    expect(recovery('2014', 'druid').short).toBe('all');
    expect(recovery('2024', 'paladin').short).toBe('none');
    expect(of('2024', 'paladin', 5)[0].kind).toBe('pool');
    expect(of('2024', 'monk', 5)[0].kind).toBe('pips');
  });

  it('gives each class of a multiclass character its own resource, by its own level', () => {
    const found = classResources('2024', [
      { classId: 'paladin', level: 2 },
      { classId: 'sorcerer', level: 4 },
      { classId: 'wizard', level: 1 },
    ]);
    expect(found.map((r) => [r.id, r.max])).toEqual([
      ['sorcery_points', 4],
      ['lay_on_hands', 10],
      ['arcane_recovery', 1],
    ]);
  });
});
