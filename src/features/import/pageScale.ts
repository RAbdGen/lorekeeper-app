import { labelKey } from './layout';
import type { PdfPageText } from './pdfText';
import { ImportError } from './types';

/**
 * Print scale of a sheet. The parser's thresholds (font sizes, x/y regions)
 * are in points at 100 %: a sheet printed at 90 % or 110 % ("Fit to page",
 * a custom scale) would match none of them. The scale is measured from the
 * font size of the form's own labels, which the printer scales like the rest,
 * then every coordinate and size is brought back to 100 % before parsing.
 *
 * Only the scale is corrected, not a shift: a browser scales around the
 * origin of the printable area, and a margin (a sheet printed with margins
 * instead of "None") is not detected. A4 and Letter pages differ by a few
 * points in layout and are handled by the parser's own tolerances.
 */

/** Labels of page 1 and their font size on the form at 100 % (points). */
const REFERENCE_LABELS: readonly (readonly [string, number])[] = [
  ['NOM DU PERSONNAGE', 5.4],
  ['CLASSE & NIVEAU', 5.4],
  ['HISTORIQUE', 5.4],
  ['RACE', 5.4],
  ['ALIGNEMENT', 5.4],
  ["POINTS D'EXPÉRIENCE", 5.4],
  ['BONUS DE MAÎTRISE', 6],
  ['INITIATIVE', 6],
  ['VITESSE', 6],
  ['INSPIRATION', 6],
  ['JETS DE SAUVEGARDE', 6],
  ['COMPÉTENCES', 6],
  ['ATTAQUES ET INCANTATIONS', 6],
  ['ÉQUIPEMENT', 6],
  ['CAPACITÉS ET TRAITS', 6],
  ['MAÎTRISES ET LANGUES', 6],
];

/** Scales that a real print can plausibly have; outside, the sheet is refused. */
export const MIN_SHEET_SCALE = 0.6;
export const MAX_SHEET_SCALE = 1.5;

/** Below this deviation from 1, the pages are left exactly as they are. */
const IDENTITY_TOLERANCE = 0.01;

const REFERENCE_KEYS = new Map(REFERENCE_LABELS.map(([text, size]) => [labelKey(text), size]));

/**
 * Print scale of page 1 relative to 100 % (1 = reference), or null when no
 * label of the form could be measured. It is the median of the ratios
 * between the printed and the reference font size of each known label.
 */
export function measureSheetScale(pages: readonly PdfPageText[]): number | null {
  if (pages.length === 0) return null;
  const ratios: number[] = [];
  for (const item of pages[0].items) {
    const reference = REFERENCE_KEYS.get(labelKey(item.str));
    if (reference !== undefined && item.fontSize > 0) ratios.push(item.fontSize / reference);
  }
  if (ratios.length === 0) return null;
  ratios.sort((a, b) => a - b);
  const mid = Math.floor(ratios.length / 2);
  return ratios.length % 2 === 1 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2;
}

/** Rounds away the floating-point noise left by a division, so that values compare as at 100 %. */
const clean = (n: number): number => Math.round(n * 1000) / 1000;

/**
 * The pages at the reference scale. Unchanged when the scale is within 1 % of
 * 100 %; throws `ImportError('badScale')` when it is outside 0.6 to 1.5, or
 * when it cannot be measured.
 */
export function normalizeSheetScale(pages: readonly PdfPageText[]): PdfPageText[] {
  const scale = measureSheetScale(pages);
  if (scale === null || scale < MIN_SHEET_SCALE || scale > MAX_SHEET_SCALE) {
    throw new ImportError('badScale', `Sheet print scale out of range: ${scale === null ? 'unknown' : scale.toFixed(2)}`);
  }
  if (Math.abs(scale - 1) < IDENTITY_TOLERANCE) return [...pages];
  return pages.map((page) => ({
    ...page,
    width: clean(page.width / scale),
    height: clean(page.height / scale),
    items: page.items.map((i) => ({
      ...i,
      x: clean(i.x / scale),
      y: clean(i.y / scale),
      fontSize: clean(i.fontSize / scale),
      width: clean(i.width / scale),
    })),
    fills: page.fills.map((f) => ({
      ...f,
      x: clean(f.x / scale),
      y: clean(f.y / scale),
      width: clean(f.width / scale),
      height: clean(f.height / scale),
    })),
  }));
}
