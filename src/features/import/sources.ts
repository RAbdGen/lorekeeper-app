import { AIDEDD_SHEET_2014_SOURCE_ID, parseAideddSheet2014 } from './aideddSheet2014';
import { PdfTextError, extractPdfText, type PdfPageText } from './pdfText';
import { ImportError, type ImportSource } from './types';

/** Reads a PDF into positioned text, turning the reader's errors into import errors. */
export function readPdfPages(bytes: Uint8Array): PdfPageText[] {
  try {
    return extractPdfText(bytes);
  } catch (e) {
    if (e instanceof PdfTextError) {
      if (e.code === 'encrypted') throw new ImportError('encrypted', e.message);
      if (e.code === 'unsupported' || e.code === 'no_text') throw new ImportError('unsupported', e.message);
      throw new ImportError('unreadable', e.message);
    }
    throw new ImportError('unreadable', e instanceof Error ? e.message : String(e));
  }
}

/** "Feuille de personnage" PDF printed from the AideDD 2014 builder. */
export const aideddSheet2014PdfSource: ImportSource = {
  id: AIDEDD_SHEET_2014_SOURCE_ID,
  mimeTypes: ['application/pdf'],
  async parse(bytes) {
    const pages = readPdfPages(bytes);
    try {
      return parseAideddSheet2014(pages);
    } catch (e) {
      if (e instanceof ImportError) throw e;
      // A bug in the parser, not a bad file: logged, and reported as its own error (never "read failed").
      console.error('[import] unexpected failure while parsing the sheet', e, e instanceof Error ? e.stack : '');
      throw new ImportError('parseFailed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    }
  },
};

/**
 * Sources offered by the "Import" button. The XML import (AideDD Creator
 * 2024, format 0.8) will add its own `ImportSource` here and nothing else
 * changes: the review screen only knows `ImportedCharacterDraft`.
 */
export const IMPORT_SOURCES: readonly ImportSource[] = [aideddSheet2014PdfSource];

export function importMimeTypes(): string[] {
  return [...new Set(IMPORT_SOURCES.flatMap((s) => s.mimeTypes))];
}

/** Picks the source that can read a file; today the only one. */
export function sourceForFile(): ImportSource {
  return IMPORT_SOURCES[0];
}
