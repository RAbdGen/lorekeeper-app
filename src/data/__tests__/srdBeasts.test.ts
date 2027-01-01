import { loadSrdBeasts, type Beast } from '../beasts';

const beasts = loadSrdBeasts();
const get = (edition: Beast['edition'], id: string): Beast => beasts.find((b) => b.edition === edition && b.id === id)!;
const attacks = (beast: Beast) => beast.actions.flatMap((a) => (a.attack ? [[a.name.en, a.name.fr, a.attack.bonus, a.attack.damage.map((d) => `${d.dice} ${d.type}`).join(' + ')]] : []));

// Values read on the pages of the four PDFs.
describe('SRD beasts', () => {
  it('has every beast of both editions, never merged', () => {
    const of = (edition: Beast['edition']) => beasts.filter((b) => b.edition === edition);
    expect(of('2024')).toHaveLength(90);
    expect(of('2014')).toHaveLength(92);
    expect(new Set(beasts.map((b) => `${b.edition} ${b.id}`)).size).toBe(beasts.length);
    expect(of('2024').filter((b) => b.swarm)).toHaveLength(6);
    expect(of('2014').filter((b) => b.swarm)).toHaveLength(6);
    for (const b of beasts) expect([b.name.en, b.name.fr].every(Boolean)).toBe(true);
  });

  it('wolf', () => {
    expect(get('2024', 'wolf')).toMatchObject({ name: { fr: 'Loup' }, size: 'medium', ac: 12, hp: { average: 11, formula: '2d8+2' }, speeds: { walk: 40 }, cr: '1/4', pb: 2, passivePerception: 15, skills: { perception: 5, stealth: 4 } });
    expect(attacks(get('2024', 'wolf'))).toEqual([['Bite', 'Morsure', 4, '1d6+2 piercing']]);
    expect(get('2014', 'wolf')).toMatchObject({ ac: 13, abilities: { strength: 12, dexterity: 15, charisma: 6 }, cr: '1/4', xp: 50, passivePerception: 13 });
    expect(attacks(get('2014', 'wolf'))).toEqual([['Bite', 'Morsure', 4, '2d4+2 piercing']]);
  });

  it('brown bear, whose French actions are in another order', () => {
    expect(get('2024', 'brown-bear')).toMatchObject({ size: 'large', ac: 11, initiative: 1, hp: { average: 22 }, speeds: { walk: 40, climb: 30 }, cr: '1' });
    expect(attacks(get('2024', 'brown-bear'))).toEqual([
      ['Bite', 'Morsure', 5, '1d8+3 piercing'],
      ['Claw', 'Griffe', 5, '1d4+3 slashing'],
    ]);
    expect(get('2014', 'brown-bear')).toMatchObject({ ac: 11, hp: { average: 34, formula: '4d10+12' }, abilities: { strength: 19 } });
    expect(attacks(get('2014', 'brown-bear'))).toEqual([
      ['Bite', 'Morsure', 5, '1d8+4 piercing'],
      ['Claws', 'Griffes', 5, '2d6+4 slashing'],
    ]);
  });

  it('giant spider, with a web that deals no damage', () => {
    expect(get('2024', 'giant-spider')).toMatchObject({ ac: 14, speeds: { walk: 30, climb: 30 }, skills: { perception: 4, stealth: 7 }, senses: { en: 'Darkvision 60 ft.' } });
    expect(attacks(get('2024', 'giant-spider'))).toEqual([['Bite', 'Morsure', 5, '1d8+3 piercing + 2d6 poison']]);
    expect(attacks(get('2014', 'giant-spider'))).toEqual([
      ['Bite', 'Morsure', 5, '1d8+3 piercing'],
      ['Web (Recharge 5–6)', 'Toile d’araignée (recharge 5–6)', 5, ''],
    ]);
    expect(get('2014', 'giant-spider').actions[1].text.en).toMatch(/psychic damage\)\.$/);
  });

  it('flying ones', () => {
    expect(get('2024', 'eagle')).toMatchObject({ name: { fr: 'Aigle' }, size: 'small', speeds: { walk: 10, fly: 60 }, hp: { average: 4, formula: '1d6+1' } });
    const giant = get('2014', 'giant-eagle');
    expect(giant).toMatchObject({ speeds: { walk: 10, fly: 80 }, cr: '1', languages: { fr: 'aigle géant, comprend le commun et l’aérien mais ne les parle pas' } });
    // The description printed under the stat block is not part of it.
    expect(giant.actions.at(-1)!.text.fr).toMatch(/dégâts tranchants\.$/);
  });

  it('swimming ones', () => {
    expect(get('2024', 'reef-shark')).toMatchObject({ speeds: { walk: 5, swim: 30 }, hp: { average: 22, formula: '4d8+4' }, senses: { fr: 'Vision aveugle 9 m' } });
    expect(get('2014', 'killer-whale')).toMatchObject({ size: 'huge', speeds: { walk: 0, swim: 60 }, hp: { average: 90, formula: '12d12+12' }, xp: 700 });
  });

  it('corrects the reach the French SRD 5.1 prints wrong', () => {
    const range = get('2014', 'swarm-of-ravens').actions[0].attack!.range;
    expect(range).toEqual({ en: 'reach 5 ft.', fr: 'allonge 1,50 m' });
  });
});
