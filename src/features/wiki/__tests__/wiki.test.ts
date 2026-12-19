import { loadSrdClass, loadSrdClassesIndex } from '../../../data/classes';
import { CLASS_IDS } from '../../../rules';
import { classFeaturesByLevel, featSections, filterClasses, matchesName } from '..';

const index = loadSrdClassesIndex();
const t = (en: string, fr: string) => ({ en, fr });

describe('matchesName', () => {
  it('finds a name in either language, ignoring accents and case', () => {
    expect(matchesName(t('Fighter', 'Guerrier'), 'GUERR')).toBe(true);
    expect(matchesName(t('Fighter', 'Guerrier'), 'fight')).toBe(true);
    expect(matchesName(t('Bard', 'Barde'), 'guerrier')).toBe(false);
    expect(matchesName(t('Sorcerer', 'Ensorceleur'), 'ensorcel')).toBe(true);
    expect(matchesName(t('Sorcerer', 'Ensorceleur'), '')).toBe(true);
  });
  it('wants every word of the query', () => {
    expect(matchesName(t('Magic Initiate', 'Initié à la magie'), 'magic init')).toBe(true);
    expect(matchesName(t('Magic Initiate', 'Initié à la magie'), 'magic zzz')).toBe(false);
  });
});

describe('filterClasses', () => {
  it('lists the 12 SRD classes by name in the language, and filters them', () => {
    expect(filterClasses(index.classes, '', 'en').map((c) => c.id).sort()).toEqual([...CLASS_IDS].sort());
    const fr = filterClasses(index.classes, '', 'fr').map((c) => c.name.fr);
    expect(fr).toEqual([...fr].sort((a, b) => a.localeCompare(b, 'fr')));
    expect(filterClasses(index.classes, 'magic', 'fr').map((c) => c.id)).toContain('wizard');
    expect(filterClasses(index.classes, 'zzzz', 'en')).toEqual([]);
  });
});

describe('featSections', () => {
  it('groups the feats by category in a fixed order, each by name', () => {
    const sections = featSections(index.feats, '', 'en');
    expect(sections.map((s) => s.category)).toEqual(['origin', 'general', 'fighting-style', 'epic-boon']);
    expect(sections.flatMap((s) => s.feats)).toHaveLength(index.feats.length);
    for (const s of sections) {
      const names = s.feats.map((f) => f.name.en);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
    }
  });
  it('drops the categories the search empties', () => {
    const sections = featSections(index.feats, 'alert', 'en');
    expect(sections.map((s) => s.category)).toEqual(['origin']);
    expect(featSections(index.feats, 'zzzz', 'en')).toEqual([]);
  });
});

describe('classFeaturesByLevel', () => {
  it('follows the features table of every class, 1 to 20', () => {
    for (const id of CLASS_IDS) {
      const cls = loadSrdClass(id);
      const groups = classFeaturesByLevel(cls);
      expect(groups.map((g) => g.level)).toEqual([...groups.map((g) => g.level)].sort((a, b) => a - b));
      expect(groups[0]?.level).toBe(1);
      // Every feature of the table is found: none is dropped for an unknown id.
      const listed = cls.levels.reduce((n, row) => n + row.features.length, 0);
      expect(groups.reduce((n, g) => n + g.features.length, 0)).toBe(listed);
      // Each feature is shown in full once, at the first level that lists it.
      const full = groups.flatMap((g) => g.features.filter((f) => !f.repeat).map((f) => f.feature.id));
      expect(new Set(full).size).toBe(full.length);
    }
  });
  it('marks a feature listed at a later level as a repeat, and keeps the subclass levels', () => {
    const fighter = classFeaturesByLevel(loadSrdClass('fighter'));
    const asi = fighter.flatMap((g) => g.features.map((f) => ({ level: g.level, ...f }))).filter((f) => f.feature.id === 'ability-score-improvement');
    expect(asi.length).toBeGreaterThan(1);
    expect(asi[0]?.repeat).toBe(false);
    expect(asi.slice(1).every((f) => f.repeat)).toBe(true);
    expect(fighter.find((g) => g.level === 7)?.subclassFeature).toBe(true);
  });
  it('leaves out a level that gains nothing and a feature without a definition', () => {
    const groups = classFeaturesByLevel({
      levels: [
        { level: 1, proficiencyBonus: 2, features: [{ id: 'ghost', note: null }], subclassFeature: false, values: {}, cantrips: null, preparedSpells: null, slots: null, pact: null },
        { level: 2, proficiencyBonus: 2, features: [], subclassFeature: false, values: {}, cantrips: null, preparedSpells: null, slots: null, pact: null },
      ],
      features: [],
    });
    expect(groups).toEqual([]);
  });
});
