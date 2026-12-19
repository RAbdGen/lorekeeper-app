import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/**
 * Reads the two-column SRD PDFs through poppler's `pdftohtml -xml`, which keeps
 * the position, size and style of every text fragment. That is what lets the
 * parser tell a spell title from a body line, drop running headers and
 * footers, and read column 1 before column 2 (plain `pdftotext` interleaves
 * them with the page footers).
 */

export interface PdfFont {
  size: number;
  family: string;
  color: string;
}

export interface PdfItem {
  page: number;
  top: number;
  left: number;
  width: number;
  height: number;
  font: PdfFont;
  /** The fragment starts in bold. */
  bold: boolean;
  /** Text of the leading bold run (a run-in heading, or the whole fragment), null when not bold. */
  boldLead: string | null;
  /** The fragment starts in italic. */
  italic: boolean;
  text: string;
}

/** One visual line: items of the same column sharing a baseline, left to right. */
export interface PdfLine {
  page: number;
  column: 1 | 2;
  top: number;
  left: number;
  right: number;
  items: PdfItem[];
  /** Concatenated text, spaces collapsed and trimmed. */
  text: string;
  /** Font of the first item (the one that carries the line's role). */
  font: PdfFont;
  bold: boolean;
  italic: boolean;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === '#') {
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return ENTITIES[body.toLowerCase()] ?? match;
  });
}

/** Runs `pdftohtml` and returns its XML (poppler is a prerequisite, see scripts/srd/README.md). */
export function pdfToXml(pdfPath: string, xmlBasePath: string): string {
  try {
    execFileSync('pdftohtml', ['-xml', '-i', '-noframes', '-enc', 'UTF-8', pdfPath, xmlBasePath], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
  } catch (error) {
    throw new Error(
      `pdftohtml failed (is poppler installed? e.g. "sudo pacman -S poppler" / "apt install poppler-utils" / "brew install poppler"): ${String(error)}`,
    );
  }
  return readFileSync(`${xmlBasePath}.xml`, 'utf8');
}

export function parseXml(xml: string): PdfItem[] {
  const fonts = new Map<string, PdfFont>();
  for (const m of xml.matchAll(/<fontspec id="(\d+)" size="(\d+)" family="([^"]*)" color="([^"]*)"\/>/g)) {
    fonts.set(m[1], { size: Number(m[2]), family: m[3].replace(/^[A-Z]+\+/, ''), color: m[4] });
  }
  const items: PdfItem[] = [];
  let page = 0;
  const re = /<page number="(\d+)"|<text top="(-?\d+)" left="(-?\d+)" width="(\d+)" height="(\d+)" font="(\d+)">(.*?)<\/text>/g;
  for (const m of xml.matchAll(re)) {
    if (m[1] !== undefined) {
      page = Number(m[1]);
      continue;
    }
    const inner = m[7];
    const font = fonts.get(m[6]);
    if (!font) throw new Error(`Unknown font ${m[6]} on page ${page}`);
    const lead = /^\s*(?:<i>)?<b>(?:<i>)?(.*?)<\/b>/.exec(inner);
    const bold = lead !== null;
    const boldLead = lead ? decodeEntities(lead[1].replace(/<[^>]+>/g, '')).trim() : null;
    const italic = /^\s*(?:<b>)?<i>/.test(inner);
    const text = decodeEntities(inner.replace(/<[^>]+>/g, ''));
    items.push({
      page,
      top: Number(m[2]),
      left: Number(m[3]),
      width: Number(m[4]),
      height: Number(m[5]),
      font,
      bold,
      boldLead,
      italic,
      text,
    });
  }
  return items;
}

const PAGE_WIDTH = 891;
const FOOTER_TOP = 1100;
const HEADER_TOP = 30;
/** Items starting left of this belong to column 1. */
const COLUMN_SPLIT = PAGE_WIDTH / 2;
/** Two items closer than this (px) vertically are on the same line. */
const SAME_LINE = 4;

/** Concatenates fragments, adding a space where the PDF leaves a visible gap without a space character. */
export function joinItems(sorted: readonly PdfItem[]): string {
  let out = '';
  let prevEnd = 0;
  sorted.forEach((item, index) => {
    if (index > 0 && item.left - prevEnd > 3 && !/\s$/.test(out) && !/^\s/.test(item.text)) out += ' ';
    out += item.text;
    prevEnd = item.left + item.width;
  });
  return out;
}

/**
 * Groups items into lines and orders them: pages in order, then column 1
 * top to bottom, then column 2. Running headers and footers are dropped.
 */
export function buildLines(items: readonly PdfItem[]): PdfLine[] {
  const byPage = new Map<number, PdfItem[]>();
  for (const item of items) {
    if (item.top >= FOOTER_TOP || item.top < HEADER_TOP) continue;
    if (item.text.trim() === '') continue;
    const list = byPage.get(item.page) ?? [];
    list.push(item);
    byPage.set(item.page, list);
  }
  const lines: PdfLine[] = [];
  for (const page of [...byPage.keys()].sort((a, b) => a - b)) {
    for (const column of [1, 2] as const) {
      const inColumn = (byPage.get(page) ?? [])
        .filter((i) => (i.left < COLUMN_SPLIT ? 1 : 2) === column)
        .sort((a, b) => a.top - b.top || a.left - b.left);
      let current: PdfItem[] = [];
      const flush = () => {
        if (current.length === 0) return;
        const sorted = [...current].sort((a, b) => a.left - b.left);
        // Baseline of the line = top of its tallest item (superscripts sit lower and are small).
        const main = sorted.reduce((best, i) => (i.height > best.height ? i : best), sorted[0]);
        lines.push({
          page,
          column,
          top: main.top,
          left: sorted[0].left,
          right: Math.max(...sorted.map((i) => i.left + i.width)),
          items: sorted,
          text: joinItems(sorted).replace(/\s+/g, ' ').trim(),
          font: sorted[0].font,
          bold: sorted[0].bold,
          italic: sorted[0].italic,
        });
        current = [];
      };
      let baseTop = -1e9;
      for (const item of inColumn) {
        if (current.length > 0 && Math.abs(item.top - baseTop) > SAME_LINE) flush();
        if (current.length === 0) baseTop = item.top;
        current.push(item);
      }
      flush();
    }
  }
  return lines;
}

export function readPdfLines(pdfPath: string, xmlBasePath: string): PdfLine[] {
  return buildLines(parseXml(pdfToXml(pdfPath, xmlBasePath)));
}
