import type { PdfItem, PdfLine } from '../pdfLayout.ts';
import { joinItems } from '../pdfLayout.ts';
import { Joiner } from '../parseChapter.ts';
import type { ParseNotes } from '../parseChapter.ts';
import { squash, Vocabulary } from '../textUtils.ts';

/**
 * Turns the lines of a PDF (already in reading order, see `pdfLayout.ts`) into
 * a flat list of nodes: headings, paragraphs (with their run-in bold lead),
 * bullets and tables. The four PDFs share the same ideas (red headings whose
 * size gives the level, a smaller font for tables, run-in bold leads), only
 * the numbers differ: they live in a `DocLayout`.
 */

export interface DocLayout {
  /** Short name used in messages. */
  name: string;
  lang: 'en' | 'fr';
  /** Left edge of the text of each column. */
  colLeft: { 1: number; 2: number };
  /** 1 (chapter) to 4 (smallest heading), 0 when the line is not a heading. */
  headingLevel(line: PdfLine): number;
  /** Title of a table (black, semi-bold, 16 pt in the SRD 5.2.1). */
  isCaption(line: PdfLine): boolean;
  /** A titled table is a sidebar (SRD 5.1) rather than a table with a title (SRD 5.2.1). */
  captionIsSidebar: boolean;
  /**
   * Paragraphs start with an indent of 12 to 14 px (SRD 5.1, SRD 5.2.1 French). The English SRD 5.2.1 marks them with two
   * leading spaces in the text instead, and indents whole blocks (the options of a lineage), so the indent says nothing there.
   */
  indentedParagraphs: boolean;
  /** Offset (px) under which a line that follows a list item starts a paragraph of its own (default 15). */
  bulletHang?: number;
  isTableLine(line: PdfLine): boolean;
}

export type Node =
  | { kind: 'heading'; level: number; text: string; page: number; column: 1 | 2 }
  | {
      kind: 'p';
      /** Final text (hyphenation resolved), starting with the lead when there is one. */
      text: string;
      /** Run-in bold lead ("Darkvision."), without its final dot. */
      lead: string | null;
      /** The lead is also italic (a feature name, as opposed to a list option). */
      leadItalic: boolean;
      bullet: boolean;
      /** The paragraph is a "Label: value" line (bold label ending with a colon). */
      label: boolean;
      /** The whole paragraph is italic (the tagline of a subclass). */
      italic: boolean;
      page: number;
    }
  | { kind: 'table'; caption: string | null; rows: string[][]; page: number; lines: PdfLine[]; sidebarTitled: boolean };

export const isHeadingRed = (color: string): boolean => /^#(88191f|9[34][0-9a-f]{4})$/i.test(color);

/** SRD 5.2.1 (English and French): red GillSans headings, GillSans tables. */
export function layout52(lang: 'en' | 'fr'): DocLayout {
  return {
    name: `SRD 5.2.1 ${lang}`,
    lang,
    colLeft: { 1: 95, 2: 470 },
    headingLevel(l) {
      if (!isHeadingRed(l.font.color) || !/GillSans-SemiBold/.test(l.font.family) || /SC700/.test(l.font.family)) return 0;
      if (l.font.size >= 39) return 1;
      if (l.font.size >= 27) return 2;
      if (l.font.size === 21) return 3;
      if (l.font.size === 18) return 4;
      return 0;
    },
    captionIsSidebar: false,
    indentedParagraphs: lang === 'fr',
    isCaption: (l) => l.font.size === 16 && /GillSans-SemiBold/.test(l.font.family) && !isHeadingRed(l.font.color),
    isTableLine: (l) => /GillSans/.test(l.font.family) && l.font.size <= 14 && !isHeadingRed(l.font.color),
  };
}

/** SRD 5.1 (English and French): red Calibri / GillSans headings, tables one point smaller than the body. */
export function layout51(lang: 'en' | 'fr'): DocLayout {
  return {
    name: `SRD 5.1 ${lang}`,
    lang,
    colLeft: { 1: 86, 2: 493 },
    headingLevel(l) {
      // The French PDF prints some level-4 headings in black ("Ascendance draconique", "Sorts du domaine de la Vie").
      if (!isHeadingRed(l.font.color) && !(l.font.size === 18 && l.bold && /Calibri/.test(l.font.family))) return 0;
      if (l.font.size >= 39) return 1;
      if (l.font.size >= 27) return 2;
      if (l.font.size === 21) return 3;
      if (l.font.size === 18) return 4;
      return 0;
    },
    captionIsSidebar: true,
    indentedParagraphs: true,
    // 16 pt bold black: the title of a sidebar (13 pt text, read as a table of one column).
    // English: 16 pt bold; French: 17 pt (not flagged bold).
    isCaption: (l) => (lang === 'en' ? l.font.size === 16 && l.bold : l.font.size === 17 && /Calibri/.test(l.font.family)) && !isHeadingRed(l.font.color),
    isTableLine: (l) => l.font.size <= 14 && l.font.size >= 13 && !isHeadingRed(l.font.color),
  };
}

/** Soft and non-breaking hyphens the 5.1 PDF puts after every real hyphen ("well-­‐‑ordered"). */
export function cleanChars(text: string): string {
  return text
    .replace(/-[­‐‑]+/g, '-')
    .replace(/[­‐‑]/g, '-')
    .replace(/̶/g, '')
    .replace(/‒/g, '–');
}

/** Gap (px) between two items that makes them two table cells. */
export const CELL_GAP = 12;

/**
 * Splits the text of one item at the whitespace runs longer than a word separator. The SRD 5.1 PDFs print several
 * cells as one item: words are separated by the run the item ends with (one space in French, "  NBSP" in English),
 * cells by one more character. `offset` is the position of each part in the trimmed text.
 */
export function splitAtWideSpaces(text: string): { text: string; offset: number }[] {
  const body = text.trim();
  const runs = [...body.matchAll(/\s+/g)];
  if (runs.length === 0) return [{ text: body, offset: 0 }];
  const trailing = /\s+$/.exec(text)?.[0].length;
  const separator = trailing ?? Math.min(...runs.map((r) => r[0].length));
  const parts: { text: string; offset: number }[] = [];
  let start = 0;
  for (const m of runs) {
    if (m[0].length > separator) {
      parts.push({ text: body.slice(start, m.index), offset: start });
      start = (m.index ?? 0) + m[0].length;
    }
  }
  parts.push({ text: body.slice(start), offset: start });
  return parts;
}

interface Cell {
  text: string;
  left: number;
  right: number;
}

function splitCells(items: readonly PdfItem[], gap: number): Cell[] {
  const cells: Cell[] = [];
  let current: PdfItem[] = [];
  let prevEnd = 0;
  const flush = () => {
    if (current.length > 0) {
      const text = cleanChars(joinItems(current));
      const left = current[0].left;
      const width = current[current.length - 1].left + current[current.length - 1].width - left;
      const at = (offset: number) => Math.round(left + (width * offset) / Math.max(1, text.trim().length));
      const parts = current.length === 1 ? splitAtWideSpaces(text) : [{ text, offset: 0 }];
      parts.forEach((part, i) => {
        const end = i + 1 < parts.length ? parts[i + 1].offset : text.trim().length;
        if (squash(part.text) !== '') cells.push({ text: squash(part.text), left: at(part.offset), right: at(end) });
      });
    }
    current = [];
  };
  for (const item of items) {
    if (current.length > 0 && item.left - prevEnd > gap) flush();
    current.push(item);
    prevEnd = item.left + item.width;
  }
  flush();
  return cells;
}

/**
 * A header printed as one run of text ("Paladin Level Spells") over columns that are only visible in the rows
 * below: cuts each cell at the space nearest to where a column of the rows starts. The first column is left
 * alone, its header is often centred over short numbers.
 */
function splitAtColumns(cells: Cell[], columns: readonly number[]): Cell[] {
  const out: Cell[] = [];
  for (const cell of cells) {
    const cuts = columns
      .slice(1)
      .filter((c) => c > cell.left + 8 && c < cell.right - 8)
      .map((c) => Math.round(((c - cell.left) / (cell.right - cell.left)) * cell.text.length))
      .map((guess) => {
        const spaces = [...cell.text.matchAll(/ /g)].map((m) => m.index ?? 0);
        const near = spaces.reduce((best, x) => (Math.abs(x - guess) < Math.abs(best - guess) ? x : best), -100);
        return Math.abs(near - guess) <= 2 ? near : -1;
      })
      .filter((x) => x > 0);
    if (cuts.length === 0) {
      out.push(cell);
      continue;
    }
    const edges = [0, ...cuts, cell.text.length];
    const width = cell.right - cell.left;
    for (let i = 0; i + 1 < edges.length; i += 1) {
      const text = cell.text.slice(edges[i], edges[i + 1]).trim();
      const from = cell.left + (width * edges[i]) / cell.text.length;
      const to = cell.left + (width * edges[i + 1]) / cell.text.length;
      out.push({ text, left: Math.round(i === 0 ? cell.left : from + 3), right: Math.round(to) });
    }
  }
  return out;
}

/** Left edges of the columns of the body rows: those of the first line that has the most frequent number of cells (two or more). */
function bodyColumns(lines: readonly PdfLine[], gap: number): number[] {
  const rows = lines.filter((l) => !l.bold).map((l) => splitCells(l.items, gap));
  const counts = new Map<number, number>();
  for (const r of rows) if (r.length >= 2) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
  const best = [...counts.entries()].sort((x, y) => y[1] - x[1] || y[0] - x[0])[0]?.[0];
  return rows.find((r) => r.length === best)?.map((c) => c.left) ?? [];
}

/** Index of the column whose left edge is the closest to `left` (never past it by more than a few pixels). */
function nearestColumn(lefts: readonly number[], left: number): number {
  let best = 0;
  lefts.forEach((l, i) => {
    if (l <= left + 6) best = i;
  });
  return best;
}

interface Row {
  cells: string[];
  lefts: number[];
}

export function buildRows(lines: readonly PdfLine[], joiner: Joiner, gap = CELL_GAP): string[][] {
  const rows: Row[] = [];
  const headerLines: Cell[][] = [];
  let row: Row | null = null;
  const columns = bodyColumns(lines, gap);
  const flushHeader = () => {
    if (headerLines.length === 0) return;
    // A wrapped header: the line with the most cells gives the columns, the other cells join the column they start in.
    const split = headerLines.map((h) => splitAtColumns(h, columns));
    const widest = split.reduce((best, h) => (h.length >= best.length ? h : best), split[0]);
    const lefts = widest.map((c) => c.left);
    lefts[0] = Math.min(lefts[0], ...split.map((h) => h[0].left));
    const cells: string[][] = lefts.map(() => []);
    for (const h of split) for (const c of h) cells[nearestColumn(lefts, c.left)].push(c.text);
    rows.push({ cells: cells.map((c) => joiner.join(c)), lefts });
    headerLines.length = 0;
  };
  for (const l of lines) {
    const cells = splitCells(l.items, gap);
    if (cells.length === 0) continue;
    if (l.bold && row === null && (headerLines.length > 0 || rows.length === 0)) {
      headerLines.push(cells);
      continue;
    }
    flushHeader();
    const continuation = row !== null && cells.length < row.cells.length && l.left > row.lefts[0] + 8;
    if (continuation && row !== null) {
      for (const c of cells) {
        const k = nearestColumn(row.lefts, c.left);
        row.cells[k] = joiner.join([row.cells[k], c.text]);
      }
      continue;
    }
    row = { cells: cells.map((c) => c.text), lefts: cells.map((c) => c.left) };
    rows.push(row);
  }
  flushHeader();
  return rows.map((r) => r.cells);
}

/**
 * Tables of suggested characteristics ("d8 Personality Trait", then rows "1 I idolize…"): the text of a row
 * is one cell, however wide the gaps between its words are, and it may wrap.
 */
export function buildNumberedRows(lines: readonly PdfLine[], joiner: Joiner): string[][] {
  const [head, ...body] = lines;
  const m = /^(d\d+)\s+(.*)$/.exec(head.text);
  const rows: string[][] = [m ? [m[1], m[2]] : [head.text]];
  const pending: string[][] = [];
  for (const l of body) {
    const n = /^(\d+)\s+(.*)$/.exec(l.text);
    if (n) pending.push([n[1], n[2]]);
    else if (pending.length > 0) pending[pending.length - 1][1] = joiner.join([pending[pending.length - 1][1], l.text]);
  }
  return [...rows, ...pending];
}

export interface FlowContext {
  layout: DocLayout;
  vocab: Vocabulary;
  notes: ParseNotes;
  /** Right edge (relative to its column) reached by ordinary body lines. */
  fullWidth: number;
}

/** Right edge reached by 95% of the body lines: shorter lines end a paragraph. */
export function bodyFullWidth(lines: readonly PdfLine[], layout: DocLayout): number {
  const widths = lines
    .filter((l) => layout.headingLevel(l) === 0 && !layout.isTableLine(l) && !layout.isCaption(l) && l.font.size >= 14 && l.font.size <= 15)
    .map((l) => l.right - layout.colLeft[l.column])
    .sort((a, b) => a - b);
  return widths[Math.floor(widths.length * 0.95)];
}

/** Same lines with the odd characters of the 5.1 PDF replaced (see `cleanChars`). */
export function prepareLines(lines: readonly PdfLine[]): PdfLine[] {
  return lines.map((l) => ({ ...l, text: squash(cleanChars(l.text)) }));
}

const SENTENCE_END = /[.!?:;»”)]$/;

/** Wrapped headings (two lines of the same size, close together) become one. */
function sameHeading(prev: PdfLine, l: PdfLine): boolean {
  return prev.page === l.page && prev.column === l.column && prev.font.size === l.font.size && l.top - prev.top < prev.font.size * 1.6 + 6;
}

export function buildNodes(lines: readonly PdfLine[], ctx: FlowContext): Node[] {
  const { layout } = ctx;
  const nodes: Node[] = [];
  let where = '';
  const joiner = new Joiner(ctx.vocab, ctx.notes, () => where);

  let para: {
    lines: string[];
    lead: string | null;
    leadItalic: boolean;
    bullet: boolean;
    label: boolean;
    italic: boolean;
    page: number;
    last: PdfLine;
  } | null = null;
  let tableLines: PdfLine[] = [];
  let caption: string | null = null;
  /** Tables met while a paragraph is still open (a float inside a column): emitted once it ends. */
  let floating: Node[] = [];

  const flushPara = () => {
    if (para) {
      const text = joiner.join(para.lines);
      nodes.push({
        kind: 'p',
        text: cleanChars(text),
        lead: para.lead,
        leadItalic: para.leadItalic,
        bullet: para.bullet,
        label: para.label,
        italic: para.italic,
        page: para.page,
      });
    }
    para = null;
    nodes.push(...floating);
    floating = [];
  };
  const flushTable = () => {
    if (tableLines.length === 0) return;
    const numbered = tableLines[0].bold && /^d\d+\b/.test(tableLines[0].text);
    const rows = numbered ? buildNumberedRows(tableLines, joiner) : buildRows(tableLines, joiner);
    const table: Node = { kind: 'table', caption, rows, page: tableLines[0].page, lines: tableLines, sidebarTitled: layout.captionIsSidebar };
    tableLines = [];
    caption = null;
    // A table between two halves of an unfinished sentence is a float: it goes after the paragraph.
    if (para && !SENTENCE_END.test(para.last.text)) floating.push(table);
    else {
      flushPara();
      nodes.push(table);
    }
  };

  for (let n = 0; n < lines.length; n += 1) {
    const l = lines[n];
    where = `${layout.name} p.${l.page}`;
    const level = layout.headingLevel(l);
    if (level > 0) {
      flushTable();
      flushPara();
      const prev = nodes[nodes.length - 1];
      const prevLine = n > 0 ? lines[n - 1] : null;
      if (prev?.kind === 'heading' && prev.level === level && prevLine && sameHeading(prevLine, l)) {
        prev.text = squash(`${prev.text} ${l.text}`);
      } else nodes.push({ kind: 'heading', level, text: cleanChars(squash(l.text)), page: l.page, column: l.column });
      continue;
    }
    if (layout.isCaption(l)) {
      // The paragraph in progress stays open: a table title can sit in the middle of a sentence cut by a column break.
      flushTable();
      caption = squash(cleanChars(l.text));
      continue;
    }
    if (layout.isTableLine(l)) {
      // A bold line after body lines is the header of the next table (the d8 / d6 tables of a background come in a row).
      if (l.bold && /^d\d+\b/.test(l.text) && tableLines.some((t) => !t.bold)) flushTable();
      tableLines.push(l);
      continue;
    }
    flushTable();
    // A caption with no table behind it (the table was pulled out by the caller) is dropped.
    caption = null;

    const first = l.items[0];
    const lead = first.boldLead !== null && /[.]$/.test(first.boldLead) ? squash(cleanChars(first.boldLead)).replace(/\.$/, '') : null;
    const label = first.boldLead !== null && /:$/.test(first.boldLead);
    const bullet = l.text.startsWith('•');
    const prev = para?.last;
    const prevEnds = prev !== undefined && SENTENCE_END.test(prev.text);
    const offset = l.left - layout.colLeft[l.column];
    // A paragraph starts with an indent: two leading spaces in the text (English, 5.1 French) or a 12 px offset (5.2.1 French).
    const leadingSpaces = /^\s{2,}\S/.test(first.text);
    const firstLineIndent = layout.indentedParagraphs && offset >= 8 && offset <= 16;
    const inBullet = para?.bullet === true;
    const inLabel = para?.label === true;
    // "Stone’s Endurance (Stone Giant)." fills a whole bold line: the paragraph goes on on the next line.
    const leadOnly = para !== null && para.lead !== null && para.lines.length === 1 && para.lines[0] === `${para.lead}.`;
    // An italic paragraph (tagline, "Origin Feat") is followed by a regular one.
    const taglineEnds = para !== null && para.italic && !l.italic;
    // An italic run-in heading ("Clockwork Toy. This toy…"), as opposed to an italic phrase of a sentence.
    const italicLead = l.italic && first.boldLead === null && /^[\p{Lu}][\p{L}’' -]{2,32}\.\s/u.test(l.text) && prevEnds;
    const startsParagraph =
      para === null ||
      (!leadOnly && (taglineEnds || italicLead)) ||
      lead !== null ||
      (!leadOnly && label) ||
      bullet ||
      (!leadOnly && ((inBullet && offset < (layout.bulletHang ?? 15)) || (inLabel && offset < 6))) ||
      (!leadOnly && !inBullet && !inLabel && (leadingSpaces || (prevEnds && firstLineIndent)));
    if (startsParagraph) {
      flushPara();
      para = {
        lines: [l.text],
        lead,
        leadItalic: lead !== null && first.italic,
        bullet,
        label,
        italic: l.italic && first.boldLead === null,
        page: l.page,
        last: l,
      };
    } else if (para) {
      para.lines.push(l.text);
      para.last = l;
    }
  }
  flushTable();
  flushPara();
  return nodes;
}

/** Plain-text markup shared with the spells (see `src/data/srdSpells.ts`). */
export function nodeMarkup(node: Node): string[] {
  if (node.kind === 'p') return [node.bullet ? node.text : node.text];
  if (node.kind === 'table') {
    const out: string[] = [];
    if (node.caption) out.push(node.caption);
    for (const r of node.rows) out.push(`| ${r.join(' | ')}`);
    return out;
  }
  return [];
}
