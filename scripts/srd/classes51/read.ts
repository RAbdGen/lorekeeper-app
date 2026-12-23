import { buildVocabulary, Joiner, type ParseNotes } from '../parseChapter.ts';
import type { PdfLine } from '../pdfLayout.ts';
import { isHeading, isPara, isSidebar, isTable, type SrdDoc } from '../origins/docs.ts';
import { buildNodes, bodyFullWidth, type Node } from '../origins/flow.ts';
import { squash } from '../textUtils.ts';
import { repairNodes } from '../classes/docs.ts';
import { TEXT_FIXES, type ClassDef } from './names.ts';

export type Lang = 'en' | 'fr';

export interface RawRow {
  level: number;
  proficiencyBonus: number;
  /** The features cell. */
  features: string;
  /** Cells of the columns, by column id, as printed (both tables). */
  cells: Record<string, string>;
  slots: number[] | null;
}

export interface RawTraits {
  hitDice: string;
  armor: string;
  weapons: string;
  tools: string;
  saves: string;
  skills: string;
}

export interface RawSection {
  name: string;
  nodes: Node[];
}

export interface RawClass {
  rows: RawRow[];
  traits: RawTraits;
  features: RawSection[];
  /** "Eldritch Invocations" chapter of the warlock. */
  invocations: { intro: Node[]; options: RawSection[] } | null;
}

const TRAITS: Record<keyof RawTraits, Record<Lang, string>> = {
  hitDice: { en: 'Hit Dice', fr: 'Dés de vie' },
  armor: { en: 'Armor', fr: 'Armures' },
  weapons: { en: 'Weapons', fr: 'Armes' },
  tools: { en: 'Tools', fr: 'Outils' },
  saves: { en: 'Saving Throws', fr: 'Jets de sauvegarde' },
  skills: { en: 'Skills', fr: 'Compétences' },
};
/** Hit points of the levels: given by the rules, only the die is kept. */
const HIT_POINTS = { en: /^Hit Points at /, fr: /^Points de vie (au|à) / };
const SECTION = {
  hitPoints: { en: 'Hit Points', fr: 'Points de vie' },
  proficiencies: { en: 'Proficiencies', fr: 'Maîtrises' },
  equipment: { en: 'Equipment', fr: 'Équipement' },
};

const ROW = { en: /^(\d+)(?:st|nd|rd|th) \+(\d)(?: |$)/, fr: /^(\d+) \+(\d)(?: |$)/ };
/** A row of the spell slot tables: numbers, dashes and slot levels only. */
const SLOT_ROW = /^(?:\d+(?:st|nd|rd|th|er|e)?|—)(?: (?:\d+(?:st|nd|rd|th|er|e)?|—))*$/;
const CELL = /^(?:—|\+\d+ ft\.|\+\d+(?:,\d+)? m|\+\d+|\d+d\d+|Unlimited|Illimité|\d+)/;

const isTableFont = (l: PdfLine): boolean => l.font.size >= 13 && l.font.size <= 14 && /Calibri|HiraKaku/.test(l.font.family);

const normalize = (text: string): string => squash(text.replace(/ʼ/g, '’'));

/** Takes `count` cells off the start of a text; an empty cell (no dash) is only met at level 1. */
function takeCells(text: string, count: number, where: string): { cells: string[]; rest: string } {
  const cells: string[] = [];
  let rest = text;
  for (let i = 0; i < count; i += 1) {
    const m = CELL.exec(rest);
    if (!m) throw new Error(`${where}: ${count} cells expected in "${text}"`);
    cells.push(m[0]);
    rest = rest.slice(m[0].length).trim();
  }
  return { cells, rest };
}

/** The features table: its rows, and the lines it is made of. */
export function readLevels(lines: PdfLine[], def: ClassDef, lang: Lang, colLeft: SrdDoc['layout']['colLeft']): { rows: RawRow[]; used: Set<PdfLine> } {
  const where = `${lang} ${def.id} table`;
  const used = new Set<PdfLine>();
  const title = lang === 'en' ? `The ${def.en}` : def.frTable;
  const heading = lines.findIndex((l) => l.font.size === 18 && normalize(l.text) === title);
  const first = lines.findIndex((l, i) => i > heading && ROW[lang].test(l.text) && isTableFont(l));
  if (heading < 0 || first < 0) throw new Error(`${where}: "${title}" not found`);
  for (let i = heading; i < first; i += 1) if (i === heading || isTableFont(lines[i])) used.add(lines[i]);

  const printed: { first: PdfLine; more: string[] }[] = [];
  for (let i = first; i < lines.length; i += 1) {
    const l = lines[i];
    if (!isTableFont(l)) break;
    const offset = l.left - colLeft[l.column];
    if (ROW[lang].test(l.text)) printed.push({ first: l, more: [] });
    else if (!l.bold && offset > 40) printed[printed.length - 1].more.push(l.text);
    else if (!l.bold) break;
    used.add(l);
  }

  // The monk's features are printed apart, in the right column, level with their row.
  if (def.id === 'monk') {
    for (const row of printed) {
      const side = lines.find((l) => l.column === 2 && l.page === row.first.page && isTableFont(l) && !l.bold && Math.abs(l.top - row.first.top) <= 4);
      if (!side) throw new Error(`${where}: no features beside "${row.first.text}"`);
      used.add(side);
      row.more.push(side.text);
    }
    for (const l of lines) if (l.column === 2 && isTableFont(l) && l.bold && /^(Features|Aptitudes)$/.test(l.text)) used.add(l);
  }

  const rows = printed.map(({ first: line, more }): RawRow => {
    const m = ROW[lang].exec(line.text) as RegExpExecArray;
    const level = Number(m[1]);
    let rest = normalize(line.text.slice(m[0].length));
    const cells: Record<string, string> = {};
    if (def.id === 'monk') rest = normalize([rest, ...more].join(' '));
    // Level 1 has nothing (no dash either in the English PDF) in some columns.
    let lead = def.lead;
    if (def.id === 'sorcerer' && level === 1) {
      lead = [];
      cells['sorcery-points'] = '—';
      rest = rest.replace(/^— /, '');
    }
    const taken = takeCells(rest, lead.length, `${where} level ${level}`);
    lead.forEach((id, i) => (cells[id] = taken.cells[i]));
    rest = taken.rest;
    const trail = def.cantrips?.[lang] === 'features' ? [...def.trail, 'cantrips'] : def.trail;
    for (const id of [...trail].reverse()) {
      const t = /(?:^| )(\+?\d+|—|Unlimited|Illimité)$/.exec(rest);
      if (!t) throw new Error(`${where} level ${level}: no "${id}" cell at the end of "${line.text}"`);
      cells[id] = t[1];
      rest = rest.slice(0, rest.length - t[0].length).trim();
    }
    const features = def.id === 'monk' ? rest : normalize([rest, ...more].join(' '));
    return { level, proficiencyBonus: Number(m[2]), features: features || '—', cells, slots: null };
  });
  return { rows, used };
}

/** The second table (spells): one row per level, without a level column. Fills `rows` and `used`. */
export function readSpellTable(lines: PdfLine[], def: ClassDef, lang: Lang, rows: RawRow[], used: Set<PdfLine>): void {
  const where = `${lang} ${def.id} spell table`;
  const blocks: number[][] = [];
  let block: number[] = [];
  lines.forEach((l, i) => {
    // The bold lines are the header ("1st 2nd 3rd 4th 5th").
    if (!used.has(l) && !l.bold && isTableFont(l) && SLOT_ROW.test(l.text)) block.push(i);
    else if (block.length > 0) {
      blocks.push(block);
      block = [];
    }
  });
  if (block.length > 0) blocks.push(block);
  const tables = blocks.filter((b) => b.length >= 19);
  if (tables.length !== (def.spellTable ? 1 : 0)) throw new Error(`${where}: ${tables.length} tables of numbers`);
  if (!def.spellTable) return;
  const table = tables[0];
  // The dashes of the English PDF are lost glyphs: the level 1 row of the half casters comes out empty.
  const skipped = 20 - table.length;
  if (skipped > 1 || (skipped === 1 && def.id !== 'paladin' && def.id !== 'ranger')) throw new Error(`${where}: ${table.length} rows`);
  for (const i of table) used.add(lines[i]);
  for (let i = table[0] - 1; i >= 0 && isTableFont(lines[i]) && !used.has(lines[i]); i -= 1) used.add(lines[i]);

  rows.forEach((row, level) => {
    const cells = level < skipped ? [] : lines[table[level - skipped]].text.split(' ');
    let k = 0;
    const columns = def.cantrips?.[lang] === 'spells' ? ['cantrips', ...(def.spellTable as string[])] : (def.spellTable as string[]);
    for (const id of columns) {
      if (id !== 'slots') {
        row.cells[id] = cells[k] ?? '—';
        k += 1;
        continue;
      }
      const slots = cells.slice(k).map((c) => (c === '—' ? 0 : Number(c)));
      if (slots.length > 9) throw new Error(`${where} level ${level + 1}: ${slots.length} slot cells`);
      row.slots = Array.from({ length: 9 }, (_, n) => slots[n] ?? 0);
      k = cells.length;
    }
    if (k < cells.length) throw new Error(`${where} level ${level + 1}: cells left over in "${cells.join(' ')}"`);
  });
}

/** Hit points, proficiencies and equipment: removes their lines and returns the values of the labels. */
function readTraits(lines: PdfLine[], lang: Lang, joiner: Joiner, colLeft: SrdDoc['layout']['colLeft'], used: Set<PdfLine>, where: string): RawTraits {
  const found: Partial<Record<keyof RawTraits, string[]>> = {};
  const indented = (l: PdfLine): boolean => l.left - colLeft[l.column] >= 8;
  const rest = lines.filter((l) => !used.has(l));
  for (let i = 0; i < rest.length; i += 1) {
    const l = rest[i];
    const text = normalize(l.text);
    if (l.font.size === 18 && (text === SECTION.hitPoints[lang] || text === SECTION.proficiencies[lang])) used.add(l);
    else if (l.font.size === 18 && text === SECTION.equipment[lang]) {
      used.add(l);
      let bullets = false;
      for (i += 1; i < rest.length; i += 1) {
        const next = rest[i];
        if (next.text.startsWith('•')) bullets = true;
        else if (bullets && (!indented(next) || next.font.size > 15)) break;
        used.add(next);
      }
      i -= 1;
    } else if (l.bold && /^[^:]{3,40}:/.test(text)) {
      const label = text.slice(0, text.indexOf(':')).trim();
      const key = (Object.keys(TRAITS) as (keyof RawTraits)[]).find((k) => TRAITS[k][lang] === label);
      if (!key && !HIT_POINTS[lang].test(label)) continue;
      const value = [text.slice(text.indexOf(':') + 1).trim()];
      used.add(l);
      while (i + 1 < rest.length && !rest[i + 1].bold && indented(rest[i + 1]) && rest[i + 1].font.size <= 15) {
        i += 1;
        value.push(rest[i].text);
        used.add(rest[i]);
      }
      if (key) {
        if (found[key]) throw new Error(`${where}: "${label}" met twice`);
        found[key] = value;
      }
    }
  }
  return Object.fromEntries(Object.entries(found).map(([k, v]) => [k, normalize(joiner.join(v))])) as unknown as RawTraits;
}

/** Sections of `nodes` that start at a heading of `level`; what comes before the first one is the intro. */
export function sections(nodes: readonly Node[], level: number): { intro: Node[]; options: RawSection[] } {
  const intro: Node[] = [];
  const options: RawSection[] = [];
  for (const n of nodes) {
    if (isHeading(n) && n.level === level) options.push({ name: normalize(n.text), nodes: [] });
    else (options.length > 0 ? options[options.length - 1].nodes : intro).push(n);
  }
  return { intro, options };
}

export function readClass(doc: SrdDoc, def: ClassDef, subclassName: string, notes: ParseNotes): RawClass {
  const lang = doc.layout.lang;
  const where = `${lang} ${def.id}`;
  const layout = { ...doc.layout, bulletHang: 8 };
  const title = lang === 'en' ? def.en : def.fr;
  const start = doc.lines.findIndex((l) => layout.headingLevel(l) === 1 && normalize(l.text) === title);
  if (start < 0) throw new Error(`${where}: chapter "${title}" not found`);
  const end = doc.lines.findIndex((l, i) => i > start && layout.headingLevel(l) === 1);
  const lines = doc.lines.slice(start + 1, end < 0 ? undefined : end).filter((l) => l.text !== '');

  const vocab = buildVocabulary(doc.lines);
  const joiner = new Joiner(vocab, notes, () => where);
  const { rows, used } = readLevels(lines, def, lang, layout.colLeft);
  readSpellTable(lines, def, lang, rows, used);
  const traits = readTraits(lines, lang, joiner, layout.colLeft, used, where);
  // `repairNodes` rejoins the run-in headings and paragraphs cut over two lines, and the two-line table headers.
  const nodes = repairNodes(
    buildNodes(
      lines.filter((l) => !used.has(l)),
      { layout, vocab, notes, fullWidth: bodyFullWidth(doc.lines, layout) },
    ),
    joiner,
  );

  // Features are the level-3 headings, up to the subclass or to the next section of the chapter.
  const from = nodes.findIndex((n) => isHeading(n) && n.level === 3);
  const stop = nodes.findIndex((n, i) => i > from && isHeading(n) && (n.level <= 2 || (n.level === 3 && normalize(n.text) === subclassName)));
  if (from < 0 || stop < 0) throw new Error(`${where}: features not delimited`);
  const features = sections(nodes.slice(from, stop), 3).options;

  let invocations: RawClass['invocations'] = null;
  if (def.id === 'warlock') {
    const heading = lang === 'en' ? 'Eldritch Invocations' : 'Manifestations occultes';
    const at = nodes.findIndex((n) => isHeading(n) && n.level === 2 && normalize(n.text) === heading);
    const next = nodes.findIndex((n, i) => i > at && isHeading(n) && n.level <= 2);
    if (at < 0 || next < 0) throw new Error(`${where}: "${heading}" not found`);
    invocations = sections(nodes.slice(at + 1, next), 4);
  }
  return { rows, traits, features, invocations };
}

const FORMULA = / (?=(?:Spell save DC|Spell attack modifier|Ki save DC|DD de sauvegarde (?:des sorts|contre le ki)|Modificateur d’attaque des sorts) =)/g;

/** `from` of every `TEXT_FIXES` entry applied, once per application: the build checks each is met once. */
export const fixesMet: string[] = [];

/**
 * Plain-text markup (see `src/data/classes.ts`). A sub-heading stays at the start of the paragraph it introduces
 * ("Cantrips. You know…"); before a table it is its caption, a line of its own.
 */
export function markup(nodes: readonly Node[], lang: Lang, featureName: string): string {
  const out: string[] = [];
  let heading: string | null = null;
  for (const n of nodes) {
    if (isHeading(n)) {
      if (heading !== null) out.push(heading);
      heading = normalize(n.text);
    } else if (isPara(n)) {
      const text = normalize(n.text);
      if (heading !== null && heading !== featureName && !n.bullet) out.push(`${heading}. ${text}`);
      else {
        if (heading !== null && heading !== featureName) out.push(heading);
        out.push(text);
      }
      heading = null;
    } else if (isTable(n)) {
      if (isSidebar(n)) continue;
      if (heading !== null) out.push(heading);
      heading = null;
      if (n.caption) out.push(normalize(n.caption));
      for (const r of n.rows) out.push(normalize(`| ${r.join(' | ')}`));
    }
  }
  if (heading !== null) out.push(heading);
  let text = out.join('\n');
  // An em dash at the end of a line: the English text has no space around it.
  if (lang === 'en') text = text.replace(/(\S)— (?=\S)/g, '$1—');
  for (const fix of TEXT_FIXES) {
    if (fix.lang !== lang || !text.includes(fix.from)) continue;
    fixesMet.push(fix.from);
    text = text.replace(fix.from, fix.to);
  }
  // The formulas are centred lines of their own on the page.
  return text.replace(FORMULA, '\n');
}
