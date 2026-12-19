import type { ParsedSpell } from './parseChapter.ts';
import { foldKey } from './textUtils.ts';

/**
 * Attaches each French spell to the English one (hence to its slug).
 *
 * Both PDFs list spells alphabetically *in their own language*, so the order
 * says little. Instead:
 * 1. a hard signature (level, school, classes, V/S/M, ritual, concentration)
 *    splits the 339 spells into groups that must have the same size in both
 *    languages;
 * 2. inside a group, a similarity score built from numbers (dice, DCs, costs,
 *    durations), distances (feet converted to metres) and text length picks the
 *    best one-to-one assignment (Hungarian algorithm);
 * 3. assignments that are not clear-cut are listed, and must be settled by an
 *    entry of `manualMatches.json` (French title -> English slug).
 */

export function signature(s: ParsedSpell): string {
  const c = s.components;
  return [
    s.level,
    s.school,
    [...s.classes].sort().join('+'),
    `${c.verbal ? 'V' : ''}${c.somatic ? 'S' : ''}${c.material ? 'M' : ''}`,
    s.ritual ? 'R' : '',
    s.concentration ? 'C' : '',
  ].join('|');
}

function fullText(s: ParsedSpell): string {
  return [s.castingTime, s.range, s.duration, s.material ?? '', s.description, s.higherLevels ?? ''].join(' ');
}

/** "1,000" / "1 000" -> "1000". */
function stripThousands(text: string): string {
  return text.replace(/(\d)[,  ](\d{3})(?!\d)/g, '$1$2');
}

interface Features {
  numbers: string[];
  metres: string[];
  length: number;
}

const FEET_PER_METRE_FACTOR = 0.3;

function fmt(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function features(s: ParsedSpell): Features {
  let text = stripThousands(fullText(s).replace(/[|>]/g, ' '));
  const metres: string[] = [];
  if (s.lang === 'en') {
    text = text.replace(/(\d+(?:\.\d+)?)[- ]?(foot|feet|ft)\b\.?/gi, (_m, n: string) => {
      metres.push(fmt(Number(n) * FEET_PER_METRE_FACTOR));
      return ' ';
    });
    text = text.replace(/(\d+(?:\.\d+)?)[- ]?miles?\b/gi, (_m, n: string) => {
      metres.push(fmt(Number(n) * 1500));
      return ' ';
    });
    text = text.replace(/(\d+(?:\.\d+)?)[- ]?inch(?:es)?\b/gi, (_m, n: string) => {
      metres.push(`${fmt(Number(n) * 2.5)}cm`);
      return ' ';
    });
  } else {
    text = text.replace(/(\d+(?:,\d+)?)\s?km\b/g, (_m, n: string) => {
      metres.push(fmt(Number(n.replace(',', '.')) * 1000));
      return ' ';
    });
    text = text.replace(/(\d+(?:,\d+)?)\s?cm\b/g, (_m, n: string) => {
      metres.push(`${fmt(Number(n.replace(',', '.')))}cm`);
      return ' ';
    });
    text = text.replace(/(\d+(?:,\d+)?)\s?m\b/g, (_m, n: string) => {
      metres.push(fmt(Number(n.replace(',', '.'))));
      return ' ';
    });
  }
  const numbers = text.match(/\d+d\d+|\d+/g) ?? [];
  return { numbers, metres, length: fullText(s).length };
}

function dice(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 && b.length === 0) return 0.5;
  const counts = new Map<string, number>();
  for (const x of a) counts.set(x, (counts.get(x) ?? 0) + 1);
  let common = 0;
  for (const y of b) {
    const n = counts.get(y) ?? 0;
    if (n > 0) {
      common += 1;
      counts.set(y, n - 1);
    }
  }
  return (2 * common) / (a.length + b.length);
}

function levenshteinSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  if (m === 0 || n === 0) return 0;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    const cur = [i];
    for (let j = 1; j <= n; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

export function similarity(fr: ParsedSpell, en: ParsedSpell, enName: string): number {
  const f = features(fr);
  const e = features(en);
  const ratio = f.length / e.length;
  const lengthScore = Math.max(0, 1 - Math.abs(Math.log(ratio / 1.18)) / 0.7);
  const nameScore = levenshteinSimilarity(foldKey(fr.title), foldKey(enName));
  return (
    0.45 * dice(f.numbers, e.numbers) + 0.3 * dice(f.metres, e.metres) + 0.1 * lengthScore + 0.15 * nameScore
  );
}

/** Minimum-cost assignment (rows -> columns) of a square cost matrix, Hungarian algorithm O(n^3). */
export function assign(cost: readonly (readonly number[])[]): number[] {
  const n = cost.length;
  const INF = 1e9;
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(n + 1).fill(0);
  const p = new Array<number>(n + 1).fill(0);
  const way = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= n; i += 1) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(n + 1).fill(INF);
    const used = new Array<boolean>(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= n; j += 1) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j += 1) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }
  const result = new Array<number>(n).fill(-1);
  for (let j = 1; j <= n; j += 1) result[p[j] - 1] = j - 1;
  return result;
}

export interface EnglishEntry {
  slug: string;
  name: string;
  parsed: ParsedSpell;
}

export interface MatchRow {
  fr: ParsedSpell;
  en: EnglishEntry;
  how: 'unique-signature' | 'score' | 'manual';
  score: number;
  /** Gap between the chosen score and the best alternative for this French spell. */
  margin: number;
}

export interface MatchResult {
  rows: MatchRow[];
  /** Pairs chosen by score that are not clear-cut (margin to the runner-up too small): each needs a manual entry. */
  unresolved: { fr: string; chosen: string; score: number; margin: number; group: number }[];
  errors: string[];
}

/** A pair chosen by score closer than this to the runner-up needs a manual entry. */
export const MIN_MARGIN = 0.08;

export function matchSpells(
  frSpells: readonly ParsedSpell[],
  enEntries: readonly EnglishEntry[],
  manual: Readonly<Record<string, string>>,
): MatchResult {
  const errors: string[] = [];
  const rows: MatchRow[] = [];
  const unresolved: MatchResult['unresolved'] = [];
  const bySlug = new Map(enEntries.map((e) => [e.slug, e]));
  const takenSlugs = new Set<string>();
  const manualRows = new Map<string, EnglishEntry>();
  for (const [title, slug] of Object.entries(manual)) {
    const en = bySlug.get(slug);
    const fr = frSpells.find((s) => s.title === title);
    if (!en) errors.push(`manual match: unknown slug "${slug}"`);
    else if (!fr) errors.push(`manual match: unknown French title "${title}"`);
    else if (takenSlugs.has(slug)) errors.push(`manual match: slug "${slug}" used twice`);
    else {
      takenSlugs.add(slug);
      manualRows.set(title, en);
    }
  }

  const frGroups = new Map<string, ParsedSpell[]>();
  const enGroups = new Map<string, EnglishEntry[]>();
  for (const s of frSpells) {
    const key = signature(s);
    frGroups.set(key, [...(frGroups.get(key) ?? []), s]);
  }
  for (const e of enEntries) {
    const key = signature(e.parsed);
    enGroups.set(key, [...(enGroups.get(key) ?? []), e]);
  }
  for (const key of new Set([...frGroups.keys(), ...enGroups.keys()])) {
    const nf = frGroups.get(key)?.length ?? 0;
    const ne = enGroups.get(key)?.length ?? 0;
    if (nf !== ne) errors.push(`signature group ${key}: ${nf} French vs ${ne} English`);
  }
  if (errors.length > 0) return { rows, unresolved, errors };

  let groupNo = 0;
  for (const [key, frList] of frGroups) {
    groupNo += 1;
    const enAll = enGroups.get(key) ?? [];
    const manualInGroup = frList.filter((f) => manualRows.has(f.title));
    const fixedSlugs = new Set(manualInGroup.map((f) => manualRows.get(f.title)?.slug));
    for (const f of manualInGroup) {
      const en = manualRows.get(f.title);
      if (en && signature(en.parsed) !== key) errors.push(`manual match "${f.title}" -> ${en.slug}: signatures differ`);
      if (en) rows.push({ fr: f, en, how: 'manual', score: similarity(f, en.parsed, en.name), margin: 0 });
    }
    const frFree = frList.filter((f) => !manualRows.has(f.title));
    const enFree = enAll.filter((e) => !fixedSlugs.has(e.slug));
    if (frFree.length === 0) continue;
    if (frFree.length === 1) {
      rows.push({ fr: frFree[0], en: enFree[0], how: 'unique-signature', score: 1, margin: 1 });
      continue;
    }
    const scores = frFree.map((f) => enFree.map((e) => similarity(f, e.parsed, e.name)));
    const picked = assign(scores.map((r) => r.map((x) => 1 - x)));
    frFree.forEach((f, i) => {
      const j = picked[i];
      const best = scores[i][j];
      const others = scores[i].filter((_, k) => k !== j);
      const margin = best - (others.length > 0 ? Math.max(...others) : 0);
      rows.push({ fr: f, en: enFree[j], how: 'score', score: best, margin });
      if (margin < MIN_MARGIN) {
        unresolved.push({ fr: f.title, chosen: enFree[j].slug, score: best, margin, group: groupNo });
      }
    });
  }
  return { rows, unresolved, errors };
}
