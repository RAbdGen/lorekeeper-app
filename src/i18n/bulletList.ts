/** A list to put in a sentence: each item on its own line when there are several. */
export const bulletList = (items: readonly string[]): string => (items.length > 1 ? items.map((item) => `\n• ${item}`).join('') : (items[0] ?? ''));
