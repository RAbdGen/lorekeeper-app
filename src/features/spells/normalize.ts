/** Apostrophe look-alikes: ' ‘ ’ ʼ ′ ` ´ */
const APOSTROPHES = /['‘’ʼ′`´]/g;
const COMBINING_MARKS = /[̀-ͯ]/g;

/** Used when the engine has no `String.prototype.normalize`: the accents of French and the usual Latin spellings. */
const ACCENT_FALLBACK: Record<string, string> = {
  à: 'a', á: 'a', â: 'a', ä: 'a', ã: 'a', å: 'a',
  ç: 'c',
  è: 'e', é: 'e', ê: 'e', ë: 'e',
  ì: 'i', í: 'i', î: 'i', ï: 'i',
  ñ: 'n',
  ò: 'o', ó: 'o', ô: 'o', ö: 'o', õ: 'o',
  ù: 'u', ú: 'u', û: 'u', ü: 'u',
  ý: 'y', ÿ: 'y',
};

function stripAccents(value: string): string {
  try {
    return value.normalize('NFD').replace(COMBINING_MARKS, '');
  } catch {
    return value.replace(/[à-ÿ]/g, (c) => ACCENT_FALLBACK[c] ?? c);
  }
}

/**
 * Key used to compare names and search terms: lower case, without accents,
 * with ligatures expanded (œ, æ), without apostrophes of any kind ("Otto's"
 * and "Otto’s" both give "ottos"), hyphens and runs of spaces collapsed.
 */
export function normalizeText(value: string): string {
  return stripAccents(value.toLowerCase())
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(APOSTROPHES, '')
    .replace(/[-‐-―]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Words of a search query, normalised. An empty query gives no token. */
export function searchTokens(query: string): string[] {
  const normalized = normalizeText(query);
  return normalized === '' ? [] : normalized.split(' ');
}
