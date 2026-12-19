import { zlibSync } from 'fflate';

/**
 * Builds a small PDF shaped like what Chrome (Skia) prints: classic xref
 * table, Flate content streams, a Type0 font with Identity-H and a ToUnicode
 * map, text written glyph by glyph with `Td`, a page-wide `cm` that flips the
 * y axis. Test fixtures only: every text is invented by the tests.
 */
export interface SyntheticText {
  str: string;
  /** Left, in points. */
  x: number;
  /** Baseline, in points from the top of the page. */
  y: number;
  /** Points. */
  size: number;
  /** `glyph`: one `Td` per glyph (Skia); `tj`: a single Tj. */
  mode?: 'glyph' | 'tj';
}

export interface SyntheticFill {
  x: number;
  y: number;
  width: number;
  height: number;
  rgb: [number, number, number];
}

export interface SyntheticPage {
  texts: SyntheticText[];
  fills?: SyntheticFill[];
}

export interface SyntheticOptions {
  /** Width of every glyph, 1/1000 em. */
  glyphWidth?: number;
  /** Skip the ToUnicode map (the reader must then refuse the text). */
  noToUnicode?: boolean;
  /** Leave the content streams uncompressed. */
  plain?: boolean;
  /** Raw text added before `endcmap` (e.g. an oversized `bfrange`). */
  cmapExtra?: string;
  /** Raw text appended to the first page's content stream (e.g. a huge comment, to test inflation limits). */
  contentExtra?: string;
}

/** Glyph id used for a character: not the code point, so that the ToUnicode map is really used. */
const GID_OFFSET = 3;

function hex4(n: number): string {
  return n.toString(16).padStart(4, '0');
}

function toBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i) & 255;
  return out;
}

export function buildSyntheticPdf(pages: SyntheticPage[], options: SyntheticOptions = {}): Uint8Array {
  const glyphWidth = options.glyphWidth ?? 500;
  const chars = new Set<number>();
  for (const page of pages) for (const t of page.texts) for (const ch of t.str) chars.add(ch.codePointAt(0) as number);
  const sorted = [...chars].sort((a, b) => a - b);

  const cmap =
    '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n' +
    '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' +
    `${sorted.length} beginbfchar\n` +
    sorted.map((c) => `<${hex4(c + GID_OFFSET)}> <${hex4(c)}>`).join('\n') +
    '\nendbfchar\n' + (options.cmapExtra ?? '') + 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';

  const objects: (Uint8Array | string)[] = [];
  const add = (body: Uint8Array | string): number => {
    objects.push(body);
    return objects.length;
  };
  const stream = (dict: string, data: string): Uint8Array => {
    const raw = toBytes(data);
    const body = options.plain ? raw : zlibSync(raw);
    const head = `<< ${dict}${options.plain ? '' : ' /Filter /FlateDecode'} /Length ${body.length} >>\nstream\n`;
    const tail = '\nendstream';
    const out = new Uint8Array(head.length + body.length + tail.length);
    out.set(toBytes(head), 0);
    out.set(body, head.length);
    out.set(toBytes(tail), head.length + body.length);
    return out;
  };

  // 1 catalog, 2 pages, 3 font, 4 descendant font, 5 tounicode, then pages and their contents.
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('PLACEHOLDER');
  add(
    `<< /Type /Font /Subtype /Type0 /BaseFont /AAAAAA+Test /Encoding /Identity-H /DescendantFonts [4 0 R]${
      options.noToUnicode ? '' : ' /ToUnicode 5 0 R'
    } >>`,
  );
  add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /AAAAAA+Test /DW ${glyphWidth} /W [0 [${glyphWidth}]] >>`);
  add(stream('', cmap));

  const pageIds: number[] = [];
  for (const page of pages) {
    // Like Skia: a page-wide matrix turns CSS pixels into points and flips the y axis.
    let content = '.75 0 0 -.75 0 792 cm\nq\n';
    for (const fill of page.fills ?? []) {
      const [r, g, b] = fill.rgb.map((v) => (v / 255).toFixed(4));
      const x = fill.x / 0.75;
      const y = fill.y / 0.75;
      content += `${r} ${g} ${b} rg\n${x} ${y} m\n${x + fill.width / 0.75} ${y} l\n${x + fill.width / 0.75} ${y + fill.height / 0.75} l\n${x} ${y + fill.height / 0.75} l\nh\nf\n`;
    }
    content += '0 0 0 rg\n';
    for (const t of page.texts) {
      const size = t.size / 0.75;
      const x = t.x / 0.75;
      const y = t.y / 0.75;
      const glyphs = [...t.str].map((ch) => hex4((ch.codePointAt(0) as number) + GID_OFFSET));
      content += `BT\n/F1 ${size} Tf\n1 0 0 -1 ${x} ${y} Tm\n`;
      if ((t.mode ?? 'glyph') === 'tj') content += `<${glyphs.join('')}> Tj\n`;
      else {
        const advance = (glyphWidth / 1000) * size;
        glyphs.forEach((g, i) => {
          content += i === 0 ? `<${g}> Tj\n` : `${advance} 0 Td <${g}> Tj\n`;
        });
      }
      content += 'ET\n';
    }
    content += 'Q\n';
    if (pageIds.length === 0) content += options.contentExtra ?? '';
    const contentId = add(stream('', content));
    const pageId = add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
    );
    pageIds.push(pageId);
  }
  objects[1] = `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`;

  const parts: Uint8Array[] = [toBytes('%PDF-1.4\n')];
  let offset = parts[0].length;
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(offset);
    const head = toBytes(`${i + 1} 0 obj\n`);
    const data = typeof body === 'string' ? toBytes(body) : body;
    const tail = toBytes('\nendobj\n');
    parts.push(head, data, tail);
    offset += head.length + data.length + tail.length;
  });
  const xrefAt = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) xref += `${String(o).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  parts.push(toBytes(xref));

  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
