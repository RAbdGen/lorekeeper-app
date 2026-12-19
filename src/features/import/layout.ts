import type { PdfTextItem } from './pdfText';
import { normalizeText } from '../spells/normalize';

/**
 * Geometry helpers to read a printed form: values sit next to (or above) their
 * labels, never in reading order. Coordinates are those of `PdfTextItem`
 * (points, y grows downwards).
 */

export interface Box extends PdfTextItem {
  /** Right edge. */
  x2: number;
}

export function toBoxes(items: readonly PdfTextItem[]): Box[] {
  return items.map((i) => ({ ...i, x2: i.x + i.width }));
}

/** Label comparison key: lower case, no accents, no apostrophes, single spaces. */
export const labelKey = normalizeText;

export function findLabel(items: readonly Box[], text: string, accept?: (b: Box) => boolean): Box | undefined {
  const key = labelKey(text);
  return items.find((b) => labelKey(b.str) === key && (accept ? accept(b) : true));
}

export function overlapsX(a: Box, b: Box, slack = 2): boolean {
  return a.x < b.x2 + slack && a.x2 > b.x - slack;
}

/** Items above `label` (within `maxDist` points) sharing some of its width, nearest first. */
export function above(items: readonly Box[], label: Box, maxDist = 30): Box[] {
  return items
    .filter((b) => b !== label && label.y - b.y >= 1 && label.y - b.y <= maxDist && overlapsX(b, label))
    .sort((a, b) => b.y - a.y || a.x - b.x);
}

/**
 * A run that is a form label rather than a value: upper case, and no bigger
 * than the label it is compared with (values are printed larger than their
 * label). An empty field leaves the label of the row above as the nearest text.
 */
function looksLikeLabel(b: Box, label: Box): boolean {
  const text = b.str.trim();
  return text === text.toUpperCase() && /[A-Za-z\u00c0-\u024f]/.test(text) && b.fontSize <= label.fontSize + 0.05;
}

/**
 * The text of the line directly above `label`, all runs of that line that share its width.
 * Null when the field is empty: the nearest line is then the label of the row above
 * (never returned as a value).
 */
export function valueAbove(items: readonly Box[], label: Box | undefined, maxDist = 30): string | null {
  if (!label) return null;
  const candidates = above(items, label, maxDist);
  if (candidates.length === 0) return null;
  const y = candidates[0].y;
  const row = candidates.filter((b) => Math.abs(b.y - y) <= 2).sort((a, b) => a.x - b.x);
  if (row.every((b) => looksLikeLabel(b, label))) return null;
  return row
    .filter((b) => !looksLikeLabel(b, label))
    .map((b) => b.str)
    .join(' ')
    .trim();
}

/** Items on the same row as `ref` (baselines within `dy`). */
export function sameRow(items: readonly Box[], ref: Box, dy = 3): Box[] {
  return items.filter((b) => b !== ref && Math.abs(b.y - ref.y) <= dy);
}

/** Text of the nearest run to the right of `ref` on its row. */
export function rightOf(items: readonly Box[], ref: Box | undefined, dy = 3): string | null {
  if (!ref) return null;
  const next = sameRow(items, ref, dy)
    .filter((b) => b.x >= ref.x2 - 1)
    .sort((a, b) => a.x - b.x)[0];
  return next ? next.str.trim() : null;
}

/** Text of the nearest run to the left of `ref` on its row. */
export function leftOf(items: readonly Box[], ref: Box | undefined, dy = 3): string | null {
  if (!ref) return null;
  const prev = sameRow(items, ref, dy)
    .filter((b) => b.x2 <= ref.x + 1)
    .sort((a, b) => b.x2 - a.x2)[0];
  return prev ? prev.str.trim() : null;
}

/** Lines (top to bottom) of the items, each line joined left to right. */
export function lines(items: readonly Box[], dy = 2.5): { y: number; text: string }[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: { y: number; boxes: Box[] }[] = [];
  for (const b of sorted) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.y - b.y) <= dy) last.boxes.push(b);
    else out.push({ y: b.y, boxes: [b] });
  }
  return out.map((l) => ({
    y: l.y,
    text: l.boxes
      .sort((a, b) => a.x - b.x)
      .map((b) => b.str)
      .join(' ')
      .replace(/\s+([.,)])/g, '$1')
      .replace(/\(\s+/g, '(')
      .replace(/\s+/g, ' ')
      .trim(),
  }));
}

/** Thousands separators seen on sheets: space, no-break and thin spaces, dot, comma, apostrophe. */
const SEPARATOR = /[\s   .,'’]/;
const THOUSANDS = new RegExp(`^-?\\d{1,3}(?:${SEPARATOR.source}\\d{3})+$`);

/**
 * Signed integer as printed on a sheet (`+3`, `-1`, `−1`, `12`, and with
 * thousands separators: `6 500`, `1,250`, `1.250`), or null. A decimal such as
 * `1,5` is not an integer.
 */
export function toInt(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/−/g, '-').replace(/^\+/, '');
  if (/^-?\d+$/.test(s)) return Number(s);
  if (THOUSANDS.test(s)) return Number(s.replace(new RegExp(SEPARATOR.source, 'g'), ''));
  return null;
}

export function inRegion(b: Box, r: { x1?: number; x2?: number; y1?: number; y2?: number }): boolean {
  return (
    (r.x1 === undefined || b.x >= r.x1) &&
    (r.x2 === undefined || b.x < r.x2) &&
    (r.y1 === undefined || b.y > r.y1) &&
    (r.y2 === undefined || b.y < r.y2)
  );
}
