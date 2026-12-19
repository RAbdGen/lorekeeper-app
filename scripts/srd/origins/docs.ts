import { join } from 'node:path';

import type { ParseNotes } from '../parseChapter.ts';
import { buildVocabulary } from '../parseChapter.ts';
import { buildLines, parseXml, pdfToXml, type PdfItem, type PdfLine } from '../pdfLayout.ts';
import { CACHE_DIR } from '../sources.ts';
import { squash } from '../textUtils.ts';
import type { DocLayout, Node } from './flow.ts';
import { bodyFullWidth, buildNodes, prepareLines } from './flow.ts';

export type HeadingNode = Extract<Node, { kind: 'heading' }>;
export type ParaNode = Extract<Node, { kind: 'p' }>;
export type TableNode = Extract<Node, { kind: 'table' }>;

export interface SrdDoc {
  id: string;
  layout: DocLayout;
  items: PdfItem[];
  lines: PdfLine[];
  nodes: Node[];
}

/** Reads one PDF: items, lines and nodes. `notes` collects the hyphens guessed while joining lines. */
export function loadDoc(id: string, pdfPath: string, layout: DocLayout, notes: ParseNotes): SrdDoc {
  const xml = pdfToXml(pdfPath, join(CACHE_DIR, `origins-${id}`));
  const items = parseXml(xml);
  const lines = prepareLines(buildLines(items));
  const vocab = buildVocabulary(lines);
  const nodes = buildNodes(lines, { layout, vocab, notes, fullWidth: bodyFullWidth(lines, layout) });
  return { id, layout, items, lines, nodes };
}

export const isHeading = (n: Node): n is HeadingNode => n.kind === 'heading';
export const isPara = (n: Node): n is ParaNode => n.kind === 'p';
export const isTable = (n: Node): n is TableNode => n.kind === 'table';

/** Nodes after `start` (exclusive) up to the first heading of level <= `maxLevel` (exclusive). */
export function untilHeading(nodes: readonly Node[], start: number, maxLevel: number): Node[] {
  let end = start + 1;
  while (end < nodes.length) {
    const n = nodes[end];
    if (isHeading(n) && n.level <= maxLevel) break;
    end += 1;
  }
  return nodes.slice(start + 1, end);
}

/** Splits `nodes` at each heading of exactly `level`; what comes before the first one is dropped. */
export function splitAt(nodes: readonly Node[], level: number): { heading: HeadingNode; body: Node[] }[] {
  const out: { heading: HeadingNode; body: Node[] }[] = [];
  for (const n of nodes) {
    if (isHeading(n) && n.level === level) out.push({ heading: n, body: [] });
    else if (out.length > 0) out[out.length - 1].body.push(n);
  }
  return out;
}

export function findHeading(nodes: readonly Node[], level: number, text: string | RegExp, from = 0): number {
  for (let i = from; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (isHeading(n) && n.level === level && (typeof text === 'string' ? n.text === text : text.test(n.text))) return i;
  }
  return -1;
}

/** A table that is really a sidebar box (one cell per row): it is not part of the rules text. */
export const isSidebar = (t: TableNode): boolean =>
  // 5.1: a sidebar has a title, and its continuation in the next column has no bold header; a real table has one.
  (t.sidebarTitled && (t.caption !== null || !t.lines[0].bold)) || (t.rows.length > 0 && t.rows.every((r) => r.length === 1));

export interface TextOptions {
  /** Called for every sidebar left out. */
  onSidebar?: (table: TableNode) => void;
}

/** Plain-text markup of paragraphs and tables (see `src/data/origins.ts`). */
export function textOf(nodes: readonly Node[], opts: TextOptions = {}): string {
  const out: string[] = [];
  for (const n of nodes) {
    if (n.kind === 'p') out.push(n.text);
    else if (n.kind === 'table') {
      if (isSidebar(n)) {
        opts.onSidebar?.(n);
        continue;
      }
      if (n.caption) out.push(n.caption);
      for (const r of n.rows) out.push(`| ${r.join(' | ')}`);
    }
  }
  return out.join('\n');
}

/** The text of a paragraph without its run-in lead ("Darkvision. You have…" -> "You have…"). */
export function withoutLead(p: ParaNode): string {
  if (p.lead === null) return p.text;
  return squash(p.text.replace(new RegExp(`^${escapeRe(p.lead)}\\.\\s*`), ''));
}

export function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
