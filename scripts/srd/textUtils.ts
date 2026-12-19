/**
 * Text helpers shared by the PDF parser and the checks.
 */

/** Words (letters, digits, inner apostrophes and hyphens) of a text. */
export function wordsOf(text: string): string[] {
  return text.match(/[\p{L}\p{N}]+(?:[’'\-–][\p{L}\p{N}]+)*/gu) ?? [];
}

/**
 * Vocabulary of words seen in the document outside of line-end hyphenation.
 * It decides whether `lors-` + `qu’elle` is the soft split of "lorsqu’elle"
 * or `au-` + `delà` the real hyphen of "au-delà".
 */
export class Vocabulary {
  private readonly words = new Set<string>();

  add(text: string): void {
    for (const w of wordsOf(text)) this.words.add(w.toLowerCase());
  }

  has(word: string): boolean {
    return this.words.has(word.toLowerCase());
  }
}

export interface HyphenDecision {
  /** Text of the join, without the line break. */
  text: string;
  /** False when neither form is in the vocabulary (soft hyphen assumed). */
  certain: boolean;
}

/** Compounds whose hyphen is real but that the vocabulary cannot prove (found by reviewing the guesses). */
const KEEP_HYPHEN = new Set(['long-dead', 'nine-course', 'sous-bois', 'self-expression']);

/**
 * Joins `left` (ending with "-") and `right` (the next line). Returns the
 * joined text and whether the choice was backed by the vocabulary.
 */
export function joinHyphenated(left: string, right: string, vocab: Vocabulary): HyphenDecision {
  const stem = left.slice(0, -1);
  const lastWord = /[\p{L}\p{N}’'\-–]+$/u.exec(stem)?.[0] ?? '';
  const nextWord = /^[\p{L}\p{N}’'\-–]+/u.exec(right)?.[0] ?? '';
  const soft = `${lastWord}${nextWord}`;
  const hard = `${lastWord}-${nextWord}`;
  if (lastWord === '' || nextWord === '') return { text: `${left} ${right}`, certain: false };
  // "5-foot-" + "radius": a hyphen next to a number is never a soft hyphen.
  if (/\d/.test(lastWord) || /^\d/.test(nextWord) || KEEP_HYPHEN.has(hard.toLowerCase())) {
    return { text: `${left}${right}`, certain: true };
  }
  const softKnown = vocab.has(soft);
  const hardKnown = vocab.has(hard);
  if (hardKnown && !softKnown) return { text: `${left}${right}`, certain: true };
  if (softKnown && !hardKnown) return { text: `${stem}${right}`, certain: true };
  if (softKnown && hardKnown) return { text: `${stem}${right}`, certain: false };
  // Unknown either way: capitalised right-hand side or a short stem suggests a real hyphen.
  if (/^\p{Lu}/u.test(nextWord)) return { text: `${left}${right}`, certain: false };
  return { text: `${stem}${right}`, certain: false };
}

export function ucfirst(text: string): string {
  return text.length === 0 ? text : text[0].toLocaleUpperCase() + text.slice(1);
}

/** Collapses whitespace and trims. */
export function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Lower-case, accent-free, apostrophe-free key for comparing names and words. */
export function foldKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
