import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { classSkillChoice } from '../../features/creation/classData';
import { CLASS_IDS } from '../../rules';
import { loadSrdClass, loadSrdSubclassesOf } from '../classes';
import { loadSrd51Class, SRD51_CLASSES_VERSION } from '../classes51';

const DIR = join(__dirname, '..', 'srd51-classes');
const classes = CLASS_IDS.map((id) => loadSrd51Class(id));
const feature = (id: (typeof CLASS_IDS)[number], featureId: string) => loadSrd51Class(id).features.find((f) => f.id === featureId);

describe('embedded SRD 5.1 classes', () => {
  it('are the twelve classes, stamped with the hash of their content', () => {
    expect(readdirSync(DIR).sort()).toEqual(CLASS_IDS.map((id) => `${id}.json`));
    const hash = createHash('sha256');
    for (const id of CLASS_IDS) {
      const file = JSON.parse(readFileSync(join(DIR, `${id}.json`), 'utf8'));
      expect(file.version).toBe(SRD51_CLASSES_VERSION);
      hash.update(`${id}\n${JSON.stringify(file.class)}\n`);
    }
    expect(SRD51_CLASSES_VERSION).toBe(`5.1+${hash.digest('hex').slice(0, 12)}`);
  });

  it('have 20 levels, and both languages for every feature the table lists', () => {
    for (const c of classes) {
      expect(c.edition).toBe('2014');
      expect(c.levels.map((l) => l.level)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
      for (const f of c.features) {
        expect([f.name.en, f.name.fr, f.text.en, f.text.fr]).not.toContain('');
        expect(f.levels).toEqual(c.levels.filter((l) => l.features.some((x) => x.id === f.id)).map((l) => l.level));
        expect(f.level).toBe(f.levels[0]);
      }
    }
  });

  it('give the features at the levels of the rules', () => {
    expect(feature('barbarian', 'rage')?.level).toBe(1);
    expect(feature('monk', 'ki')?.level).toBe(2);
    expect(loadSrd51Class('monk').levels[1].values['ki-points']).toBe(2);
    expect(feature('wizard', 'arcane-recovery')?.level).toBe(1);
    expect(feature('wizard', 'arcane-recovery')?.name.fr).toBe('Restauration arcanique');
    const [land] = loadSrdSubclassesOf(loadSrd51Class('druid'));
    expect(land).toMatchObject({ id: 'circle-of-the-land', edition: '2014' });
    expect(land.features.find((f) => f.id === 'natural-recovery')?.level).toBe(2);
  });

  it('list the options to pick from', () => {
    expect(feature('fighter', 'fighting-style')?.options?.list).toHaveLength(6);
    const [metamagic] = loadSrd51Class('sorcerer').optionLists;
    expect(metamagic.options.find((o) => o.id === 'quickened-spell')?.cost).toBe(2);
    const [invocations] = loadSrd51Class('warlock').optionLists;
    expect(invocations.options).toHaveLength(32);
    expect(invocations.options.find((o) => o.id === 'thirsting-blade')?.prerequisite).toMatchObject({ level: 5, option: 'pact-of-the-blade' });
  });

  it('agree with what the app already knows of the 2014 classes', () => {
    for (const c of classes) {
      const other = loadSrdClass(c.id);
      expect([c.hitDie, c.savingThrows, c.spellcasting]).toEqual([other.hitDie, other.savingThrows, other.spellcasting]);
      const known = classSkillChoice('2014', c.id);
      expect({ count: c.skills.count, from: [...c.skills.from].sort() }).toEqual({ count: known.count, from: [...known.from].sort() });
    }
  });
});
