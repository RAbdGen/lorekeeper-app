import { SPELL_SCHOOLS } from '../../../src/db/spells';
import type { ParseNotes } from '../parseChapter';
import { cleanLines, EN51, FR51, parseChapter51, parseSpellLists, vocabularyOf } from '../parseChapter51';
import type { PdfFont, PdfItem, PdfLine } from '../pdfLayout';

const notes = (): ParseNotes => ({ guessedHyphens: [], warnings: [] });

describe('SRD 5.1 subtitles', () => {
  it('reads English spells, rituals and cantrips', () => {
    expect(EN51.parseSubtitle('2nd-level evocation')).toEqual({ level: 2, school: 'evocation', ritual: false });
    expect(EN51.parseSubtitle('1st-level abjuration (ritual)')).toEqual({ level: 1, school: 'abjuration', ritual: true });
    expect(EN51.parseSubtitle('Conjuration cantrip')).toEqual({ level: 0, school: 'conjuration', ritual: false });
    expect(EN51.parseSubtitle('3rd-level pirate')).toBeNull();
  });

  it('reads French spells, rituals and cantrips; Invocation is the conjuration school', () => {
    expect(FR51.parseSubtitle('Invocation du 1er niveau (rituel)')).toEqual({ level: 1, school: 'conjuration', ritual: true });
    expect(FR51.parseSubtitle('Évocation du 2e niveau')).toEqual({ level: 2, school: 'evocation', ritual: false });
    expect(FR51.parseSubtitle('Sort mineur d’évocation')).toEqual({ level: 0, school: 'evocation', ritual: false });
    expect(FR51.parseSubtitle('Sort mineur de transmutation')).toEqual({ level: 0, school: 'transmutation', ritual: false });
  });

  it('only produces schools the app knows', () => {
    for (const subtitle of ['Abjuration', 'Invocation', 'Divination', 'Enchantement', 'Évocation', 'Illusion', 'Nécromancie', 'Transmutation']) {
      expect(SPELL_SCHOOLS).toContain(FR51.parseSubtitle(`${subtitle} du 3e niveau`)?.school);
    }
  });

  it('reads the class headings of the spell lists', () => {
    expect(EN51.classHeading('Wizard Spells')).toBe('wizard');
    expect(EN51.classHeading('Pirate Spells')).toBeNull();
    expect(FR51.classHeading('Sorts de barde')).toBe('bard');
    expect(FR51.classHeading('Sorts d’ensorceleur')).toBe('sorcerer');
    expect(FR51.classHeading('Sorts d’occultiste')).toBe('warlock');
  });
});

describe('SRD 5.1 chapter parser', () => {
  const font = (size: number, family: string, color = '#000000'): PdfFont => ({ size, family, color });
  let top = 100;
  function line(
    text: string,
    f: PdfFont,
    opts: { bold?: boolean; italic?: boolean; left?: number; lead?: string; raw?: string; items?: Partial<PdfItem>[] } = {},
  ): PdfLine {
    top += 20;
    const left = opts.left ?? 86;
    const make = (over: Partial<PdfItem>, index: number): PdfItem => ({
      page: 1,
      top,
      left: left + index * 100,
      width: 90,
      height: 17,
      font: f,
      bold: opts.bold ?? false,
      boldLead: opts.lead ?? (opts.bold ? text : null),
      italic: opts.italic ?? false,
      text: opts.raw ?? text,
      ...over,
    });
    const items = (opts.items ?? [{}]).map((over, index) => make(over, index));
    return {
      page: 1,
      column: 1,
      top,
      left,
      right: left + 300,
      items,
      text,
      font: f,
      bold: opts.bold ?? false,
      italic: opts.italic ?? false,
    };
  }

  const title = (text: string) => line(text, font(18, 'GillSans-SemiBold', '#943634'), { bold: true });
  const subtitle = (text: string) => line(text, font(15, 'Cambria'), { italic: true });
  const label = (text: string, lead: string) => line(text, font(15, 'Cambria'), { bold: true, lead });
  const body = (text: string, raw?: string) => line(text, font(15, 'Cambria'), { raw });

  function chapter(extra: PdfLine[]): PdfLine[] {
    return [
      line('Spell Descriptions', font(27, 'GillSans-SemiBold', '#943634'), { bold: true }),
      title('Fictional Bolt'),
      subtitle('3rd-level divination (ritual)'),
      label('Casting Time: 1 reaction, which you take when', 'Casting Time:'),
      body('you see a creature casting a spell'),
      label('Range: 30 feet', 'Range:'),
      label('Components: V, S , M (a gem worth 100 gp)', 'Components:'),
      label('Duration: Concentration, up to 1 hour', 'Duration:'),
      body('A bolt deals 3d6 damage. The first paragraph', 'A bolt deals 3d6 damage. The first paragraph'),
      body('goes on here.'),
      body('The second paragraph starts with spaces.', '    The second paragraph starts with spaces.'),
      ...extra,
      line('Next chapter', font(27, 'GillSans-SemiBold', '#943634'), { bold: true }),
    ];
  }

  /** Classes of the spell lists, keyed by the folded title. */
  const lists = new Map([['fictional bolt', new Set(['wizard' as const])]]);

  it('parses header, flags, paragraphs and a run-in higher-level heading whose dot is not bold', () => {
    const higher = line('At Higher Levels. When you cast it', font(15, 'Cambria'), {
      bold: true,
      italic: true,
      lead: 'At Higher Levels',
      left: 100,
    });
    const lines = chapter([higher, body('at 4th level, the damage grows.')]);
    const all = cleanLines(lines);
    const vocab = vocabularyOf(all, EN51);
    const [spell] = parseChapter51(all, EN51, vocab, notes(), lists);
    expect(spell).toMatchObject({
      title: 'Fictional Bolt',
      level: 3,
      school: 'divination',
      classes: ['wizard'],
      ritual: true,
      concentration: true,
      components: { verbal: true, somatic: true, material: true },
      material: 'a gem worth 100 gp',
      castingTime: '1 reaction, which you take when you see a creature casting a spell',
      range: '30 feet',
      duration: 'Up to 1 hour',
      description: 'A bolt deals 3d6 damage. The first paragraph goes on here.\nThe second paragraph starts with spaces.',
      higherLevels: 'When you cast it at 4th level, the damage grows.',
    });
  });

  it('removes the stray characters that follow the hyphens of the English PDF', () => {
    const [cleaned] = cleanLines([body('a 10-­‐‑foot cube')]);
    expect(cleaned.text).toBe('a 10-foot cube');
    expect(cleaned.items[0].text).toBe('a 10-foot cube');
  });

  it('cuts a table into cells on the extra space, and re-attaches a wrapped cell', () => {
    const calibri = font(13, 'Calibri');
    const header = line('Size HP Attack', calibri, { bold: true, raw: 'Size    HP    Attack' });
    const row1 = line('Tiny 20 +8 to hit, 1d4 damage', calibri, { raw: 'Tiny    20    +8   to   hit,   1d4' });
    const wrap = line('damage', calibri, { left: 186 });
    const row2 = line('Small 25 +6', calibri, { raw: 'Small    25    +6' });
    const lines = chapter([header, row1, wrap, row2]);
    const [spell] = parseChapter51(cleanLines(lines), EN51, vocabularyOf(cleanLines(lines), EN51), notes(), lists);
    const rows = spell.description.split('\n').filter((l) => l.startsWith('| '));
    expect(rows).toEqual(['| Size | HP | Attack', '| Tiny | 20 | +8 to hit, 1d4 damage', '| Small | 25 | +6']);
  });

  it('collects the classes of the spell lists from their headings', () => {
    const lines = [
      line('Spell Lists', font(27, 'GillSans-SemiBold', '#943634'), { bold: true }),
      line('Bard Spells', font(21, 'GillSans-SemiBold', '#943634'), { bold: true }),
      line('1st Level', font(18, 'GillSans-SemiBold', '#943634'), { bold: true }),
      line('Fictional Bolt', font(15, 'Cambria')),
      line('Wizard Spells', font(21, 'GillSans-SemiBold', '#943634'), { bold: true }),
      line('Fictional Bolt', font(15, 'Cambria')),
      line('Next', font(27, 'GillSans-SemiBold', '#943634'), { bold: true }),
    ];
    const result = parseSpellLists(lines, EN51);
    expect([...(result.get('fictional bolt') ?? [])].sort()).toEqual(['bard', 'wizard']);
  });
});
