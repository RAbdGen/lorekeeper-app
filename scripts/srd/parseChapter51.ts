import type { SrdClassId } from '../../src/rules/classes.ts';
import type { PdfItem, PdfLine } from './pdfLayout.ts';
import {
  EN_CLASSES,
  EN_SCHOOLS,
  FR_CLASSES,
  FR_SCHOOLS,
  Joiner,
  parseComponents,
  type ParseNotes,
  type ParsedSpell,
  type SchoolCode,
} from './parseChapter.ts';
import { buildVocabulary } from './parseChapter.ts';
import { foldKey, squash, ucfirst, type Vocabulary } from './textUtils.ts';

/**
 * Parser of the SRD 5.1 PDFs (English `SRD_CC_v5.1.pdf`, French `SRD_CC_v5.1_FR.pdf`).
 *
 * The 5.1 layout is not the 5.2.1 one (see `parseChapter.ts`), so it has its own
 * parser, which produces the same `ParsedSpell` and the same description markup
 * (paragraphs separated by "\n", "• " list items, "| " table rows):
 * - the subtitle has no class list ("2nd-level evocation", "Évocation du 2e niveau"),
 *   the classes come from the "Spell Lists" chapter, which is parsed too;
 * - the ritual flag is in the subtitle ("(ritual)", "(rituel)"), not in the casting time;
 * - titles are the coloured 18 pt lines, labels and their values are on one bold-led line;
 * - the first line of a paragraph starts with two or more spaces in the PDF text, which is
 *   how paragraph breaks are found (the English layout does not indent them);
 * - cantrip scaling is an ordinary paragraph of the description (no run-in heading);
 * - tables are set in Calibri, with a bold header, and may wrap inside a cell;
 * - every hyphen of the English PDF carries three stray characters (soft hyphen, U+2010, U+2011).
 */

export interface Layout51 {
  code: 'en' | 'fr';
  listsTitle: string;
  chapterTitle: string;
  /** Accepted spellings of the four header labels, in header order. */
  labels: [string[], string[], string[], string[]];
  /** Run-in headings of the higher-level paragraph (without the final dot). */
  higherLabels: string[];
  concentrationPrefix: RegExp;
  /** Separator of two table cells inside one PDF fragment. */
  cellGap: RegExp;
  /** Compounds whose hyphen is real but that the document's vocabulary cannot prove (found by reviewing the guesses of the build report). */
  keepHyphens: string[];
  /** Class named by a list heading ("Bard Spells", "Sorts de barde"), or null. */
  classHeading(text: string): SrdClassId | null;
  parseSubtitle(text: string): { level: number; school: SchoolCode; ritual: boolean } | null;
}

export const EN51: Layout51 = {
  code: 'en',
  listsTitle: 'Spell Lists',
  chapterTitle: 'Spell Descriptions',
  labels: [['Casting Time:'], ['Range:'], ['Components:', 'Component:'], ['Duration:']],
  higherLabels: ['At Higher Levels'],
  concentrationPrefix: /^concentration,?\s+/i,
  cellGap: /\s{4,}/,
  keepHyphens: ['mud-filled', 'white-hot'],
  classHeading(text) {
    const m = /^(\p{L}+) Spells$/u.exec(text);
    return (m && EN_CLASSES[m[1].toLowerCase()]) || null;
  },
  parseSubtitle(text) {
    let m = /^(\d)(?:st|nd|rd|th)-level (\p{L}+)(?: \((ritual)\))?$/u.exec(text);
    if (m) {
      const school = EN_SCHOOLS[m[2].toLowerCase()];
      return school ? { level: Number(m[1]), school, ritual: m[3] !== undefined } : null;
    }
    m = /^(\p{L}+) cantrip$/u.exec(text);
    if (m) {
      const school = EN_SCHOOLS[m[1].toLowerCase()];
      return school ? { level: 0, school, ritual: false } : null;
    }
    return null;
  },
};

export const FR51: Layout51 = {
  code: 'fr',
  listsTitle: 'Listes de sorts',
  chapterTitle: 'Description des sorts',
  labels: [['Temps d’incantation :'], ['Portée :'], ['Composantes :', 'Composante :'], ['Durée :']],
  higherLabels: ['À plus haut niveau'],
  concentrationPrefix: /^concentration,?\s+/i,
  cellGap: /\s{2,}/,
  keepHyphens: ['d’outre-monde', 'épaule-nous'],
  classHeading(text) {
    const m = /^Sorts d(?:e |’)(\p{L}+)$/u.exec(text);
    return (m && FR_CLASSES[m[1].toLowerCase()]) || null;
  },
  parseSubtitle(text) {
    let m = /^(\p{L}+) du (\d)(?:er|e) niveau(?: \((rituel)\))?$/u.exec(text);
    if (m) {
      const school = FR_SCHOOLS[m[1].toLowerCase()];
      return school ? { level: Number(m[2]), school, ritual: m[3] !== undefined } : null;
    }
    m = /^Sort mineur d(?:e |’)(\p{L}+)$/u.exec(text);
    if (m) {
      const school = FR_SCHOOLS[m[1].toLowerCase()];
      return school ? { level: 0, school, ritual: false } : null;
    }
    return null;
  },
};

/** Soft hyphen, hyphen and non-breaking hyphen that follow every hyphen of the English PDF. */
const STRAY_HYPHEN_CHARS = /[­‐‑]/g;

/** Removes the stray characters after hyphens, in the line text and in its items. */
export function cleanLines(lines: readonly PdfLine[]): PdfLine[] {
  const fix = (text: string): string => text.replace(STRAY_HYPHEN_CHARS, '');
  return lines.map((l) => {
    const items: PdfItem[] = l.items.map((i) => ({
      ...i,
      text: fix(i.text),
      boldLead: i.boldLead === null ? null : squash(fix(i.boldLead)),
    }));
    return { ...l, items, text: fix(l.text) };
  });
}

const HEADING_COLOR = (l: PdfLine): boolean => l.font.color !== '#000000';
const isTitleLine = (l: PdfLine): boolean => l.font.size === 18 && HEADING_COLOR(l) && !/Symbol/.test(l.font.family);
const isSubtitleLine = (l: PdfLine): boolean => l.italic && !l.bold && l.font.size === 15 && /Cambria/.test(l.font.family);
const isTableLine = (l: PdfLine): boolean => /Calibri/.test(l.font.family) && l.font.color === '#000000' && l.font.size <= 18;
const COL_LEFT = { 1: 86, 2: 493 } as const;
const offset = (l: PdfLine): number => l.left - COL_LEFT[l.column];

/** Lines of a chapter: from its title to the next big (27 pt) heading. */
function chapter(all: readonly PdfLine[], title: string): PdfLine[] {
  const start = all.findIndex((l) => l.font.size === 27 && l.text === title);
  if (start < 0) throw new Error(`Chapter "${title}" not found`);
  let end = all.findIndex((l, i) => i > start && l.font.size >= 27);
  if (end < 0) end = all.length;
  return all.slice(start + 1, end);
}

/** Vocabulary of the spell chapter (decides soft against real hyphens at line ends), plus the layout's known compounds. */
export function vocabularyOf(all: readonly PdfLine[], layout: Layout51): Vocabulary {
  const vocab = buildVocabulary(chapter(all, layout.chapterTitle));
  for (const word of layout.keepHyphens) vocab.add(word);
  return vocab;
}

export function spellChapterLines(all: readonly PdfLine[], layout: Layout51): PdfLine[] {
  return chapter(all, layout.chapterTitle);
}

/**
 * Class lists of the "Spell Lists" chapter: folded spell name -> classes.
 * Names that wrap would show up as unknown names when the lists are matched to the spell titles.
 */
export function parseSpellLists(all: readonly PdfLine[], layout: Layout51): Map<string, Set<SrdClassId>> {
  const lists = new Map<string, Set<SrdClassId>>();
  let current: SrdClassId | null = null;
  for (const l of chapter(all, layout.listsTitle)) {
    if (l.font.size === 21) {
      current = layout.classHeading(l.text);
      if (current === null) throw new Error(`Spell list heading not understood: "${l.text}"`);
    } else if (l.font.size === 18 && HEADING_COLOR(l)) {
      // "1st Level", "Cantrips (0 Level)": the level is read from the spell itself.
    } else if (current !== null && /Cambria/.test(l.font.family)) {
      const key = foldKey(l.text);
      const set = lists.get(key) ?? new Set<SrdClassId>();
      set.add(current);
      lists.set(key, set);
    }
  }
  return lists;
}

interface Block {
  title: string;
  page: number;
  subtitle: string;
  lines: PdfLine[];
}

function splitBlocks(lines: readonly PdfLine[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!isTitleLine(lines[i])) {
      i += 1;
      continue;
    }
    const first = i;
    while (i < lines.length && isTitleLine(lines[i])) i += 1;
    const subtitleStart = i;
    while (i < lines.length && isSubtitleLine(lines[i])) i += 1;
    const bodyStart = i;
    while (i < lines.length && !isTitleLine(lines[i])) i += 1;
    blocks.push({
      title: lines
        .slice(first, subtitleStart)
        .map((l) => l.text)
        .join(' '),
      page: lines[first].page,
      subtitle: lines
        .slice(subtitleStart, bodyStart)
        .map((l) => l.text)
        .join(' '),
      lines: lines.slice(bodyStart, i),
    });
  }
  return blocks;
}

interface Cell {
  text: string;
  left: number;
}

/**
 * Splits a table line into cells. Inside one PDF fragment the cells are separated by one more space
 * than the words are (`cellGap`: 4+ spaces in English, 2+ in French); between fragments, by a wide gap.
 * A cell's `left` is exact for the first cell of a fragment and estimated from the character position otherwise.
 */
function splitCells(items: readonly PdfItem[], cellGap: RegExp): Cell[] {
  const cells: { raw: string; left: number }[] = [];
  let prevEnd = -1e9;
  for (const item of items) {
    const parts = item.text.split(new RegExp(`(${cellGap.source})`));
    let at = 0;
    let first = true;
    for (let k = 0; k < parts.length; k += 2) {
      const part = parts[k];
      const gapAfter = parts[k + 1] ?? '';
      const left = item.left + (at / Math.max(1, item.text.length)) * item.width;
      at += part.length + gapAfter.length;
      if (part.trim() === '') continue;
      if (first && cells.length > 0 && item.left - prevEnd <= 12) cells[cells.length - 1].raw += part;
      else cells.push({ raw: part, left });
      first = false;
    }
    prevEnd = item.left + item.width;
  }
  return cells.map((c) => ({ text: squash(c.raw), left: c.left }));
}

const KEY = /^(\d+d\d+|\d+(?:\s?[–-]\s?\d+)?)\s+(.*)$/;

const nearest = (cells: readonly Cell[], left: number): number => {
  let best = 0;
  cells.forEach((c, k) => {
    if (Math.abs(c.left - left) < Math.abs(cells[best].left - left)) best = k;
  });
  return best;
};

type Piece = { kind: 'p'; text: string; runIn: boolean } | { kind: 'row'; text: string };

/** Splits the body lines of a block into paragraphs, bullet items and table rows. */
function buildPieces(body: readonly PdfLine[], joiner: Joiner, cellGap: RegExp): Piece[] {
  const pieces: Piece[] = [];
  let para: { lines: string[]; runIn: boolean; bullet: boolean } | null = null;
  let header: PdfLine[] = [];
  let columns = 0;
  let row: Cell[] | null = null;
  let inTable = false;

  const flushPara = () => {
    if (para) pieces.push({ kind: 'p', text: joiner.join(para.lines), runIn: para.runIn });
    para = null;
  };
  const flushRow = () => {
    if (row) pieces.push({ kind: 'row', text: `| ${row.map((c) => c.text).join(' | ')}` });
    row = null;
  };
  /** Header lines (bold): the line with most cells is the base, the others (centred group titles) are merged into the nearest cell. */
  const flushHeader = () => {
    if (header.length === 0) return;
    const parsed = header.map((l) => ({ l, cells: splitCells(l.items, cellGap) }));
    const base = parsed.reduce((best, p) => (p.cells.length >= best.cells.length ? p : best), parsed[0]);
    const texts = base.cells.map((c) => [c.text]);
    for (const p of parsed) {
      if (p === base) continue;
      for (const c of p.cells) {
        const k = nearest(base.cells, c.left);
        if (p.l.top < base.l.top) texts[k].unshift(c.text);
        else texts[k].push(c.text);
      }
    }
    let cells = texts.map((t) => squash(t.join(' ')));
    if (cells.length === 1) {
      const m = KEY.exec(cells[0]);
      if (m) cells = [m[1], m[2]];
    }
    pieces.push({ kind: 'row', text: `| ${cells.join(' | ')}` });
    columns = cells.length;
    header = [];
  };
  const endTable = () => {
    flushHeader();
    flushRow();
    inTable = false;
    columns = 0;
  };

  for (const l of body) {
    if (isTableLine(l)) {
      flushPara();
      // A 18 pt bold black line is the caption of a table ("Precipitation"): a paragraph of its own.
      if (l.font.size === 18) {
        endTable();
        pieces.push({ kind: 'p', text: l.text, runIn: false });
        continue;
      }
      inTable = true;
      if (l.bold) {
        // A bold line after rows starts the next table (Scrying has two).
        if (row !== null) endTable();
        inTable = true;
        header.push(l);
        continue;
      }
      flushHeader();
      let cells = splitCells(l.items, cellGap);
      if (row !== null && cells.length < Math.max(columns, 2)) {
        const numberedRow = cells.length === 1 && KEY.test(cells[0].text) && cells[0].left - row[0].left < 20;
        if (!numberedRow) {
          // Wrapped cell: goes to the cell below which it sits.
          for (const c of cells) {
            const k = nearest(row, c.left);
            row[k] = { ...row[k], text: joiner.join([row[k].text, c.text]) };
          }
          continue;
        }
      }
      if (cells.length === 1 && columns >= 2) {
        const m = KEY.exec(cells[0].text);
        if (m) cells = [{ text: m[1], left: cells[0].left }, { text: m[2], left: cells[0].left + 40 }];
      }
      flushRow();
      row = cells;
      continue;
    }
    if (inTable) endTable();

    const first = l.items[0];
    // The dot of a run-in heading is sometimes set in the regular font right after the bold run ("At Higher Levels" + ". When...").
    const lead = first.boldLead;
    const runIn = lead !== null && lead !== '' && (lead.endsWith('.') || l.text.startsWith(`${lead}.`));
    const bullet = l.text.startsWith('•');
    const inBullet = para?.bullet === true;
    // First line of a paragraph: two or more leading spaces in the PDF text, or (when the spaces are an
    // item of their own) a first item pushed to the right.
    const marked = /^\s{2,}/.test(first.text) || offset(l) >= 8;
    if (para === null || runIn || bullet || (inBullet ? offset(l) < 8 : marked)) {
      flushPara();
      para = { lines: [l.text], runIn, bullet };
    } else para.lines.push(l.text);
  }
  flushPara();
  endTable();
  return pieces;
}

/** Parses the "Spell Descriptions" chapter; `lists` gives the classes of each spell (by folded title). */
export function parseChapter51(
  all: readonly PdfLine[],
  layout: Layout51,
  vocab: Vocabulary,
  notes: ParseNotes,
  lists: ReadonlyMap<string, ReadonlySet<SrdClassId>>,
): ParsedSpell[] {
  const spells: ParsedSpell[] = [];
  for (const block of splitBlocks(spellChapterLines(all, layout))) {
    const where = `${layout.code} p.${block.page} "${block.title}"`;
    const joiner = new Joiner(vocab, notes, () => where);
    const sub = layout.parseSubtitle(squash(block.subtitle));
    if (!sub) {
      notes.warnings.push(`${where}: subtitle not understood: "${block.subtitle}"`);
      continue;
    }
    const title = squash(block.title);
    const classes = [...(lists.get(foldKey(title)) ?? [])].sort();

    // Header: four labelled values on bold-led lines, each possibly wrapped on indented lines.
    const values: string[][] = [];
    let k = 0;
    for (; k < block.lines.length; k += 1) {
      const l = block.lines[k];
      const labelIndex = l.bold ? layout.labels.findIndex((alts) => alts.some((label) => l.text.startsWith(label))) : -1;
      if (labelIndex >= 0) {
        if (labelIndex !== values.length) notes.warnings.push(`${where}: label order`);
        const label = layout.labels[labelIndex].find((alt) => l.text.startsWith(alt)) ?? '';
        values.push([l.text.slice(label.length)]);
      } else if (
        values.length > 0 &&
        !l.bold &&
        !isTableLine(l) &&
        // The first three values may wrap onto a line at the margin (Counterspell); the last one only onto an indented line.
        (values.length < 4 || offset(l) >= 8)
      ) {
        values[values.length - 1].push(l.text);
      } else break;
    }
    if (values.length !== 4) {
      notes.warnings.push(`${where}: ${values.length} header values`);
      continue;
    }
    const [castingRaw, rangeRaw, componentsRaw, durationRaw] = values.map((v) => joiner.join(v));
    const concentration = layout.concentrationPrefix.test(durationRaw);
    const comps = parseComponents(componentsRaw.replace(/^[VSM,\s]+/, (head) => head.replace(/\s+,/g, ',')), where, notes); // "V, S , M" in Heroes’ Feast

    const pieces = buildPieces(block.lines.slice(k), joiner, layout.cellGap);
    const isHigher = (p: Piece): boolean =>
      p.kind === 'p' && p.runIn && layout.higherLabels.some((label) => p.text.startsWith(`${label}.`));
    const higherIndex = pieces.findIndex(isHigher);
    if (pieces.filter(isHigher).length > 1) notes.warnings.push(`${where}: several higher-level paragraphs`);

    const description: string[] = [];
    const higher: string[] = [];
    pieces.forEach((p, i) => {
      if (higherIndex >= 0 && i >= higherIndex) {
        higher.push(
          i === higherIndex ? p.text.replace(new RegExp(`^(?:${layout.higherLabels.join('|')})\\.\\s*`), '') : p.text,
        );
      } else description.push(p.text);
    });
    // A bullet is a paragraph that starts with "• ": the markup is the one of the 5.2.1 data.

    spells.push({
      lang: layout.code,
      page: block.page,
      title,
      level: sub.level,
      school: sub.school,
      classes,
      ritual: sub.ritual,
      concentration,
      components: { verbal: comps.verbal, somatic: comps.somatic, material: comps.material },
      material: comps.material_text,
      castingTime: ucfirst(castingRaw),
      range: ucfirst(rangeRaw),
      duration: ucfirst(durationRaw.replace(layout.concentrationPrefix, '')),
      description: description.join('\n'),
      higherLevels: higher.length > 0 ? higher.join('\n') : null,
    });
  }
  return spells;
}
