import { SKILL_IDS } from '@/rules';

import { fr } from '../catalogs';
import { sortByLabel } from '../sortByLabel';

describe('sortByLabel', () => {
  it('follows the names shown, not the ids', () => {
    const sorted = sortByLabel(SKILL_IDS, (s) => fr.skill[s], 'fr');
    expect(sorted.slice(0, 4)).toEqual(['acrobatics', 'arcana', 'athletics', 'stealth']);
    expect(SKILL_IDS[1]).toBe('animal-handling'); // The list given is left as it was.
  });

  it('files an accented letter with the plain one', () => {
    expect(sortByLabel(['Illusion', 'Évocation', 'Divination'], (x) => x, 'fr')).toEqual(['Divination', 'Évocation', 'Illusion']);
  });
});
