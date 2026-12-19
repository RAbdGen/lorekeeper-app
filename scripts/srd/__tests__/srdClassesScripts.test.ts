import { columnValue, splitFeatures, splitOptions } from '../classes/merge';
import { mergeBoldSuperscripts, repairNodes } from '../classes/docs';
import { Cleaner, DIGIT_WORDS, gluedWords, LONE_LETTER, splitWords, wordCounts } from '../classes/text';
import * as values from '../classes/values';
import { Joiner } from '../parseChapter';
import type { PdfItem } from '../pdfLayout';
import type { Node } from '../origins/flow';
import { Vocabulary } from '../textUtils';

const p = (text: string, over: Partial<Extract<Node, { kind: 'p' }>> = {}): Node => ({
  kind: 'p', text, lead: null, leadItalic: false, bullet: false, label: false, italic: false, page: 1, ...over,
});
const joiner = new Joiner(new Vocabulary(), { guessedHyphens: [], warnings: [] }, () => 'test');

describe('features table', () => {
  it('splits a cell into names and notes', () => {
    expect(splitFeatures('First Thing (one use), Other Thing')).toEqual([{ name: 'First Thing', note: 'one use' }, { name: 'Other Thing', note: null }]);
    expect(splitFeatures('—')).toEqual([]);
  });

  it('reads the values in both languages alike', () => {
    expect([columnValue('+10 ft.', 'feet', 'en'), columnValue('+3 m', 'feet', 'fr')]).toEqual([10, 10]);
    expect([columnValue('+15 ft.', 'feet', 'en'), columnValue('+4,50 m', 'feet', 'fr')]).toEqual([15, 15]);
    expect([columnValue('D8', 'die', 'en'), columnValue('d8', 'die', 'fr')]).toEqual([8, 8]);
    expect([columnValue('+2', 'bonus', 'en'), columnValue('3d6', 'dice', 'en'), columnValue('—', 'count', 'fr')]).toEqual([2, '3d6', null]);
    expect(() => columnValue('3d6', 'count', 'en')).toThrow('is no count');
  });
});

describe('traits box', () => {
  it('reads abilities, skills and armor', () => {
    expect(values.primaryAbility('Force ou Dextérité', 'fr')).toEqual({ abilities: ['strength', 'dexterity'], mode: 'any' });
    expect(values.skills('Choose 2: Arcana, Sleight of Hand, or Survival', 'en')).toEqual({ count: 2, from: ['arcana', 'sleight-of-hand', 'survival'] });
    expect(values.skills('2 au choix parmi : Arcanes, Escamotage et Survie', 'fr')).toEqual({ count: 2, from: ['arcana', 'sleight-of-hand', 'survival'] });
    expect(() => values.skills('Choose 2: Arcana or Juggling', 'en')).toThrow('unknown skill');
    expect(values.armor('Armures légères, intermédiaires et boucliers', 'fr')).toEqual(['light', 'medium', 'shield']);
    expect(() => values.armor('Light armor and Capes', 'en')).toThrow('not understood');
  });

  it('reads the equipment packages', () => {
    const en = values.equipment('Choose A or B: (A) Mace, 2 Daggers, Arcane Focus (orb), and 7 GP; or (B) 50 GP', 'en');
    const fr = values.equipment('Choisissez A ou B : (A) masse d’armes, 2 dagues, focaliseur arcanique (orbe) et 7 po ; ou (B) 50 po', 'fr');
    const shape = (list: typeof en) => list.map((x) => [x.id, x.gold, x.items.map((i) => `${i.quantity} ${i.id}`)]);
    expect(shape(en)).toEqual([['a', 7, ['1 mace', '2 dagger', '1 arcane-focus']], ['b', 50, []]]);
    expect(shape(fr)).toEqual(shape(en));
    expect(fr[0].items[0].name).toBe('Masse d’armes');
    expect(() => values.equipment('Choose A or B: (A) Teapot, and 7 GP; or (B) 50 GP', 'en')).toThrow('unknown equipment');
    expect(() => values.equipment('Choose A, B, or C: (A) Mace, and 7 GP; or (B) 50 GP', 'en')).toThrow('announced');
  });

  it('refuses multiclass traits it does not know', () => {
    const line = (t: string) => `• Gain the following traits from the Core Bard Traits table: Hit Point Die${t}.`;
    expect(values.multiclass(line(' and training with Light armor'), 'en')).toMatchObject({ armor: ['light'], weapons: null });
    expect(() => values.multiclass(line(' and proficiency with Spoons'), 'en')).toThrow('not understood');
  });

  it('reads prerequisites', () => {
    expect(values.featPrerequisite('General Feat (Prerequisite: Level 4+, Strength or Dexterity 13+)', 'General Feat', 'en')).toMatchObject({ level: 4, abilities: { anyOf: ['strength', 'dexterity'], min: 13 } });
    expect(values.featPrerequisite('Origin Feat', 'Origin Feat', 'en')).toBeNull();
    expect(values.optionPrerequisite('Prérequis : Niveau d’Occultiste 5+, manifestation Truc', 'fr')).toMatchObject({ level: 5, option: 'Truc' });
  });
});

describe('paragraphs', () => {
  it('joins a run-in heading cut over two lines, and a paragraph cut after a semicolon', () => {
    const [a, b] = repairNodes([p('Conversion de choses en'), p('Autres. Texte.', { lead: 'Autres', leadItalic: true }), p('Un ;'), p('deux.')], joiner);
    expect(a).toMatchObject({ text: 'Conversion de choses en Autres. Texte.', lead: 'Conversion de choses en Autres' });
    expect(b).toMatchObject({ text: 'Un ; deux.' });
  });

  it('separates the options of a feature, and what follows each one', () => {
    const r = splitOptions([p('Intro.'), p('Poke (Cost: 1d6). Text.', { lead: 'Poke (Cost: 1d6)' }), p('More.'), p('Other. Text.', { lead: 'Other' })], ['Poke']);
    expect(r.intro).toHaveLength(1);
    expect(r.options).toMatchObject([{ name: 'Poke', cost: '1d6', nodes: [{ text: 'Text.' }, { text: 'More.' }, { text: 'Other. Text.' }] }]);
  });

  it('keeps a bold superscript in its run-in heading', () => {
    const item = (text: string, left: number, width: number, boldLead: string | null): PdfItem => ({
      page: 1, top: 10, left, width, height: 10, font: { size: 15, family: 'Cambria', color: '#000000' }, bold: boldLead !== null, boldLead, italic: true, text,
    });
    const [m, ...rest] = mergeBoldSuperscripts([item('Sorts du 1', 0, 50, 'Sorts du 1'), item('er', 50, 8, 'er'), item(' niveau. Suite', 58, 80, 'niveau.')]);
    expect(rest).toEqual([]);
    expect(m).toMatchObject({ text: 'Sorts du 1er niveau. Suite', boldLead: 'Sorts du 1er niveau.' });
  });
});

describe('text checks', () => {
  it('finds words cut in two, glued words and lone letters', () => {
    const vocab = new Vocabulary();
    vocab.add('shortsword');
    expect(splitWords('a short sword here', vocab)).toEqual(['short sword']);
    const counts = wordCounts([...Array<string>(8).fill('mighty wizard'), 'mightywizard']);
    expect(gluedWords('a mightywizard', counts)).toEqual(['mighty|wizard']);
    expect(LONE_LETTER.fr.test('é La somme')).toBe(true);
    expect(LONE_LETTER.en.test('level 11. B y o')).toBe(true);
    expect(LONE_LETTER.fr.test('à 9 m de vous')).toBe(false);
    expect('1er, 6e, 2d6, d20'.replace(DIGIT_WORDS, '0')).toBe('0, 0, 0, 0');
  });

  it('removes the space of an em dash cut at a line end, and the text layer artefacts', () => {
    const c = new Cleaner();
    expect(c.clean('Darkness— both, a Short sword', 'en')).toBe('Darkness—both, a Shortsword');
    expect(c.used.get('Short sword')).toBe(1);
  });
});
