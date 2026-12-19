import { foldKey } from './textUtils.ts';

/**
 * The English PDF rarely indents the first line of a paragraph, so a paragraph
 * break between two full lines cannot be seen in the layout. 5e-database keeps
 * paragraph breaks ("\n") even though it garbles tables and run-in lists, so
 * its breaks are used to complete the ones found in the PDF: a break is added
 * wherever a 5e-database paragraph starts in the middle of one of our lines.
 */

interface Token {
  key: string;
  index: number;
}

const WORD = /[\p{L}\p{N}]+(?:[’'][\p{L}\p{N}]+)*/gu;

function tokens(text: string): Token[] {
  return [...text.matchAll(WORD)].map((m) => ({ key: foldKey(m[0]), index: m.index }));
}

const PROBE = 6;

export interface RefineResult {
  text: string;
  /** Breaks of 5e-database found inside our text and applied. */
  added: number;
  /** Breaks of 5e-database not found in our text (garbled there). */
  unplaced: number;
}

/** Table rows, bullets and stat block lines are never split. */
const isPlain = (line: string): boolean => !/^(\| |> |• )/.test(line);

export function refineParagraphs(description: string, jsonDescription: string): RefineResult {
  const probes = jsonDescription
    .split('\n')
    .slice(1)
    .map((p) => p.trim())
    // 5e-database sometimes breaks a sentence in two ("...either effect" / "as a Magic action"): only real starts count.
    .filter((p) => /^[\p{Lu}\p{N}“"(]/u.test(p))
    .map((p) => tokens(p).slice(0, PROBE).map((t) => t.key))
    .filter((keys) => keys.length >= 3);
  const lines = description.split('\n');
  const lineTokens = lines.map((line) => (isPlain(line) ? tokens(line) : []));
  const splitsByLine = new Map<number, number[]>();
  let added = 0;
  let unplaced = 0;
  // 5e-database paragraphs come in the same order as ours: each probe is searched after the previous one.
  let cursorLine = 0;
  let cursorToken = 0;
  for (const probe of probes) {
    let found: { line: number; token: number } | null = null;
    for (let line = cursorLine; line < lines.length && !found; line += 1) {
      const toks = lineTokens[line];
      for (let t = line === cursorLine ? cursorToken : 0; t + probe.length <= toks.length; t += 1) {
        if (probe.every((key, k) => toks[t + k].key === key)) {
          found = { line, token: t };
          break;
        }
      }
    }
    if (!found) {
      unplaced += 1;
      continue;
    }
    // Token 0 of a line is already a paragraph start: nothing to add.
    if (found.token > 0) {
      splitsByLine.set(found.line, [...(splitsByLine.get(found.line) ?? []), lineTokens[found.line][found.token].index]);
      added += 1;
    }
    cursorLine = found.line;
    cursorToken = found.token + 1;
  }
  const out: string[] = [];
  lines.forEach((line, lineNo) => {
    const cuts = [...(splitsByLine.get(lineNo) ?? [])].sort((a, b) => a - b);
    let from = 0;
    for (const cut of cuts) {
      out.push(line.slice(from, cut).trim());
      from = cut;
    }
    out.push(line.slice(from).trim());
  });
  return { text: out.join('\n'), added, unplaced };
}
