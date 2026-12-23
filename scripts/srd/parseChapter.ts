import type { SrdClassId } from '../../src/rules/classes.ts';
import type { PdfItem, PdfLine } from './pdfLayout.ts';
import { joinItems } from './pdfLayout.ts';
import { joinHyphenated, squash, ucfirst, Vocabulary } from './textUtils.ts';

/**
 * Parser of the "Spell Descriptions" chapter of the SRD 5.2.1 PDFs (English
 * and French share the same layout, only labels and vocabulary differ).
 *
 * Description markup of the output (documented in `src/data/srd-spells.ts`):
 * - one paragraph per line, separated by "\n";
 * - table rows are lines starting with "| ", cells separated by " | ";
 * - stat block lines (summoned creatures) start with "> ".
 */

export type SchoolCode =
  | 'abjuration'
  | 'conjuration'
  | 'divination'
  | 'enchantment'
  | 'evocation'
  | 'illusion'
  | 'necromancy'
  | 'transmutation';

export interface LangConfig {
  code: 'en' | 'fr';
  chapterTitle: string;
  /** Accepted spellings of the four header labels, in header order. */
  labels: [string[], string[], string[], string[]];
  abilityNames: [string[], string[]];
  /** Run-in headings of the higher-level / cantrip-upgrade paragraph (without the final dot). */
  higherLabels: string[];
  ritualSuffix: RegExp;
  concentrationPrefix: RegExp;
  /** Word used for the saving throw column of stat blocks. */
  saveWord: string;
  parseSubtitle(text: string): { level: number; school: SchoolCode; classes: SrdClassId[] } | null;
}

export const EN_CLASSES: Record<string, SrdClassId> = {
  barbarian: 'barbarian',
  bard: 'bard',
  cleric: 'cleric',
  druid: 'druid',
  fighter: 'fighter',
  monk: 'monk',
  paladin: 'paladin',
  ranger: 'ranger',
  rogue: 'rogue',
  sorcerer: 'sorcerer',
  warlock: 'warlock',
  wizard: 'wizard',
};

export const FR_CLASSES: Record<string, SrdClassId> = {
  barbare: 'barbarian',
  barde: 'bard',
  clerc: 'cleric',
  druide: 'druid',
  guerrier: 'fighter',
  moine: 'monk',
  paladin: 'paladin',
  rôdeur: 'ranger',
  roublard: 'rogue',
  ensorceleur: 'sorcerer',
  occultiste: 'warlock',
  magicien: 'wizard',
};

export const EN_SCHOOLS: Record<string, SchoolCode> = {
  abjuration: 'abjuration',
  conjuration: 'conjuration',
  divination: 'divination',
  enchantment: 'enchantment',
  evocation: 'evocation',
  illusion: 'illusion',
  necromancy: 'necromancy',
  transmutation: 'transmutation',
};

/** French "Invocation" is the Conjuration school. */
export const FR_SCHOOLS: Record<string, SchoolCode> = {
  abjuration: 'abjuration',
  invocation: 'conjuration',
  divination: 'divination',
  enchantement: 'enchantment',
  évocation: 'evocation',
  illusion: 'illusion',
  nécromancie: 'necromancy',
  transmutation: 'transmutation',
};

export function mapClasses(list: string, table: Record<string, SrdClassId>): SrdClassId[] | null {
  const out: SrdClassId[] = [];
  for (const raw of list.split(',')) {
    const id = table[raw.trim().toLowerCase()];
    if (!id) return null;
    out.push(id);
  }
  return out;
}

export const EN: LangConfig = {
  code: 'en',
  chapterTitle: 'Spell Descriptions',
  labels: [['Casting Time:'], ['Range:'], ['Components:', 'Component:'], ['Duration:']],
  abilityNames: [['Str', 'Dex', 'Con'], ['Int', 'Wis', 'Cha']],
  higherLabels: ['Using a Higher-Level Spell Slot', 'Cantrip Upgrade'],
  ritualSuffix: /\s+or Ritual$/,
  concentrationPrefix: /^Concentration,?\s+/, // the PDF drops the comma in Protection from Evil and Good
  saveWord: 'save',
  parseSubtitle(text) {
    let m = /^Level (\d) ([A-Za-z]+) \((.+)\)$/.exec(text);
    if (m) {
      const school = EN_SCHOOLS[m[2].toLowerCase()];
      const classes = mapClasses(m[3], EN_CLASSES);
      return school && classes ? { level: Number(m[1]), school, classes } : null;
    }
    m = /^([A-Za-z]+) Cantrip \((.+)\)$/.exec(text);
    if (m) {
      const school = EN_SCHOOLS[m[1].toLowerCase()];
      const classes = mapClasses(m[2], EN_CLASSES);
      return school && classes ? { level: 0, school, classes } : null;
    }
    return null;
  },
};

export const FR: LangConfig = {
  code: 'fr',
  chapterTitle: 'Description des sorts',
  labels: [['Temps d’incantation :'], ['Portée :'], ['Composantes :', 'Composante :'], ['Durée :']],
  abilityNames: [['For', 'Dex', 'Con'], ['Int', 'Sag', 'Cha']],
  higherLabels: ['Emplacement de niveau supérieur', 'Amélioration de sort mineur'],
  ritualSuffix: /\s+ou rituel$/i,
  concentrationPrefix: /^Concentration,?\s+/,
  saveWord: 'JS',
  parseSubtitle(text) {
    let m = /^(\p{L}+) du (\d)(?:er|e) niveau \((.+)\)$/u.exec(text);
    if (m) {
      const school = FR_SCHOOLS[m[1].toLowerCase()];
      const classes = mapClasses(m[3], FR_CLASSES);
      return school && classes ? { level: Number(m[2]), school, classes } : null;
    }
    m = /^(\p{L}+) mineure? \((.+)\)$/u.exec(text);
    if (m) {
      const school = FR_SCHOOLS[m[1].toLowerCase()];
      const classes = mapClasses(m[2], FR_CLASSES);
      return school && classes ? { level: 0, school, classes } : null;
    }
    return null;
  },
};

export interface ParsedSpell {
  lang: 'en' | 'fr';
  page: number;
  title: string;
  level: number;
  school: SchoolCode;
  classes: SrdClassId[];
  ritual: boolean;
  concentration: boolean;
  components: { verbal: boolean; somatic: boolean; material: boolean };
  material: string | null;
  castingTime: string;
  range: string;
  duration: string;
  description: string;
  higherLevels: string | null;
}

export interface ParseNotes {
  /** Line-end hyphens resolved without evidence in the vocabulary. */
  guessedHyphens: string[];
  warnings: string[];
}

const COL_LEFT = { 1: 95, 2: 470 } as const;
const RED = '#88191f';

const family = (l: PdfLine): string => l.font.family;
const offset = (l: PdfLine): number => l.left - COL_LEFT[l.column];
const isSemi = (l: PdfLine): boolean => /Semi/.test(family(l));
const isTitleLine = (l: PdfLine): boolean =>
  l.font.color === RED && ((l.font.size === 18 && /Semi|SC700/.test(family(l))) || (l.font.size === 13 && /SC700/.test(family(l))));
const isSubtitleLine = (l: PdfLine): boolean => l.italic && l.font.size === 15 && /Cambria/.test(family(l));
const isStatStart = (l: PdfLine): boolean =>
  /Optima/.test(family(l)) || (l.font.size === 23 && isSemi(l)) || (l.font.size === 18 && /Gill/.test(family(l)));

interface Block {
  title: string;
  page: number;
  subtitle: string;
  lines: PdfLine[];
}

/** Lines of the chapter: from its title to the next big (27 pt) heading. */
export function chapterLines(all: readonly PdfLine[], lang: LangConfig): PdfLine[] {
  const start = all.findIndex((l) => l.font.size === 27 && l.text === lang.chapterTitle);
  if (start < 0) throw new Error(`Chapter "${lang.chapterTitle}" not found`);
  let end = all.findIndex((l, i) => i > start && l.font.size >= 27);
  if (end < 0) end = all.length;
  return all.slice(start + 1, end);
}

function splitBlocks(lines: readonly PdfLine[], lang: LangConfig): Block[] {
  const starts: { title: number; label: number; subtitle: number }[] = [];
  lines.forEach((l, i) => {
    if (!(l.bold && lang.labels[0].some((label) => l.text.startsWith(label)))) return;
    let j = i - 1;
    while (j >= 0 && isSubtitleLine(lines[j])) j -= 1;
    const subtitle = j + 1;
    while (j >= 0 && isTitleLine(lines[j])) j -= 1;
    starts.push({ title: j + 1, subtitle, label: i });
  });
  const blocks: Block[] = starts.map((s, n) => {
    const end = n + 1 < starts.length ? starts[n + 1].title : lines.length;
    return {
      title: lines
        .slice(s.title, s.subtitle)
        .map((l) => l.text)
        .join(' '),
      page: lines[s.title].page,
      subtitle: lines
        .slice(s.subtitle, s.label)
        .map((l) => l.text)
        .join(' '),
      lines: lines.slice(s.label, end),
    };
  });
  return blocks;
}

export class Joiner {
  private readonly vocab: Vocabulary;
  private readonly notes: ParseNotes;
  private readonly where: () => string;

  constructor(vocab: Vocabulary, notes: ParseNotes, where: () => string) {
    this.vocab = vocab;
    this.notes = notes;
    this.where = where;
  }

  join(texts: readonly string[]): string {
    let out = '';
    for (const text of texts) {
      if (out === '') out = text;
      else if (out.endsWith('-') && !/\s-$/.test(out)) {
        const r = joinHyphenated(out, text, this.vocab);
        if (!r.certain) this.notes.guessedHyphens.push(`${this.where()}: ${out.slice(-14)}|${text.slice(0, 14)} -> ${r.text.slice(out.length - 14, out.length + 6)}`);
        out = r.text;
      } else out = `${out} ${text}`;
    }
    return squash(out);
  }
}

/** Builds the vocabulary used to resolve line-end hyphens. */
export function buildVocabulary(lines: readonly PdfLine[]): Vocabulary {
  const vocab = new Vocabulary();
  for (const l of lines) {
    // A trailing hyphen is either soft or real: leave the last word out.
    vocab.add(l.text.endsWith('-') ? l.text.replace(/\S+$/, '') : l.text);
  }
  return vocab;
}

/** Right edge (relative to the column) reached by ordinary body lines: used to spot short last lines. */
function fullWidth(lines: readonly PdfLine[]): number {
  const widths = lines
    .filter((l) => /Cambria/.test(family(l)) && !l.bold && (l.font.size === 14 || l.font.size === 15))
    .map((l) => l.right - COL_LEFT[l.column])
    .sort((a, b) => a - b);
  return widths[Math.floor(widths.length * 0.95)];
}

type Piece = { kind: 'p'; text: string; runIn: boolean } | { kind: 'row'; text: string } | { kind: 'stat'; text: string };

const ABILITY = /(\d{1,2})\s?([+-]\d+)\s?([+-]\d+)/g;

function splitCells(items: readonly PdfItem[]): string[] {
  const cells: string[] = [];
  let current: PdfItem[] = [];
  let prevEnd = 0;
  for (const item of items) {
    if (current.length > 0 && item.left - prevEnd > 12) {
      cells.push(squash(joinItems(current)));
      current = [];
    }
    current.push(item);
    prevEnd = item.left + item.width;
  }
  if (current.length > 0) cells.push(squash(joinItems(current)));
  return cells;
}

const KEY = /^(\d+d\d+|\d+(?:\s?[–-]\s?\d+)?)\s+(.*)$/;

/** Splits the body lines of a block into paragraphs, table rows and stat block lines. */
function buildPieces(
  body: readonly PdfLine[],
  lang: LangConfig,
  joiner: Joiner,
  full: number,
  notes: ParseNotes,
  where: string,
  shortLineBreaks: boolean,
): Piece[] {
  const pieces: Piece[] = [];
  let para: { lines: string[]; runIn: boolean; bullet: boolean; lastLine: PdfLine } | null = null;
  let row: { cells: string[] } | null = null;
  let stat: { lines: string[] } | null = null;
  let tableHeader: string | null = null;
  let headerLines = 0;
  let abilityRow = 0;

  const flushPara = () => {
    if (para) pieces.push({ kind: 'p', text: joiner.join(para.lines), runIn: para.runIn });
    para = null;
  };
  const flushRow = () => {
    if (row) pieces.push({ kind: 'row', text: `| ${row.cells.join(' | ')}` });
    row = null;
  };
  const flushStat = () => {
    if (stat) pieces.push({ kind: 'stat', text: `> ${joiner.join(stat.lines)}` });
    stat = null;
  };

  const statStart = body.findIndex(isStatStart);
  body.forEach((l, n) => {
    if (statStart >= 0 && n >= statStart) {
      flushPara();
      flushRow();
      // Ability score table: header row is dropped, the two score rows are rewritten.
      if (l.font.size <= 10 || /^MOD\b/i.test(l.text)) return;
      if (/SC700/.test(family(l))) {
        const text = l.text.replace(/−/g, '-');
        const triples = [...text.matchAll(ABILITY)];
        const names = lang.abilityNames[abilityRow];
        if (triples.length !== 3 || abilityRow > 1) {
          notes.warnings.push(`${where}: ability row not understood: ${l.text}`);
          return;
        }
        flushStat();
        pieces.push({
          kind: 'stat',
          text: `> ${triples.map((m, i) => `${names[i]} ${m[1]} (mod ${m[2]}, ${lang.saveWord} ${m[3]})`).join(', ')}`,
        });
        abilityRow += 1;
        return;
      }
      const startsEntry =
        l.bold || l.font.size >= 18 || (l.italic && stat !== null && stat.lines.length === 1 && n === statStart + 1);
      // A heading such as "Contact guérisseur (Céleste uniquement ; recharge" wraps over two bold lines.
      const open = stat !== null && (stat.lines.join(' ').match(/\(/g) ?? []).length > (stat.lines.join(' ').match(/\)/g) ?? []).length;
      if ((startsEntry && !open) || stat === null) {
        flushStat();
        stat = { lines: [l.text] };
      } else stat.lines.push(l.text);
      return;
    }

    const isTable = (/Gill/.test(family(l)) && !l.bold) || (l.bold && isSemi(l) && l.font.size === 14 && offset(l) >= 3);
    if (isTable) {
      flushPara();
      if (l.bold) {
        flushRow();
        // Table header: "1d8 Rayon" -> "| 1d8 | Rayon" (repeated at the top of the next column: kept once).
        // A header wrapped over two bold lines is joined into one cell.
        const last = pieces[pieces.length - 1];
        if (headerLines > 0 && last?.kind === 'row') {
          last.text = `${last.text} ${l.text}`;
          tableHeader = last.text;
          headerLines += 1;
        } else {
          const m = KEY.exec(l.text);
          const header = m ? `| ${m[1]} | ${m[2]}` : `| ${l.text}`;
          if (header !== tableHeader) pieces.push({ kind: 'row', text: header });
          tableHeader = header;
          headerLines = 1;
        }
      } else if (row === null || offset(l) < 30) {
        headerLines = 0;
        let cells = splitCells(l.items);
        if (cells.length === 1) {
          const m = KEY.exec(cells[0]);
          if (m) cells = [m[1], m[2]];
          else if (row !== null) {
            // First column wrapped over a second line: "Viewed once or" / "described".
            row.cells[0] = joiner.join([row.cells[0], cells[0]]);
            return;
          }
        }
        flushRow();
        row = { cells };
      } else {
        headerLines = 0;
        row.cells[row.cells.length - 1] = joiner.join([row.cells[row.cells.length - 1], l.text]);
      }
      return;
    }
    flushRow();
    tableHeader = null;
    headerLines = 0;

    const runIn = l.items[0].boldLead?.endsWith('.') === true;
    // A table caption ("Omens") is a line that is bold from end to end.
    const caption = l.bold && l.items.length === 1 && l.items[0].boldLead === l.items[0].text.trim() && l.font.size === 16;
    const prev = para?.lastLine;
    // A paragraph can end on a full line (then its next paragraph is indented, French) or on a short
    // one (English paragraphs are rarely indented). A short line only counts if it ends a sentence.
    const prevEnds = prev !== undefined && /[.!?:;»”)]$/.test(prev.text);
    const prevShort = prev !== undefined && prev.right - COL_LEFT[prev.column] < full - 30;
    const indent = offset(l);
    // First-line indent is ~12 px; wrapped lines of a bullet are indented ~18 px.
    const firstLineIndent = indent >= 8 && indent <= 14;
    const bullet = l.text.startsWith('•');
    const inBullet = para?.bullet === true;
    if (
      para === null ||
      runIn ||
      caption ||
      bullet ||
      (inBullet && indent < 15) ||
      (!inBullet && prevEnds && (firstLineIndent || (shortLineBreaks && prevShort)))
    ) {
      flushPara();
      para = { lines: [l.text], runIn, bullet, lastLine: l };
    } else {
      para.lines.push(l.text);
      para.lastLine = l;
    }
  });
  flushPara();
  flushRow();
  flushStat();
  return pieces;
}

export function parseComponents(
  value: string,
  where: string,
  notes: ParseNotes,
): { verbal: boolean; somatic: boolean; material: boolean; material_text: string | null } {
  const m = /^([VSM](?:,\s*[VSM])*)(?:\s*\((.*)\))?$/.exec(value);
  if (!m) {
    notes.warnings.push(`${where}: components not understood: ${value}`);
    return { verbal: false, somatic: false, material: false, material_text: null };
  }
  const letters = m[1].split(/,\s*/);
  const material = letters.includes('M');
  if (!material && m[2]) notes.warnings.push(`${where}: parenthesis without M: ${value}`);
  return {
    verbal: letters.includes('V'),
    somatic: letters.includes('S'),
    material,
    material_text: material && m[2] ? squash(m[2]) : null,
  };
}

/**
 * `shortLineBreaks`: titles of spells where a short line ending a sentence also ends the paragraph. French
 * paragraphs are recognised by their indented first line; English ones are rarely indented, so the builder
 * turns this on for the English spells whose paragraph count falls short of the French one.
 */
export function parseChapter(
  all: readonly PdfLine[],
  lang: LangConfig,
  vocab: Vocabulary,
  notes: ParseNotes,
  shortLineBreaks: ReadonlySet<string> = new Set(),
): ParsedSpell[] {
  const lines = chapterLines(all, lang);
  const blocks = splitBlocks(lines, lang);
  const full = fullWidth(lines);
  const spells: ParsedSpell[] = [];

  for (const block of blocks) {
    const where = `${lang.code} p.${block.page} "${block.title}"`;
    const joiner = new Joiner(vocab, notes, () => where);
    const sub = lang.parseSubtitle(squash(block.subtitle));
    if (!sub) {
      notes.warnings.push(`${where}: subtitle not understood: ${block.subtitle}`);
      continue;
    }

    // Header: four labelled values, each possibly wrapped on Gill Sans continuation lines.
    const values: string[][] = [];
    let k = 0;
    for (; k < block.lines.length; k += 1) {
      const l = block.lines[k];
      const labelIndex = l.bold ? lang.labels.findIndex((alts) => alts.some((label) => l.text.startsWith(label))) : -1;
      if (labelIndex >= 0) {
        if (labelIndex !== values.length) notes.warnings.push(`${where}: label order`);
        const label = lang.labels[labelIndex].find((alt) => l.text.startsWith(alt)) ?? '';
        values.push([l.text.slice(label.length)]);
      } else if (values.length > 0 && values.length <= 4 && /Gill/.test(family(l)) && !l.bold && l.font.size === 14) {
        values[values.length - 1].push(l.text);
      } else break;
    }
    if (values.length !== 4) {
      notes.warnings.push(`${where}: ${values.length} header values`);
      continue;
    }
    const [castingRaw, rangeRaw, componentsRaw, durationRaw] = values.map((v) => joiner.join(v));

    const ritual = lang.ritualSuffix.test(castingRaw);
    const concentration = lang.concentrationPrefix.test(durationRaw);
    const comps = parseComponents(componentsRaw, where, notes);

    const pieces = buildPieces(block.lines.slice(k), lang, joiner, full, notes, where, shortLineBreaks.has(block.title));

    const higherIndex = pieces.findIndex(
      (p) => p.kind === 'p' && p.runIn && lang.higherLabels.some((label) => p.text.startsWith(`${label}.`)),
    );
    const higherCount = pieces.filter(
      (p) => p.kind === 'p' && p.runIn && lang.higherLabels.some((label) => p.text.startsWith(`${label}.`)),
    ).length;
    if (higherCount > 1) notes.warnings.push(`${where}: ${higherCount} higher-level paragraphs`);

    const description: string[] = [];
    const higher: string[] = [];
    pieces.forEach((p, i) => {
      if (p.kind === 'stat') return;
      if (higherIndex >= 0 && i >= higherIndex) {
        higher.push(
          i === higherIndex
            ? p.text.replace(new RegExp(`^(?:${lang.higherLabels.join('|')})\\.\\s*`), '')
            : p.text,
        );
      } else description.push(p.text);
    });
    for (const p of pieces) if (p.kind === 'stat') description.push(p.text);

    spells.push({
      lang: lang.code,
      page: block.page,
      title: squash(block.title),
      level: sub.level,
      school: sub.school,
      classes: sub.classes,
      ritual,
      concentration,
      components: { verbal: comps.verbal, somatic: comps.somatic, material: comps.material },
      material: comps.material_text,
      castingTime: ucfirst(castingRaw.replace(lang.ritualSuffix, '')),
      range: ucfirst(rangeRaw),
      duration: ucfirst(durationRaw.replace(lang.concentrationPrefix, '')),
      description: description.join('\n'),
      higherLevels: higher.length > 0 ? higher.join('\n') : null,
    });
  }
  return spells;
}
