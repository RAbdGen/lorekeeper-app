import type { HeadingNode, SrdDoc } from '../origins/docs.ts';
import { findHeading, isHeading, loadDoc, splitAt, untilHeading } from '../origins/docs.ts';
import { layout52, type Node } from '../origins/flow.ts';
import { buildVocabulary, Joiner, type ParseNotes } from '../parseChapter.ts';
import { squash, type Vocabulary } from '../textUtils.ts';

/**
 * Reads the Equipment chapter of a SRD 5.2.1 PDF with the shared readers
 * (`../origins/docs.ts`). Text sections come out as nodes; the tables that
 * span both columns (Weapons, Armor) are read from the raw items by
 * `tables.ts`, because the node reader works column by column.
 */

export type Lang = 'en' | 'fr';

export interface EquipmentDoc extends SrdDoc {
  lang: Lang;
  vocab: Vocabulary;
  joiner: Joiner;
  /** Nodes of the chapter (heading excluded). */
  chapter: Node[];
  /** Current position, for the messages of the joiner. */
  where: { value: string };
}

export const CHAPTER: Record<Lang, string> = { en: 'Equipment', fr: 'Équipement' };

export function loadEquipmentDoc(lang: Lang, pdfPath: string, notes: ParseNotes): EquipmentDoc {
  const doc = loadDoc(`equipment-${lang}`, pdfPath, layout52(lang), notes);
  const vocab = buildVocabulary(doc.lines);
  const where = { value: doc.id };
  const joiner = new Joiner(vocab, notes, () => where.value);
  const start = findHeading(doc.nodes, 1, CHAPTER[lang]);
  if (start < 0) throw new Error(`${doc.id}: chapter "${CHAPTER[lang]}" not found`);
  return { ...doc, lang, vocab, joiner, chapter: untilHeading(doc.nodes, start, 1), where };
}

/** The sections (level-2 headings) of the chapter, by title. */
export function sectionsOf(doc: EquipmentDoc): Map<string, Node[]> {
  const out = new Map<string, Node[]>();
  for (const s of splitAt(doc.chapter, 2)) {
    if (out.has(s.heading.text)) throw new Error(`${doc.id}: section "${s.heading.text}" met twice`);
    out.set(s.heading.text, s.body);
  }
  return out;
}

export function section(sections: Map<string, Node[]>, title: string, doc: EquipmentDoc): Node[] {
  const found = sections.get(title);
  if (!found) throw new Error(`${doc.id}: section "${title}" not found (${[...sections.keys()].join(', ')})`);
  return found;
}

export const headingsOf = (nodes: readonly Node[], level: number): HeadingNode[] => nodes.filter((n): n is HeadingNode => isHeading(n) && n.level === level);

export { squash };
