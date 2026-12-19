import { CLASS_IDS, classIdsByName, type ClassId } from '../classes';

describe('classIdsByName', () => {
  const french = { fighter: 'Guerrier', sorcerer: 'Ensorceleur', wizard: 'Magicien', rogue: 'Roublard', ranger: 'Rôdeur' } as Partial<Record<ClassId, string>>;
  const order = classIdsByName((id) => french[id] ?? `zz-${id}`, 'fr');

  it('follows the names shown, accents included, not the English ids', () => {
    expect(order.slice(0, 5)).toEqual(['sorcerer', 'fighter', 'wizard', 'ranger', 'rogue']);
  });

  it('keeps every class and leaves CLASS_IDS alone', () => {
    expect([...order].sort()).toEqual([...CLASS_IDS].sort());
    expect(CLASS_IDS[0]).toBe('barbarian');
  });
});
