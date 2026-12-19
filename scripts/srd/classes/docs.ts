import { join } from 'node:path';

import { Joiner, buildVocabulary, type ParseNotes } from '../parseChapter.ts';
import { buildLines, joinItems, parseXml, pdfToXml, type PdfItem, type PdfLine } from '../pdfLayout.ts';
import { CACHE_DIR } from '../sources.ts';
import { squash, type Vocabulary } from '../textUtils.ts';
import type { SrdDoc } from '../origins/docs.ts';
import type { DocLayout, Node } from '../origins/flow.ts';
import { bodyFullWidth, buildNodes, cleanChars, layout52, prepareLines } from '../origins/flow.ts';

/**
 * Reads the Classes and Feats chapters of a SRD 5.2.1 PDF. The shared readers
 * (`../pdfLayout.ts`, `../origins/flow.ts`) work column by column: whatever
 * spans both columns or floats over the text (the features table of a class,
 * its traits box, the sidebars) is taken out of the page first, read from the
 * raw items, and the remaining text then flows without interruption.
 */

export type Lang = 'en' | 'fr';

/** Cells of a features table (one row per level) before any interpretation. */
export interface RawLevelTable {
  page: number;
  caption: string;
  /** Column titles, left to right; the spell slot banner is left out. */
  header: string[];
  /** Title over the slot columns, empty when there is none. */
  banner: string;
  rows: { level: string; proficiency: string; features: string; cells: string[] }[];
}

/** The "Core X Traits" box: label -> text. */
export interface RawTraits {
  page: number;
  caption: string;
  entries: { label: string; text: string }[];
}

export interface RawSidebar {
  page: number;
  column: 1 | 2;
  top: number;
  /** As printed, letters only and lower-case (the small caps come out garbled). */
  titleKey: string;
  title: string;
  nodes: Node[];
}

/** "Standard Array by Class" (Character Creation): header cells and one row per class, as printed. */
export interface RawStandardArray {
  page: number;
  header: string;
  rows: { name: string; scores: string[] }[];
}

export interface ClassesDoc extends SrdDoc {
  lang: Lang;
  standardArray: RawStandardArray;
  levelTables: RawLevelTable[];
  traits: RawTraits[];
  sidebars: RawSidebar[];
  joiner: Joiner;
  vocab: Vocabulary;
  /** Letters and digits printed on the pages of the chapters, see `readLetters`. */
  rawLetters: number;
  /** Things the reader could not place. */
  problems: string[];
}

const COLUMN_SPLIT = 445;
const FOOTER_TOP = 1100;
/** As in `../pdfLayout.ts`: what is above is the running header. */
const HEADER_TOP = 30;
const columnOf = (i: PdfItem): 1 | 2 => (i.left < COLUMN_SPLIT ? 1 : 2);
const isRed = (i: PdfItem): boolean => /^#88191f$/i.test(i.font.color);
const isGill = (i: PdfItem): boolean => /GillSans/.test(i.font.family) && !isRed(i);
const isCaption = (i: PdfItem): boolean => i.font.size === 16 && /GillSans-SemiBold/.test(i.font.family) && !isRed(i);
const isCell = (i: PdfItem): boolean => isGill(i) && i.font.size <= 14;
/** Title of a sidebar: small caps printed as two font sizes. */
const isSidebarTitle = (i: PdfItem): boolean => isGill(i) && i.bold && (i.font.size === 17 || i.font.size === 12);
const isHeaderCell = (i: PdfItem): boolean => isCell(i) && i.bold;
const center = (i: PdfItem): number => i.left + i.width / 2;
const byPosition = (a: PdfItem, b: PdfItem): number => a.top - b.top || a.left - b.left;

/** Joins "1" + superscript "er" + " niveau" of a bold run-in lead, which the reader would otherwise cut after "1". */
export function mergeBoldSuperscripts(items: readonly PdfItem[]): PdfItem[] {
  const out: PdfItem[] = [];
  for (let k = 0; k < items.length; k += 1) {
    const prev = out[out.length - 1];
    const i = items[k];
    const next = items[k + 1];
    const follows = (a: PdfItem, b: PdfItem) => a.page === b.page && Math.abs(a.top - b.top) <= 4 && Math.abs(b.left - a.left - a.width) <= 3;
    if (prev && next && prev.boldLead !== null && i.bold && next.boldLead !== null && /^(er|e)$/.test(i.text) && follows(prev, i) && follows(i, next)) {
      out[out.length - 1] = {
        ...prev,
        width: next.left + next.width - prev.left,
        boldLead: `${prev.boldLead}${i.text}${/^\s/.test(next.text) ? ' ' : ''}${next.boldLead}`,
        text: `${prev.text}${i.text}${next.text}`,
      };
      k += 1;
    } else out.push(i);
  }
  return out;
}

/** A table title on two lines is one title. */
function mergeCaptions(page: readonly PdfItem[]): PdfItem[] {
  const out: PdfItem[] = [];
  for (const i of page) {
    const prev = out[out.length - 1];
    if (prev && isCaption(prev) && isCaption(i) && columnOf(prev) === columnOf(i) && i.top > prev.top && i.top - prev.top < 24) {
      out[out.length - 1] = { ...prev, text: squash(`${prev.text} ${i.text}`), top: i.top };
    } else out.push(i);
  }
  return out;
}

/** Lines of cells (items on the same baseline), joined into one text with the line-end hyphens resolved. */
function cellText(items: readonly PdfItem[], joiner: Joiner): string {
  const rows: PdfItem[][] = [];
  for (const it of [...items].sort(byPosition)) {
    const r = rows[rows.length - 1];
    if (r && Math.abs(it.top - r[0].top) <= 4) r.push(it);
    else rows.push([it]);
  }
  return joiner.join(rows.map((r) => squash(cleanChars(joinItems([...r].sort((a, b) => a.left - b.left))))));
}

/** "maîtrise Aptitudes de classe" (French Cleric): two column titles printed as one run of text. */
function splitHeaderCell(i: PdfItem): PdfItem[] {
  const m = /^(.+) (Class Features|Aptitudes de classe)$/.exec(i.text.trim());
  if (!m) return [i];
  const cut = Math.round((i.width * (m[1].length + 1)) / i.text.trim().length);
  return [
    { ...i, text: m[1], width: cut - 4 },
    { ...i, text: m[2], left: i.left + cut, width: i.width - cut },
  ];
}

/** Titles of the columns: items of the header that overlap horizontally (by half of the shorter one) belong to the same one. */
function headerColumns(items: readonly PdfItem[], joiner: Joiner): { text: string; left: number; right: number }[] {
  const groups: PdfItem[][] = [];
  for (const i of [...items].sort((a, b) => a.left - b.left)) {
    const g = groups.find((x) => x.some((o) => Math.min(i.left + i.width, o.left + o.width) - Math.max(i.left, o.left) >= Math.min(i.width, o.width) / 2));
    if (g) g.push(i);
    else groups.push([i]);
  }
  return groups
    .map((g) => ({ text: cellText(g, joiner), left: Math.min(...g.map((i) => i.left)), right: Math.max(...g.map((i) => i.left + i.width)) }))
    .sort((a, b) => a.left - b.left);
}

const BANNER = /^—+(Spell Slots per Spell Level|Emplacements par niveau de sort)—+$/;
/** One value of a features table: "—", "2", "+3", "d8", "3d6", "+10 ft.", "+4,50 m". */
const VALUE = /—|\+\d+(?:,\d+)? (?:ft\.|m(?!\p{L}))|\d*[dD]\d+|\+?\d+/gu;

/**
 * A features table runs across both columns. Its rows start with the level; the text of the "Class Features"
 * column may wrap; everything on its right is a list of short values, one per column, whose position is
 * checked against the column titles.
 */
function readLevelTable(page: readonly PdfItem[], caption: PdfItem, joiner: Joiner, problems: string[]): { table: RawLevelTable; used: Set<PdfItem> } {
  const name = squash(caption.text);
  const where = `table "${name}" p.${caption.page}`;
  const below = page.filter((i) => i !== caption && i.top > caption.top && i.top < FOOTER_TOP && i.text.trim() !== '');
  const firstLevel = below.filter((i) => isCell(i) && !i.bold && i.left < 150 && i.text.trim() === '1').sort(byPosition)[0];
  if (!firstLevel) throw new Error(`${where}: no row for level 1`);
  const header = below.filter((i) => isHeaderCell(i) && i.top < firstLevel.top - 4);
  const columns = headerColumns(header.filter((i) => !BANNER.test(squash(cleanChars(i.text)))).flatMap(splitHeaderCell), joiner);
  const [levelCol, profCol, featCol, ...valueCols] = columns;
  const levels = below
    .filter((i) => isCell(i) && !i.bold && /^\d+$/.test(i.text.trim()) && center(i) > levelCol.left - 4 && center(i) < levelCol.right + 4 && i.top >= firstLevel.top)
    .sort(byPosition);
  const used = new Set<PdfItem>([caption, ...header]);
  const rows: RawLevelTable['rows'] = [];
  const featuresRight = valueCols.length > 0 ? valueCols[0].left : Infinity;
  levels.slice(0, 20).forEach((lv, k) => {
    const to = k + 1 < Math.min(levels.length, 20) ? levels[k + 1].top - 4 : lv.top + 45;
    const inRow = below.filter((i) => isCell(i) && !i.bold && i.top >= lv.top - 4 && i.top < to);
    for (const i of inRow) used.add(i);
    const prof = inRow.filter((i) => center(i) > profCol.left - 4 && center(i) < profCol.right + 4);
    const isFeature = (i: PdfItem) => i.left >= featCol.left - 8 && i.left < featuresRight - 12;
    const feats = inRow.filter((i) => isFeature(i) && !prof.includes(i));
    const values = inRow.filter((i) => i !== lv && !prof.includes(i) && !feats.includes(i)).sort((a, b) => a.left - b.left);
    const text = squash(cleanChars(values.map((v) => v.text).join(' ')));
    const cells = text.match(VALUE) ?? [];
    const rest = squash(text.replace(VALUE, ''));
    if (rest !== '') problems.push(`${where}: level ${lv.text.trim()}: "${rest}" is no value of a column`);
    if (values.some((v) => Math.abs(v.top - lv.top) > 4)) problems.push(`${where}: level ${lv.text.trim()}: a value is not on the line of its level`);
    // Values printed on their own must be under the title of their column.
    let n = 0;
    for (const v of values) {
      const count = (squash(cleanChars(v.text)).match(VALUE) ?? []).length;
      const col = valueCols[n];
      if (count === 1 && (!col || center(v) < col.left - 10 || center(v) > col.right + 10)) problems.push(`${where}: level ${lv.text.trim()}: "${v.text.trim()}" is not under "${col?.text}"`);
      n += count;
    }
    rows.push({ level: lv.text.trim(), proficiency: cellText(prof, joiner), features: cellText(feats, joiner), cells });
  });
  const banner = header.map((i) => squash(cleanChars(i.text))).find((t) => BANNER.test(t)) ?? '';
  return { table: { page: caption.page, caption: name, header: columns.map((c) => c.text), banner, rows }, used };
}

/** The traits box: bold labels on the left (one or two lines each), their text on the right. */
function readTraits(page: readonly PdfItem[], caption: PdfItem, labels: readonly string[], joiner: Joiner): { traits: RawTraits; used: Set<PdfItem> } {
  const column = columnOf(caption);
  const below = page.filter((i) => columnOf(i) === column && i.top > caption.top && i.top < FOOTER_TOP && i.text.trim() !== '').sort(byPosition);
  const stop = below.find((i) => isCaption(i) || !isCell(i))?.top ?? FOOTER_TOP;
  const box = below.filter((i) => i.top < stop - 4 && isCell(i));
  const isLabel = (i: PdfItem) => i.bold && i.left < (column === 1 ? 95 : 470) + 60;
  const labelItems = box.filter(isLabel);
  const starts: { label: string; top: number }[] = [];
  // A label may take two lines: its first one is kept until the whole is a known label.
  let label = '';
  let top = 0;
  for (const i of labelItems) {
    if (label === '') top = i.top;
    label = squash(`${label} ${i.text}`);
    if (labels.includes(label)) {
      starts.push({ label, top });
      label = '';
    }
  }
  if (label !== '') throw new Error(`traits box "${squash(caption.text)}": label not understood: "${label}"`);
  const values = box.filter((i) => !isLabel(i));
  const entries = starts.map((s, k) => {
    const to = k + 1 < starts.length ? starts[k + 1].top - 4 : Infinity;
    return { label: s.label, text: cellText(values.filter((v) => v.top >= s.top - 4 && v.top < to), joiner) };
  });
  return { traits: { page: caption.page, caption: squash(caption.text), entries }, used: new Set([caption, ...box]) };
}

/**
 * The table sits in the Character Creation chapter, in one column, as cells of the table font: a bold title row,
 * then one row per class (its name, six scores). Reading stops at the first item that is not a cell.
 */
function readStandardArray(all: readonly PdfItem[], lang: Lang): RawStandardArray {
  const title = lang === 'en' ? 'Standard Array by Class' : 'Valeurs standard par classe';
  const caption = all.filter((i) => isCaption(i) && squash(i.text) === title);
  if (caption.length !== 1) throw new Error(`${lang}52: ${caption.length} titles "${title}", 1 expected`);
  const [c] = caption;
  const below = all.filter((i) => i.page === c.page && columnOf(i) === columnOf(c) && i.top > c.top && i.text.trim() !== '').sort(byPosition);
  const cells = below.slice(0, Math.max(0, below.findIndex((i) => !isCell(i))));
  const rows: PdfItem[][] = [];
  for (const i of cells) {
    const r = rows[rows.length - 1];
    if (r && Math.abs(i.top - r[0].top) <= 4) r.push(i);
    else rows.push([i]);
  }
  const [head, ...body] = rows;
  const words = (r: PdfItem[]) => squash([...r].sort((a, b) => a.left - b.left).map((i) => i.text).join(' ')).split(' ');
  return { page: c.page, header: words(head).join(' '), rows: body.map((r) => ({ name: words(r)[0], scores: words(r).slice(1) })) };
}

/** Labels of the traits box, in the order of the box ("Tool Proficiencies" is missing for most classes). */
export const TRAIT_LABELS = {
  primary: { en: 'Primary Ability', fr: 'Caractéristique principale' },
  hitDie: { en: 'Hit Point Die', fr: 'Dé de vie' },
  saves: { en: 'Saving Throw Proficiencies', fr: 'Maîtrise des jets de sauvegarde' },
  skills: { en: 'Skill Proficiencies', fr: 'Maîtrises de compétence' },
  weapons: { en: 'Weapon Proficiencies', fr: 'Maîtrises d’arme' },
  tools: { en: 'Tool Proficiencies', fr: 'Maîtrises d’outils' },
  armor: { en: 'Armor Training', fr: 'Formation aux armures' },
  equipment: { en: 'Starting Equipment', fr: 'Équipement de départ' },
} as const;

/** A sidebar: a small-caps title (two font sizes), then text in the table font, indented by 14 px. */
function takeSidebar(page: readonly PdfItem[], title: PdfItem): { items: PdfItem[]; titleItems: PdfItem[] } {
  const column = columnOf(title);
  const left = column === 1 ? 95 : 470;
  const inColumn = page.filter((i) => columnOf(i) === column && i.top < FOOTER_TOP && i.text.trim() !== '').sort(byPosition);
  const titleItems = inColumn.filter((i) => Math.abs(i.top - title.top) <= 12 && isSidebarTitle(i));
  const body: PdfItem[] = [];
  let top = Math.max(...titleItems.map((i) => i.top));
  for (const i of inColumn.filter((x) => x.top > top + 4)) {
    if (!isCell(i) || i.left < left + 10 || i.top - top > 34) break;
    body.push(i);
    top = i.top;
  }
  return { items: body, titleItems };
}

export const letters = (text: string): string => text.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase();

function sidebarLayout(lang: Lang): DocLayout {
  const base = layout52(lang);
  return { ...base, colLeft: { 1: base.colLeft[1] + 14, 2: base.colLeft[2] + 14 }, headingLevel: () => 0, isCaption: () => false, isTableLine: () => false };
}

/** Loads the pages between two chapter titles (level-1 headings). `classNames` as used in the captions ("Barbarian", "du Barbare"). */
export function loadClassesDoc(lang: Lang, pdfPath: string, notes: ParseNotes): ClassesDoc {
  const id = `${lang}52`;
  const layout = layout52(lang);
  const all = parseXml(pdfToXml(pdfPath, join(CACHE_DIR, `classes-${lang}`)));
  const allLines = prepareLines(buildLines(all));
  const vocab: Vocabulary = buildVocabulary(allLines);
  const chapter = (title: string): PdfLine => {
    const l = allLines.find((x, k) => layout.headingLevel(x) === 1 && (x.text === title || `${x.text} ${allLines[k + 1]?.text}` === title));
    if (!l) throw new Error(`${id}: chapter "${title}" not found`);
    return l;
  };
  const from = chapter('Classes').page;
  const to = chapter(lang === 'en' ? 'Equipment' : 'Équipement').page;
  const origins = chapter(lang === 'en' ? 'Character Origins' : 'Origines des personnages').page;
  const problems: string[] = [];
  let where = id;
  const joiner = new Joiner(vocab, notes, () => where);
  const levelTables: RawLevelTable[] = [];
  const traits: RawTraits[] = [];
  const sidebars: RawSidebar[] = [];
  const tableCaption = lang === 'en' ? /^(\p{Lu}\p{L}+) Features$/u : /^Aptitudes (?:du |de l’)(\p{Lu}\p{L}+)$/u;
  const traitsCaption = lang === 'en' ? /^Core \p{Lu}\p{L}+ Traits$/u : /^Traits de base (?:du |de l’)\p{Lu}\p{L}+$/u;
  const labels = Object.values(TRAIT_LABELS).map((l) => l[lang]);
  const kept: PdfItem[] = [];
  for (let p = from; p <= to; p += 1) {
    where = `${id} p.${p}`;
    let page = all.filter((i) => i.page === p);
    if (p < origins) {
      const drop = (used: Set<PdfItem>) => {
        page = page.filter((i) => !used.has(i));
      };
      for (const c of page.filter((i) => isCaption(i) && tableCaption.test(squash(i.text)))) {
        const r = readLevelTable(page, c, joiner, problems);
        levelTables.push(r.table);
        drop(r.used);
      }
      for (const c of page.filter((i) => isCaption(i) && traitsCaption.test(squash(i.text)))) {
        const r = readTraits(page, c, labels, joiner);
        traits.push(r.traits);
        drop(r.used);
      }
      for (;;) {
        const t = page.find((i) => isSidebarTitle(i) && i.top < FOOTER_TOP && i.text.trim() !== '');
        if (!t) break;
        const { items, titleItems } = takeSidebar(page, t);
        const layoutSb = sidebarLayout(lang);
        const lines = prepareLines(buildLines(items));
        const title = squash([...titleItems].sort((a, b) => a.left - b.left).map((i) => i.text).join(''));
        sidebars.push({
          page: p,
          column: columnOf(t),
          top: t.top,
          title,
          titleKey: letters(title),
          nodes: buildNodes(lines, { layout: layoutSb, vocab, notes, fullWidth: 0 }),
        });
        drop(new Set([...items, ...titleItems, t]));
      }
    }
    kept.push(...mergeCaptions(page));
  }
  const items = mergeBoldSuperscripts(kept);
  const lines = prepareLines(buildLines(items));
  where = id;
  const nodes = repairNodes(buildNodes(lines, { layout, vocab, notes, fullWidth: bodyFullWidth(lines, layout) }), joiner);
  const raw = all.filter((i) => i.page >= from && i.page <= to && i.top >= HEADER_TOP && i.top < FOOTER_TOP);
  return { id, lang, standardArray: readStandardArray(all, lang), layout, items, lines, nodes, levelTables, traits, sidebars, joiner, vocab, rawLetters: letterCount(raw.map((i) => i.text)), problems };
}

const letterCount = (texts: readonly string[]): number => texts.reduce((n, t) => n + (t.match(/[\p{L}\p{N}]/gu) ?? []).length, 0);

/** Letters and digits the reader gives back: with `rawLetters`, proves that no text was lost or read twice. */
export function readLetters(doc: ClassesDoc): number {
  const nodeTexts = (nodes: readonly Node[]): string[] => nodes.flatMap((n) => (n.kind === 'table' ? [n.caption ?? '', ...n.rows.flat()] : [n.text]));
  return letterCount([
    ...nodeTexts(doc.nodes),
    ...doc.sidebars.flatMap((s) => [s.title, ...nodeTexts(s.nodes)]),
    ...doc.traits.flatMap((t) => [t.caption, ...t.entries.flatMap((e) => [e.label, e.text])]),
    ...doc.levelTables.flatMap((t) => [t.caption, t.banner, ...t.header, ...t.rows.flatMap((r) => [r.level, r.proficiency, r.features, ...r.cells])]),
  ]);
}

const isPara = (n: Node | undefined): n is Extract<Node, { kind: 'p' }> => n?.kind === 'p';

/** Breaks that the shared reader puts in the middle of a paragraph or of a title row. */
export function repairNodes(nodes: readonly Node[], joiner: Joiner): Node[] {
  const out: Node[] = [];
  for (const n of nodes) {
    const prev = out[out.length - 1];
    if (isPara(n) && isPara(prev)) {
      // A run-in heading that fills two lines ("Conversion d’emplacements de sort en points de" / "Sorcellerie.").
      if (n.lead !== null && prev.lead === null && !prev.bullet && !prev.italic && !/[.!?:;»”)]$/.test(prev.text) && prev.text.split(' ').length <= 8) {
        out[out.length - 1] = { ...n, text: joiner.join([prev.text, n.text]), lead: joiner.join([prev.text, n.lead]), page: prev.page };
        continue;
      }
      // A column that ends after a semicolon.
      if (n.lead === null && !n.bullet && /^\p{Ll}/u.test(n.text) && !/[.!?]$/.test(prev.text)) {
        out[out.length - 1] = { ...prev, text: joiner.join([prev.text, n.text]) };
        continue;
      }
    }
    out.push(n.kind === 'table' ? rebuildTable(n, joiner) : n);
  }
  return out;
}

/** Tables whose title row takes several lines: titles and cells are placed by position, when every cell is an item. */
function rebuildTable(table: Extract<Node, { kind: 'table' }>, joiner: Joiner): Node {
  const header = table.lines.filter((l) => l.bold).flatMap((l) => l.items);
  const body = table.lines.filter((l) => !l.bold);
  if (table.lines.filter((l) => l.bold).length < 2 || body.length === 0) return table;
  const columns = headerColumns(header, joiner);
  const rows = body.map((l) => columns.map((c) => cellText(l.items.filter((i) => center(i) > c.left - 12 && center(i) < c.right + 12), joiner)));
  if (body.some((l, k) => l.items.length !== columns.length || rows[k].some((c) => c === ''))) return table;
  return { ...table, rows: [columns.map((c) => c.text), ...rows] };
}
