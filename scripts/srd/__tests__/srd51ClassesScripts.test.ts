import { markup, readLevels, readSpellTable } from '../classes51/read';
import { CLASSES } from '../classes51/names';
import type { Node } from '../origins/flow';
import type { PdfLine } from '../pdfLayout';

// Synthetic pages: no text of any book.

const line = (text: string, over: Partial<PdfLine> & { size?: number } = {}): PdfLine => ({
  page: 1,
  column: 1,
  top: 0,
  left: 92,
  right: 300,
  items: [],
  text,
  font: { size: over.size ?? 13, family: 'Calibri', color: '#000000' },
  bold: false,
  italic: false,
  ...over,
});
const colLeft = { 1: 86, 2: 493 };
const def = (id: string) => CLASSES.find((c) => c.id === id)!;
const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const levels = Array.from({ length: 20 }, (_, i) => i + 1);

describe('features table', () => {
  it('reads the columns around the features, wrapped cells included', () => {
    const lines = [
      line('The Barbarian', { size: 18, bold: true }),
      line('Level Bonus Features Rages Damage', { bold: true }),
      ...levels.flatMap((n) =>
        n === 1
          ? [line('1st +2 First Thing, 2 +2'), line('Other Thing', { left: 212 })]
          : [line(`${ordinal(n)} +2 — ${n === 20 ? 'Unlimited' : 3} +4`)],
      ),
      line('A body line.', { size: 15 }),
    ];
    const { rows, used } = readLevels(lines, def('barbarian'), 'en', colLeft);
    expect(rows).toHaveLength(20);
    expect(rows[0]).toMatchObject({ level: 1, features: 'First Thing, Other Thing', cells: { rages: '2', 'rage-damage': '+2' } });
    expect(rows[19].cells.rages).toBe('Unlimited');
    expect(used.size).toBe(lines.length - 1);
  });

  it('reads the spell table of a half caster whose first row is blank, header left out', () => {
    const rows = levels.map((level) => ({ level, proficiencyBonus: 2, features: '—', cells: {} as Record<string, string>, slots: null as number[] | null }));
    const lines = [line('1st 2nd 3rd 4th 5th', { bold: true }), ...levels.slice(1).map((n) => line(n < 5 ? '2' : '4 2'))];
    const used = new Set<PdfLine>();
    readSpellTable(lines, def('paladin'), 'en', rows, used);
    expect(rows[0].slots).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(rows[4].slots).toEqual([4, 2, 0, 0, 0, 0, 0, 0, 0]);
    expect(used.size).toBe(20);
  });
});

describe('text markup', () => {
  it('keeps a sub-heading at the start of its paragraph, or as the caption of its table', () => {
    const p = (text: string): Node => ({ kind: 'p', text, lead: null, leadItalic: false, bullet: false, label: false, italic: false, page: 1 });
    const heading = (text: string): Node => ({ kind: 'heading', level: 4, text, page: 1, column: 1 });
    const table: Node = { kind: 'table', caption: null, rows: [['A', 'B'], ['1', '2']], page: 1, lines: [line('A B', { bold: true })], sidebarTitled: true };
    expect(
      markup([p('Intro. Spell save DC = 8'), heading('Part'), p('Body— more.'), heading('Grid'), table], 'en', 'Thing'),
    ).toBe('Intro.\nSpell save DC = 8\nPart. Body—more.\nGrid\n| A | B\n| 1 | 2');
  });
});
