import type { LocalizedText } from './origins';

/**
 * Names of the books an index entry can come from (`book` of `official-index.json`). A book that is not here
 * is shown by its slug, and `npm run check:index` warns about it: add its name here.
 */
export const OFFICIAL_BOOKS: Readonly<Record<string, LocalizedText>> = {
  'phb-2014': { en: "Player's Handbook (2014)", fr: 'Manuel des joueurs (2014)' },
  'phb-2024': { en: "Player's Handbook (2024)", fr: 'Manuel des joueurs (2024)' },
};

/** The name of a book in `locale`, else its slug. */
export function bookName(book: string, locale: 'en' | 'fr'): string {
  const name = OFFICIAL_BOOKS[book];
  return name ? name[locale] : book;
}
