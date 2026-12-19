import type { Lang } from './docs.ts';

/**
 * Last clean-up of the texts, and what the text checks of `../classes/text.ts`
 * (patterns of a reading accident) find and is right as it is, reviewed by
 * hand against the printed pages. Each entry must still be met, or the build
 * says it is stale.
 */

/** A superscript that the text layer prints as a plain digit. Each fix must be met exactly `count` times. */
export const TEXT_FIXES: { lang: Lang; from: RegExp; to: string; count: number; what: string }[] = [
  { lang: 'fr', from: / m3(?![\p{L}\p{N}])/gu, to: ' m³', count: 7, what: 'cubic metres (m³ is printed with a superscript, p. 102, 104 and 106)' },
];

export class Cleaner {
  readonly used = new Map<string, number>();

  clean(text: string, lang: Lang): string {
    let out = text;
    for (const f of TEXT_FIXES) {
      if (f.lang !== lang) continue;
      const found = out.match(f.from)?.length ?? 0;
      if (found > 0) this.used.set(f.what, (this.used.get(f.what) ?? 0) + found);
      out = out.replace(f.from, f.to);
    }
    return out;
  }
}

/** Two words that also exist as one. */
export const SPLIT_OK: Record<Lang, string[]> = {
  en: ['has ten'],
  fr: ['de voir', 'quel que'],
};

/** Rare words that happen to be made of two frequent ones ("first|half"). */
export const GLUED_OK: Record<Lang, string[]> = {
  en: ['af|fixed', 'burst|ing', 'do|use', 'do|using', 'foot|wear', 'hand|written', 'make|up', 'un|doing'],
  fr: ['augmen|tés', 'contre|façon', 'coût|eux', 'dé|faire', 'dé|tour', 'ex|trait', 'nécessaire|ment', 'survie|nt'],
};

/** A lone letter that is a sign: the French text writes "3 m x 3 m" for a square. */
export const LONE_OK: string[] = ['3 m x 3 m', '1,50 m x 1,50 m'];

/** Ends of paragraphs that the PDF prints without a final stop. */
export const UNFINISHED_OK: string[] = [];

/** Words joined over a line end although neither spelling is printed elsewhere in the PDF. */
export const REVIEWED_HYPHENS: string[] = [
  'cosmetics', 'costumes', 'cérémonielle', 'demand', 'dispose', 'dulcimer', 'extinguish', 'impressionnantes', 'insuffisamment', 'lentille',
  'l’éclairage', 'maquiller', 'nutrition', 'proposées', 'précaution', 'reflecting', 'souterrain', 'tabard', 'tombée', 'traverse',
];
