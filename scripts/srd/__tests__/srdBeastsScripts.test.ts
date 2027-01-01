import { completeLead, loreStart, BEAST_TYPE } from '../beasts/read';
import { averageOf, numbersIn, parseAttack, parseChallenge, parseSpeeds } from '../beasts/values';
import type { PdfLine } from '../pdfLayout';

// Synthetic creatures: no text of any book.

const line = (text: string, over: { top?: number; column?: 1 | 2; lead?: string | null; left?: number; italic?: boolean } = {}): PdfLine => ({
  page: 1,
  column: over.column ?? 1,
  top: over.top ?? 0,
  left: over.left ?? 86,
  right: 300,
  items: [{ text, boldLead: over.lead ?? null, italic: over.italic ?? false } as PdfLine['items'][number]],
  text,
  font: { size: 15, family: 'Calibri', color: '#000000' },
  bold: over.lead != null,
  italic: over.italic ?? false,
});

describe('values', () => {
  it('reads speeds in feet in both languages', () => {
    expect(parseSpeeds('20 ft., Climb 30 ft., fly 60 ft. (hover)', 'en')).toEqual({ walk: 20, climb: 30, fly: 60, hover: true });
    expect(parseSpeeds('1,50 m, nage 18 m', 'fr')).toEqual({ walk: 5, swim: 60 });
    expect(parseSpeeds('6 m, escalade ou vol 6 m (au choix du MJ)', 'fr')).toEqual({ walk: 20, climb: 20, fly: 20, climbOrFly: true });
    expect(() => parseSpeeds('20 ft., glide 30 ft.', 'en')).toThrow('speed');
  });

  it('averages dice as the books do', () => {
    expect([averageOf('3d10+6'), averageOf('1d4-1'), averageOf('1d4-3'), averageOf('1')]).toEqual([22, 1, 1, 1]);
  });

  it('reads the challenge rating of the three layouts', () => {
    expect(parseChallenge('5 (XP 1,800; PB +3)')).toEqual({ cr: '5', xp: 1800, pb: 3 });
    expect(parseChallenge('1/4 (50 PX ; BM +2)')).toEqual({ cr: '1/4', xp: 50, pb: 2 });
    expect(parseChallenge('2 (450 XP)')).toEqual({ cr: '2', xp: 450 });
  });

  it('reads attacks with their extra damage, not the conditional one', () => {
    expect(parseAttack('Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage plus 7 (2d6) Poison damage. If it ran, plus 3 (1d6) Fire damage.', '2024', 'en')).toEqual({
      kind: 'melee',
      bonus: 5,
      range: 'reach 5 ft.',
      damage: [
        { dice: '1d8+3', average: 7, type: 'piercing' },
        { dice: '2d6', average: 7, type: 'poison' },
      ],
    });
    expect(
      parseAttack('Corps à corps : +6, allonge 1,50 m. Touché : 8 (1d8 + 4) dégâts perforants (ou 6 [1d4 + 4] dégâts perforants si la nuée est En péril), plus 10 (3d6) dégâts de poison.', '2024', 'fr')?.damage,
    ).toEqual([
      { dice: '1d8+4', average: 8, type: 'piercing' },
      { dice: '3d6', average: 10, type: 'poison' },
    ]);
    expect(parseAttack('Attaque d’arme à distance : +5 pour toucher, portée 9/18 m, une créature. Touché : La cible est entravée.', '2014', 'fr')).toEqual({
      kind: 'ranged',
      bonus: 5,
      range: 'portée 9/18 m',
      damage: [],
    });
    expect(parseAttack('Melee or Ranged Weapon Attack: +2 to hit, reach 5 ft. or range 20/60 ft., one target. Hit: 1 piercing damage.', '2014', 'en')?.kind).toBe('either');
  });

  it('gives the same numbers in both languages, distances in feet', () => {
    expect(numbersIn('within 5 feet, 1,800 XP, range 25/50 ft.', 'en')).toEqual(numbersIn('à 1,50 m ou moins, 1 800 PX, portée 7,50/15 m', 'fr'));
  });
});

describe('layout', () => {
  it('knows a type line from a trait about beasts', () => {
    expect(['Large beast, unaligned', 'Bête (Dinosaure) de taille G, non alignée', 'Medium swarm of Tiny beasts, unaligned'].every((t) => BEAST_TYPE.test(t))).toBe(true);
    expect(BEAST_TYPE.test('Bête de somme.')).toBe(false);
  });

  it('adds the dot printed outside the bold run of a heading', () => {
    expect(completeLead(line('Gore. Attack', { lead: 'Gore', italic: true })).items[0].boldLead).toBe('Gore.');
    expect(completeLead(line('Hit: 3.', { lead: 'Hit:', italic: true })).items[0].boldLead).toBe('Hit:');
  });

  it('cuts the description after a blank line or at the top of a column, not an indented paragraph', () => {
    const colLeft = { 1: 86, 2: 493 };
    const bite = line('Bite. It bites.', { lead: 'Bite.' });
    expect(loreStart([bite, line('More of it.', { top: 18, left: 98 }), line('A beast of tales.', { top: 59 })], colLeft)).toBe(2);
    expect(loreStart([bite, line('A beast of tales.', { column: 2, left: 493 })], colLeft)).toBe(1);
    expect(loreStart([line('Bite. It bites the', { lead: 'Bite.' }), line('target.', { column: 2, left: 493 })], colLeft)).toBe(2);
  });
});
