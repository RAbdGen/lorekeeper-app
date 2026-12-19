import { wordsOf } from '../textUtils.ts';
import type { Lang } from './docs.ts';

/**
 * Last clean-up of the texts, and the patterns that betray a reading accident.
 */

/**
 * Spaces that are in the text layer of the PDF but not on the printed page (an unused hyphenation point), found by
 * `splitWords` and checked on the page. Each one must be met exactly `count` times.
 */
export const TEXT_LAYER_FIXES: { lang: Lang; from: string; to: string; count: number; page: string }[] = [
  { lang: 'en', from: '“Meta magic Options”', to: '“Metamagic Options”', count: 1, page: 'p. 66' },
  { lang: 'en', from: 'Short sword', to: 'Shortsword', count: 2, page: 'p. 47 and 61' },
];

export class Cleaner {
  readonly used = new Map<string, number>();

  clean(text: string, lang: Lang): string {
    let out = text;
    // An em dash at the end of a line: the English text has no space around it.
    if (lang === 'en') out = out.replace(/(\S)— (?=\S)/g, '$1—');
    for (const f of TEXT_LAYER_FIXES) {
      if (f.lang !== lang) continue;
      const parts = out.split(f.from);
      if (parts.length > 1) this.used.set(f.from, (this.used.get(f.from) ?? 0) + parts.length - 1);
      out = parts.join(f.to);
    }
    return out;
  }
}

/** Patterns that betray a parsing accident, in any text. */
export const ODD: [RegExp, string][] = [
  [/[\u00ad\u2010\u2011\u0336\u00a0\u202f\u200b\ufffd]/, 'soft hyphen, non-breaking space or odd character'],
  [/[\u0000-\u0009\u000b-\u001f\u007f]/, 'control character'],
  [/ {2}/, 'double space'],
  [/\n\n|^\n|\n$/, 'blank line'],
  [/\p{L}-\n|\p{L}- \p{L}/u, 'hyphen of a cut word'],
  [/ \n|\n /, 'space around a line break'],
  [/^\s|\s$/, 'leading or trailing space'],
  [/[^\p{L}\p{N}\p{M} \n.,;:!?()'’“”«»—–\-+×/%•|œ…]/u, 'unexpected character'],
  [/ [.,)”]|[(“] /, 'space before or after punctuation'],
  [/[.,;:!?”][\p{L}“(]/u, 'missing space after punctuation'],
  [/\p{L}[(“]|[)]\p{L}/u, 'missing space around parentheses or quotes'],
  [/\p{Ll}\p{Lu}/u, 'glued words (capital inside a word)'],
  [/\p{L}\d|\d\p{L}/u, 'letter next to a digit'],
];

/** "2d6", "d20", "1er", "6e", "D20": letters next to digits that are meant. */
export const DIGIT_WORDS = /\b(?:\d*[dD]\d+s?|1er|\d+e|\d+m)\b/g;

/** English and French one-letter words; any other lone letter is a stray (a sidebar capital, a cut word). */
export const LONE_LETTER: Record<Lang, RegExp> = {
  en: /(?:^|[ \n“])(?![aAI](?:[ ,.]|$))\p{L}(?=[ \n,.;])/u,
  fr: /(?:^|[ \n«])(?![aAàÀyY](?:[ ,.]|$))(?![mGMP][ \n,.;)])\p{L}(?=[ \n,.;])/u,
};

/** Adjacent words that the same document also prints as one word: the text layer may have cut it. */
export function splitWords(text: string, vocab: { has(word: string): boolean }): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    for (const m of line.matchAll(/(?<![\p{L}\p{N}’'-])([\p{L}’']+) (?=([\p{L}’']+))/gu)) {
      if (m[1].length + m[2].length >= 6 && vocab.has(`${m[1]}${m[2]}`)) out.push(`${m[1]} ${m[2]}`);
    }
  }
  return out;
}

/** Words met once or twice in the whole document that two frequent words, put together, would make. */
export function gluedWords(text: string, counts: ReadonlyMap<string, number>): string[] {
  const out: string[] = [];
  for (const raw of wordsOf(text)) {
    const w = raw.toLowerCase();
    if (w.length < 5 || !/^\p{L}+$/u.test(w) || (counts.get(w) ?? 0) > 2) continue;
    for (let k = 2; k <= w.length - 2; k += 1) {
      if ((counts.get(w.slice(0, k)) ?? 0) >= 8 && (counts.get(w.slice(k)) ?? 0) >= 8) {
        out.push(`${w.slice(0, k)}|${w.slice(k)}`);
        break;
      }
    }
  }
  return out;
}

export function wordCounts(texts: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of texts) for (const w of wordsOf(t)) counts.set(w.toLowerCase(), (counts.get(w.toLowerCase()) ?? 0) + 1);
  return counts;
}

// ---------------------------------------------------------------------------
// Reviewed by hand against the printed pages: what the checks above find and is right as it is.
// ---------------------------------------------------------------------------

/** Two words that also exist as one. */
export const SPLIT_OK: Record<Lang, string[]> = { en: [], fr: ['par tout'] };

/** Rare words that happen to be made of two frequent ones ("first|half"). */
export const GLUED_OK: Record<Lang, string[]> = {
  en: [
    'add|ing', 'addition|ally', 'after|ward', 'be|cause', 'be|half', 'do|ing', 'fall|ing', 'gain|ing', 'hold|ing', 'in|active', 'know|ing',
    'learn|ing', 'per|form', 'regain|ing', 'some|times', 'spend|ing', 'succeed|ing', 'touch|ing', 'up|per',
  ],
  fr: ['active|ment', 'ces|sez', 'fiélon|ne', 'par|don', 'sur|vie', 'toute|fois'],
};

/** Ends of paragraphs that the PDF prints without a final stop. */
export const UNFINISHED_OK: string[] = [
  // Monk, Martial Arts: the two bullets.
  'Simple Melee weapons',
  'Martial Melee weapons that have the Light property',
  'Les armes courantes de corps à corps',
  'Les armes de guerre de corps à corps dotées de la propriété Légère',
];

/** Texts whose paragraphs are not cut alike in both PDFs. */
export const PARAGRAPHS_DIFFER: string[] = [];

/** Words joined over a line end although neither spelling is printed elsewhere in the PDF. */
export const REVIEWED_HYPHENS: string[] = [
  'abiding', 'agrémenter', 'battlefield', 'bouillonnante', 'culminated', 'dénicher', 'détectez', 'forgiveness', 'greataxes', 'halberds',
  'intervene', 'penitence', 'permission', 'silhouette', 'subtilement', 'transgresse',
];
