import type { PdfItem } from '../pdfLayout.ts';
import type { TableNode } from '../origins/docs.ts';
import { squash, type EquipmentDoc } from './docs.ts';

/**
 * The tables of the Equipment chapter.
 *
 * The Weapons and Armor tables run across both columns of the page, which the
 * node reader (it works column by column) cuts into pieces: they are read from
 * the raw items of the page. A row is the items on one baseline, a cell is the
 * column whose title starts at or before the item.
 *
 * What the PDFs print as one item although it is two cells ("65 lb. 1,500 GP",
 * "Hache à deux mains 1d12 tranchants") is cut by the kind of the columns it
 * covers, and only when the cells in between are empty. Anything that does not
 * fit its kind makes the build fail (see `values.ts`).
 */

export type ColumnKind = 'name' | 'text' | 'damage' | 'props' | 'mastery' | 'weight' | 'cost';

const WEIGHT = String.raw`—|\d[\d½¼¾/.,]* (?:lb\.|kg|g)`;
const COST = String.raw`\d[\d ,.]* \p{L}{2}`;
const KIND_PATTERN: Record<ColumnKind, string> = {
  name: '.+?',
  text: '.+?',
  damage: String.raw`\d*d\d+ \p{L}+|\d+ \p{L}+`,
  props: '.+',
  mastery: String.raw`\p{L}+(?: \p{L}+)?`,
  weight: WEIGHT,
  cost: COST,
};

/** Cuts a text printed as one item into the cells of the columns it covers. */
export function splitMerged(text: string, kinds: readonly ColumnKind[]): string[] | null {
  const re = new RegExp(`^${kinds.map((k) => `(${KIND_PATTERN[k]})`).join(' ')}$`, 'u');
  const m = re.exec(text);
  return m ? m.slice(1) : null;
}

export interface WideRow {
  /** Italic line above the rows ("Simple Melee Weapons"), null when the table has none. */
  group: string | null;
  cells: string[];
  page: number;
}

export interface WideTable {
  header: string[];
  rows: WideRow[];
}

const FOOTER_TOP = 1100;
const SAME_LINE = 4;

const isCaptionItem = (i: PdfItem): boolean => i.font.size === 16 && /GillSans-SemiBold/.test(i.font.family) && !/^#88191f$/i.test(i.font.color);

/**
 * Reads the table whose title is `caption` (16 pt, black). `kinds` gives the kind of each column, which is also the number
 * of columns expected.
 */
export function readWideTable(doc: EquipmentDoc, caption: string, kinds: readonly ColumnKind[]): WideTable {
  const where = `${doc.id} table "${caption}"`;
  const firstPage = Math.min(...doc.chapter.map((n) => n.page));
  const found = doc.items.filter((i) => i.page >= firstPage && isCaptionItem(i) && squash(i.text) === caption);
  if (found.length !== 1) throw new Error(`${where}: title met ${found.length} times`);
  const cap = found[0];
  const page = doc.items.filter((i) => i.page === cap.page && i.top < FOOTER_TOP && i.text.trim() !== '');
  const below = page.filter((i) => i.top > cap.top + 4);
  const headerTop = Math.min(...below.filter((i) => i.bold).map((i) => i.top));
  const header = below.filter((i) => i.bold && Math.abs(i.top - headerTop) <= SAME_LINE).sort((a, b) => a.left - b.left);
  if (header.length !== kinds.length) throw new Error(`${where}: ${header.length} columns, ${kinds.length} expected`);
  const lefts = header.map((h) => h.left);
  const columnOf = (i: PdfItem): number => {
    let c = 0;
    lefts.forEach((l, k) => {
      if (l <= i.left + 14) c = k;
    });
    return c;
  };

  const body = below.filter((i) => i.top > headerTop + SAME_LINE).sort((a, b) => a.top - b.top || a.left - b.left);
  const lines: PdfItem[][] = [];
  let base = -1e9;
  for (const i of body) {
    if (lines.length === 0 || Math.abs(i.top - base) > SAME_LINE) {
      lines.push([]);
      base = i.top;
    }
    lines[lines.length - 1].push(i);
  }

  const rows: WideRow[] = [];
  let group: string | null = null;
  for (const line of lines) {
    where2: {
      doc.where.value = `${where} p.${cap.page}`;
      if (line.length === 1 && line[0].italic) {
        group = squash(line[0].text);
        break where2;
      }
      const cells: (string | null)[] = kinds.map(() => null);
      const parts: PdfItem[][] = kinds.map(() => []);
      for (const i of line) parts[columnOf(i)].push(i);
      parts.forEach((p, k) => {
        if (p.length > 0) cells[k] = squash(p.sort((a, b) => a.left - b.left).map((i) => i.text).join(' '));
      });
      if (cells[0] === null) {
        // A wrapped cell: its text goes on the row above.
        const prev = rows[rows.length - 1];
        if (!prev) throw new Error(`${where}: a line without name before any row`);
        cells.forEach((c, k) => {
          if (c !== null) prev.cells[k] = doc.joiner.join([prev.cells[k], c]);
        });
        break where2;
      }
      // Printed as one item over several columns: cut it where the cells in between are empty.
      for (let k = kinds.length - 1; k > 0; k -= 1) {
        if (cells[k] !== null) continue;
        let j = k - 1;
        while (j > 0 && cells[j] === null) j -= 1;
        let last = k;
        while (last + 1 < kinds.length && cells[last + 1] === null) last += 1;
        const text = cells[j];
        const cut = text === null ? null : splitMerged(text, kinds.slice(j, last + 1));
        if (cut === null) throw new Error(`${where} p.${cap.page}: cannot cut "${text}" into ${kinds.slice(j, last + 1).join(', ')}`);
        cut.forEach((c, n) => {
          cells[j + n] = c;
        });
        k = j;
      }
      if (cells.some((c) => c === null)) throw new Error(`${where} p.${cap.page}: row with an empty cell: ${JSON.stringify(cells)}`);
      rows.push({ group, cells: cells as string[], page: cap.page });
    }
  }
  return { header: header.map((h) => squash(h.text)), rows };
}

/** A row of a table read by the node reader, with its wrapped cells joined and the repeated header dropped. */
export function nodeRows(table: TableNode, doc: EquipmentDoc): string[][] {
  const [header, ...rest] = table.rows;
  const out: string[][] = [];
  for (const r of rest) {
    if (r.join('|') === header.join('|')) continue;
    if (r.length === 1 && out.length > 0) out[out.length - 1][0] = doc.joiner.join([out[out.length - 1][0], r[0]]);
    else out.push([...r]);
  }
  return out;
}
