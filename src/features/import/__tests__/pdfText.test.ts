import { buildSyntheticPdf } from '../../../test-utils/syntheticPdf';
import { PdfTextError, extractPdfText } from '../pdfText';

const encode = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);

describe('extractPdfText', () => {
  it('reads positioned text, in points from the top-left corner', () => {
    const pdf = buildSyntheticPdf([
      {
        texts: [
          { str: 'Hello world', x: 100, y: 200, size: 12 },
          { str: 'Second', x: 50, y: 300, size: 6, mode: 'tj' },
        ],
      },
    ]);
    const [page] = extractPdfText(pdf);
    expect(page.width).toBe(612);
    expect(page.height).toBe(792);
    expect(page.items.map((i) => i.str)).toEqual(['Hello world', 'Second']);
    expect(page.items[0]).toMatchObject({ x: 100, y: 200, fontSize: 12 });
    expect(page.items[1]).toMatchObject({ x: 50, y: 300, fontSize: 6 });
    // 11 glyphs of 500/1000 em at 12 pt.
    expect(page.items[0].width).toBeCloseTo(66, 1);
  });

  it('maps glyph ids through the ToUnicode map, accents included', () => {
    const [page] = extractPdfText(buildSyntheticPdf([{ texts: [{ str: 'Dextérité œuvre', x: 10, y: 20, size: 10 }] }]));
    expect(page.items[0].str).toBe('Dextérité œuvre');
  });

  it('reads several pages and uncompressed streams', () => {
    const pages = extractPdfText(
      buildSyntheticPdf(
        [{ texts: [{ str: 'one', x: 1, y: 10, size: 8 }] }, { texts: [{ str: 'two', x: 2, y: 20, size: 8 }] }],
        { plain: true },
      ),
    );
    expect(pages.map((p) => p.items[0].str)).toEqual(['one', 'two']);
    expect(pages.map((p) => p.page)).toEqual([1, 2]);
  });

  it('keeps separate runs apart and splits distant columns on the same line', () => {
    const [page] = extractPdfText(
      buildSyntheticPdf([
        {
          texts: [
            { str: 'left', x: 40, y: 100, size: 10 },
            { str: 'right', x: 300, y: 100, size: 10 },
            { str: 'below', x: 40, y: 120, size: 10 },
          ],
        },
      ]),
    );
    expect(page.items.map((i) => i.str)).toEqual(['left', 'right', 'below']);
  });

  it('joins runs that touch (one per block) and does not start a run with a space', () => {
    const [page] = extractPdfText(
      buildSyntheticPdf([
        {
          texts: [
            { str: '1', x: 100, y: 50, size: 10 },
            { str: '/', x: 105, y: 50, size: 10 },
            { str: '3', x: 110, y: 50, size: 10 },
            { str: '   padded', x: 200, y: 50, size: 10 },
          ],
        },
      ]),
    );
    expect(page.items.map((i) => i.str)).toEqual(['1/3', 'padded']);
    expect(page.items[1].x).toBeCloseTo(215, 1);
  });

  it('reports coloured fills (ticked checkboxes) and ignores grey ones', () => {
    const [page] = extractPdfText(
      buildSyntheticPdf([
        {
          texts: [{ str: 'x', x: 1, y: 1, size: 8 }],
          fills: [
            { x: 110, y: 220, width: 10, height: 10, rgb: [0, 117, 255] },
            { x: 10, y: 20, width: 10, height: 10, rgb: [204, 204, 204] },
            { x: 30, y: 20, width: 10, height: 10, rgb: [0, 0, 0] },
          ],
        },
      ]),
    );
    expect(page.fills).toHaveLength(1);
    expect(page.fills[0]).toMatchObject({ x: 110, y: 220, width: 10, height: 10, rgb: [0, 117, 255] });
  });

  it('refuses what it cannot read, with a typed error', () => {
    const code = (fn: () => unknown): string | undefined => {
      try {
        fn();
      } catch (e) {
        return e instanceof PdfTextError ? e.code : 'other';
      }
      return undefined;
    };
    expect(code(() => extractPdfText(encode('hello, not a pdf')))).toBe('not_pdf');
    expect(code(() => extractPdfText(encode('%PDF-1.4\n garbage')))).toBe('corrupt');
    expect(code(() => extractPdfText(buildSyntheticPdf([{ texts: [{ str: 'abc', x: 1, y: 1, size: 8 }] }], { noToUnicode: true })))).toBe(
      'unsupported',
    );
    expect(code(() => extractPdfText(buildSyntheticPdf([{ texts: [] }])))).toBe('no_text');
  });

  it('refuses an encrypted document', () => {
    const pdf = buildSyntheticPdf([{ texts: [{ str: 'secret', x: 1, y: 1, size: 8 }] }]);
    const text = String.fromCharCode(...pdf).replace('/Root 1 0 R', '/Root 1 0 R /Encrypt 9 0 R');
    try {
      extractPdfText(encode(text));
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(PdfTextError);
      expect((e as PdfTextError).code).toBe('encrypted');
    }
  });

  describe('limits against crafted files', () => {
    const page = [{ texts: [{ str: 'ok', x: 1, y: 10, size: 8 }] }];

    it('refuses a stream that inflates past the total limit', () => {
      // ~51 MB of comment, a few KB once deflated.
      const bomb = buildSyntheticPdf(page, { contentExtra: `%${'a'.repeat(51 * 1024 * 1024)}\n` });
      expect(bomb.length).toBeLessThan(200_000);
      expect(() => extractPdfText(bomb)).toThrow(PdfTextError);
      expect(() => extractPdfText(bomb)).toThrow(/inflates to too much/);
    });

    it('refuses ToUnicode ranges past the total entry limit', () => {
      const ranges = '2 beginbfrange\n<0000> <FFFF> <0000>\n<0000> <FFFF> <0000>\nendbfrange\n';
      const pdf = buildSyntheticPdf(page, { cmapExtra: ranges });
      expect(() => extractPdfText(pdf)).toThrow(PdfTextError);
      expect(() => extractPdfText(pdf)).toThrow(/too large/);
    });
  });
});
