import { normalizeText } from './normalize';

/**
 * Parser of the description markup documented in `src/data/srdSpells.ts`
 * (the same in French and English):
 * - one paragraph per line;
 * - `• ` starts a list item (consecutive items form one list);
 * - `| a | b` is a table row, the first row of a table being its header;
 * - `> ` lines form a stat block: name, subtitle, then properties, ability
 *   scores, section titles and entries.
 */

export interface StatBlockAbility {
  /** As printed ("Str", "For"…). */
  label: string;
  score: number;
  /** Modifier with its sign, e.g. "+3", "-4". */
  mod: string;
  /** Saving throw bonus with its sign. */
  save: string;
}

export type StatBlockLine =
  | { kind: 'property'; label: string; value: string }
  | { kind: 'abilities'; abilities: StatBlockAbility[] }
  | { kind: 'section'; title: string }
  | { kind: 'entry'; name: string | null; text: string };

export type DescriptionBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; header: string[]; rows: string[][] }
  | { type: 'statblock'; name: string; subtitle: string | null; lines: StatBlockLine[] };

const SECTION_TITLES = new Set([
  'traits',
  'actions',
  'bonus actions',
  'action bonus',
  'actions bonus',
  'reactions',
  'reaction',
  'legendary actions',
  'actions legendaires',
]);

const ABILITY_RE = /(\p{L}+) (\d+) \(mod ([+\-−]?\d+), \p{L}+ ([+\-−]?\d+)\)/gu;
const ENTRY_RE = /^(.{1,80}?)\. (.+)$/;

function parseAbilities(line: string): StatBlockAbility[] {
  return [...line.matchAll(ABILITY_RE)].map((m) => ({
    label: m[1],
    score: Number(m[2]),
    mod: m[3].replace('\u2212', '-'),
    save: m[4].replace('\u2212', '-'),
  }));
}

function parseStatBlock(rows: string[]): DescriptionBlock {
  const [name, subtitle, ...rest] = rows;
  const lines: StatBlockLine[] = [];
  let inSection = false;
  for (const row of rest) {
    if (SECTION_TITLES.has(normalizeText(row))) {
      lines.push({ kind: 'section', title: row });
      inSection = true;
      continue;
    }
    if (!inSection) {
      const abilities = parseAbilities(row);
      if (abilities.length > 0) {
        lines.push({ kind: 'abilities', abilities });
        continue;
      }
      const space = row.indexOf(' ');
      if (space > 0) {
        lines.push({ kind: 'property', label: row.slice(0, space), value: row.slice(space + 1) });
        continue;
      }
    }
    const entry = ENTRY_RE.exec(row);
    lines.push(
      entry ? { kind: 'entry', name: entry[1], text: entry[2] } : { kind: 'entry', name: null, text: row },
    );
  }
  return { type: 'statblock', name, subtitle: subtitle ?? null, lines };
}

function parseTable(rows: string[]): DescriptionBlock {
  const cells = rows.map((row) => row.split(' | ').map((cell) => cell.trim()));
  const [header, ...body] = cells;
  return { type: 'table', header, rows: body };
}

/**
 * Text typed by the user: one paragraph per line and `• ` lists. The other marks mean nothing to them, so a
 * line that starts with `|` or `>` is shown as it was written.
 */
export function parsePlainText(text: string | null | undefined): DescriptionBlock[] {
  return parseLines(text, true);
}

export function parseDescription(text: string | null | undefined): DescriptionBlock[] {
  return parseLines(text, false);
}

function parseLines(text: string | null | undefined, plain: boolean): DescriptionBlock[] {
  if (!text) return [];
  const blocks: DescriptionBlock[] = [];
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('• ')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith('• ')) items.push(lines[i++].slice(2).trim());
      blocks.push({ type: 'list', items });
    } else if (!plain && line.startsWith('|')) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++].replace(/^\|\s?/, ''));
      blocks.push(parseTable(rows));
    } else if (!plain && line.startsWith('>')) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) rows.push(lines[i++].replace(/^>\s?/, '').trim());
      blocks.push(parseStatBlock(rows));
    } else {
      blocks.push({ type: 'paragraph', text: line.trim() });
      i += 1;
    }
  }
  return blocks;
}
