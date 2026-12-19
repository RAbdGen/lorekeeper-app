/**
 * Builds the embedded SRD 5.2.1 spell data: `npm run srd:build`.
 *
 * Needs Node >= 22.18 (runs TypeScript directly) and poppler's `pdftohtml`
 * (see scripts/srd/README.md). Output: src/data/srd-spells.json (+ .meta.json).
 *
 * The script fails (exit code 1, nothing written) when a check fails.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { SrdSpellInput } from '../../src/db/spells.ts';
import { buildVocabulary, chapterLines, EN, FR, parseChapter, type ParseNotes, type ParsedSpell } from './parseChapter.ts';
import { matchSpells, signature, type EnglishEntry } from './match.ts';
import { refineParagraphs } from './paragraphs.ts';
import { readPdfLines } from './pdfLayout.ts';
import {
  CACHE_DIR,
  EN_JSON,
  EN_PDF,
  FIVE_E_DATABASE_SHA,
  FR_PDF,
  fetchPinned,
  sha256Of,
} from './sources.ts';
import { foldKey } from './textUtils.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT_DIR = join(ROOT, 'src', 'data');
export const SRD_VERSION = '5.2.1';
export const EXPECTED_TOTAL = 339;
export const EXPECTED_BY_LEVEL = [27, 57, 57, 42, 34, 38, 31, 20, 17, 16];

interface JsonSpell {
  index: string;
  name: string;
  level: number;
  school: { index: string };
  classes: { index: string }[];
  ritual: boolean;
  concentration: boolean;
  components: string[];
  material?: string;
  casting_time: string;
  description: string;
}

/** Patterns that betray a parsing accident: hyphen at line end, double space, blank line. */
const ODD = /-\n|  |\n\n/;

/** First control, soft-hyphen, private-use, ligature or replacement character of a text (checked by code point). */
function oddCodePoint(text: string): string | null {
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    const control = (c < 0x20 && c !== 0x0a) || c === 0xad || c === 0xfffd;
    const privateUse = c >= 0xe000 && c <= 0xf8ff;
    const ligature = c >= 0xfb00 && c <= 0xfb06;
    if (control || privateUse || ligature) return `U+${c.toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return null;
}

const report: string[] = [];
const failures: string[] = [];
const log = (line = '') => report.push(line);
const check = (ok: boolean, message: string) => {
  if (!ok) failures.push(message);
  log(`  [${ok ? 'ok' : 'FAIL'}] ${message}`);
};

function countBy<T>(items: readonly T[], key: (item: T) => string | number): Map<string | number, number> {
  const map = new Map<string | number, number>();
  for (const item of items) map.set(key(item), (map.get(key(item)) ?? 0) + 1);
  return map;
}

function parsePdf(pdf: string, lang: typeof EN | typeof FR, notes: ParseNotes) {
  const lines = readPdfLines(pdf, join(CACHE_DIR, `${lang.code}-layout`));
  const vocab = buildVocabulary(chapterLines(lines, lang));
  return {
    spells: parseChapter(lines, lang, vocab, notes),
    /** Parses again with the short-line rule on for the given titles. */
    reparse: (titles: ReadonlySet<string>) => parseChapter(lines, lang, vocab, { guessedHyphens: [], warnings: [] }, titles),
  };
}

/** English PDF blocks <-> 5e-database entries: by name, then by metadata for the one garbled title. */
function linkEnglish(pdf: readonly ParsedSpell[], json: readonly JsonSpell[]): EnglishEntry[] {
  const byName = new Map(json.map((j) => [foldKey(j.name), j]));
  const used = new Set<string>();
  const entries: EnglishEntry[] = [];
  const rest: ParsedSpell[] = [];
  for (const p of pdf) {
    const j = byName.get(foldKey(p.title));
    if (j && !used.has(j.index)) {
      used.add(j.index);
      entries.push({ slug: j.index, name: j.name, parsed: p });
    } else rest.push(p);
  }
  const left = json.filter((j) => !used.has(j.index));
  for (const p of rest) {
    const candidates = left.filter(
      (j) =>
        !used.has(j.index) &&
        j.level === p.level &&
        j.school.index === p.school &&
        [...p.classes].sort().join() === j.classes.map((c) => c.index).sort().join(),
    );
    if (candidates.length === 1) {
      used.add(candidates[0].index);
      entries.push({ slug: candidates[0].index, name: candidates[0].name, parsed: p });
      log(`  note: PDF title "${p.title}" (garbled small caps) linked to "${candidates[0].name}" by level/school/classes`);
    } else failures.push(`English PDF block "${p.title}" (p.${p.page}) has no 5e-database entry`);
  }
  return entries;
}

function paragraphs(text: string | null): string[] {
  return text ? text.split('\n') : [];
}
const plainCount = (text: string | null): number =>
  paragraphs(text).filter((l) => !l.startsWith('| ') && !l.startsWith('> ')).length;
const kindCount = (text: string | null, prefix: string): number =>
  paragraphs(text).filter((l) => l.startsWith(prefix)).length;

async function main(): Promise<void> {
  log('SRD spell build');
  log(`  5e-database commit ${FIVE_E_DATABASE_SHA}`);
  const sink = (line: string) => log(`  ${line}`);
  const jsonPath = await fetchPinned(EN_JSON, sink);
  const enPdf = await fetchPinned(EN_PDF, sink);
  const frPdf = await fetchPinned(FR_PDF, sink);

  const json: JsonSpell[] = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const notes: ParseNotes = { guessedHyphens: [], warnings: [] };
  const enPdfParse = parsePdf(enPdf, EN, notes);
  const enParsed = enPdfParse.spells;
  const frParsed = parsePdf(frPdf, FR, notes).spells;

  log('');
  log('Counts');
  check(json.length === EXPECTED_TOTAL, `5e-database: ${json.length} spells (expected ${EXPECTED_TOTAL})`);
  check(enParsed.length === EXPECTED_TOTAL, `English PDF: ${enParsed.length} spells`);
  check(frParsed.length === EXPECTED_TOTAL, `French PDF: ${frParsed.length} spells`);
  for (const [label, list] of [
    ['5e-database', json.map((j) => j.level)],
    ['English PDF', enParsed.map((s) => s.level)],
    ['French PDF', frParsed.map((s) => s.level)],
  ] as const) {
    const counts = countBy(list, (l) => l);
    const actual = EXPECTED_BY_LEVEL.map((_, level) => counts.get(level) ?? 0);
    check(actual.join(',') === EXPECTED_BY_LEVEL.join(','), `${label} per level 0..9: ${actual.join(', ')}`);
  }
  check(notes.warnings.length === 0, `parser warnings: ${notes.warnings.length}${notes.warnings.length ? `\n      ${notes.warnings.join('\n      ')}` : ''}`);
  if (failures.length > 0) return finish();

  log('');
  log('English: PDF text against 5e-database metadata');
  const entries = linkEnglish(enParsed, json);
  check(entries.length === EXPECTED_TOTAL, `${entries.length} English PDF blocks linked to a slug`);
  const slugs = new Set(entries.map((e) => e.slug));
  check(slugs.size === EXPECTED_TOTAL, `${slugs.size} distinct slugs`);
  const jsonBySlug = new Map(json.map((j) => [j.index, j]));
  let breaksAdded = 0;
  let breaksUnplaced = 0;
  for (const e of entries) {
    const j = jsonBySlug.get(e.slug);
    if (!j) continue;
    const refined = refineParagraphs(e.parsed.description, j.description);
    e.parsed.description = refined.text;
    breaksAdded += refined.added;
    breaksUnplaced += refined.unplaced;
  }
  log(`  info: English paragraph breaks completed from 5e-database: ${breaksAdded} added, ${breaksUnplaced} not found in the PDF text`);
  let jsonMismatch = 0;
  const jsonDefects: { components: number; material: number; flags: string[] } = { components: 0, material: 0, flags: [] };
  for (const e of entries) {
    const j = jsonBySlug.get(e.slug);
    const p = e.parsed;
    if (!j) continue;
    const problems: string[] = [];
    if (p.level !== j.level) problems.push(`level ${p.level} vs ${j.level}`);
    if (p.school !== j.school.index) problems.push(`school ${p.school} vs ${j.school.index}`);
    if ([...p.classes].sort().join() !== j.classes.map((c) => c.index).sort().join()) problems.push('classes');
    if (p.ritual !== j.ritual) jsonDefects.flags.push(`${e.slug}: ritual ${j.ritual} in 5e-database, ${p.ritual} in the PDF`);
    if (p.concentration !== j.concentration) {
      jsonDefects.flags.push(`${e.slug}: concentration ${j.concentration} in 5e-database, ${p.concentration} in the PDF`);
    }
    const v = j.components.includes('V');
    const s = j.components.includes('S');
    const m = j.components.includes('M');
    if (p.components.verbal !== v || p.components.somatic !== s || p.components.material !== m) jsonDefects.components += 1;
    if (foldKey(p.material ?? '') !== foldKey(j.material ?? '')) jsonDefects.material += 1;
    if (problems.length > 0) {
      jsonMismatch += 1;
      failures.push(`${e.slug}: PDF and 5e-database disagree: ${problems.join(', ')}`);
    }
  }
  check(jsonMismatch === 0, `level, school and classes identical in PDF and 5e-database (${jsonMismatch} differences)`);
  for (const flag of jsonDefects.flags) log(`  info: 5e-database error, PDF kept (English and French PDFs agree): ${flag}`);
  log(
    `  info: 5e-database defects fixed by taking the PDF: components wrong or empty for ${jsonDefects.components} spells, material text altered for ${jsonDefects.material}; its descriptions also lose table rows, hyphens and dashes, and some contain text from a neighbouring spell`,
  );

  log('');
  log('French -> English matching');
  const manualPath = join(HERE, 'manualMatches.json');
  const manual: Record<string, string> = JSON.parse(readFileSync(manualPath, 'utf8'));
  const result = matchSpells(frParsed, entries, manual);
  for (const error of result.errors) failures.push(error);
  check(result.errors.length === 0, `signature groups agree between languages (${result.errors.length} errors)`);
  if (result.errors.length > 0) return finish();
  const how = countBy(result.rows, (r) => r.how);
  log(
    `  ${result.rows.length} pairs: ${how.get('unique-signature') ?? 0} by unique signature, ${how.get('score') ?? 0} by score, ${how.get('manual') ?? 0} manual`,
  );
  check(result.unresolved.length === 0, `no ambiguous pair left (${result.unresolved.length})`);
  for (const u of result.unresolved) log(`      ${u.fr} -> ${u.chosen} score=${u.score.toFixed(2)} margin=${u.margin.toFixed(2)}`);
  const scored = result.rows.filter((r) => r.how === 'score');
  log('  pairs chosen by score (French -> English, score, margin to the runner-up):');
  for (const r of [...scored].sort((a, b) => a.margin - b.margin)) {
    log(`      ${r.fr.title} -> ${r.en.slug}  ${r.score.toFixed(2)}  ${r.margin.toFixed(2)}`);
  }
  const frSlugs = new Set(result.rows.map((r) => r.en.slug));
  check(frSlugs.size === EXPECTED_TOTAL, `every English spell has a French translation (${frSlugs.size}/${EXPECTED_TOTAL})`);

  // English paragraphs that the French layout (indented first lines) shows but 5e-database does not:
  // retry those spells with the short-line rule, keep the result only if it gives the French count.
  const short = new Set(result.rows.filter((r) => plainCount(r.fr.description) > plainCount(r.en.parsed.description)).map((r) => r.en.parsed.title));
  if (short.size > 0) {
    const again = new Map(enPdfParse.reparse(short).map((p) => [p.title, p]));
    let fixed = 0;
    for (const r of result.rows) {
      const candidate = again.get(r.en.parsed.title);
      if (!short.has(r.en.parsed.title) || !candidate) continue;
      const j = jsonBySlug.get(r.en.slug);
      const text = j ? refineParagraphs(candidate.description, j.description).text : candidate.description;
      if (plainCount(text) === plainCount(r.fr.description)) {
        r.en.parsed.description = text;
        fixed += 1;
      }
    }
    log(`  info: English paragraph count completed with the short-line rule for ${fixed} of ${short.size} spells where French has more paragraphs`);
  }

  log('');
  log('French / English consistency');
  let structure = 0;
  const structureLines: string[] = [];
  const softLines: string[] = [];
  let metaDiff = 0;
  for (const r of result.rows) {
    const f = r.fr;
    const e = r.en.parsed;
    if (
      f.level !== e.level ||
      f.school !== e.school ||
      [...f.classes].sort().join() !== [...e.classes].sort().join() ||
      signature(f) !== signature(e)
    ) {
      metaDiff += 1;
      failures.push(`${r.en.slug}: FR and EN differ in level, school, classes, components, ritual or concentration`);
    }
    // Hard: what a parser accident would break (a missing paragraph, table, stat block or list).
    const problems: string[] = [];
    if ((f.higherLevels === null) !== (e.higherLevels === null)) problems.push('higher-level paragraph');
    if (kindCount(f.description, '> ') !== kindCount(e.description, '> ')) problems.push(`stat lines ${kindCount(f.description, '> ')}/${kindCount(e.description, '> ')}`);
    if (kindCount(f.description, '• ') !== kindCount(e.description, '• ')) problems.push(`bullets ${kindCount(f.description, '• ')}/${kindCount(e.description, '• ')}`);
    if ((kindCount(f.description, '| ') === 0) !== (kindCount(e.description, '| ') === 0)) problems.push('table in one language only');
    if (problems.length > 0) {
      structure += 1;
      structureLines.push(`      ${r.en.slug}: ${problems.join(', ')}`);
    }
    // Soft: paragraph breaks and table rows can differ by one when a paragraph is not indented or a cell wraps.
    const soft: string[] = [];
    const pf = plainCount(f.description);
    const pe = plainCount(e.description);
    if (pf !== pe) soft.push(`paragraphs ${pf}/${pe}`);
    if (kindCount(f.description, '| ') !== kindCount(e.description, '| ')) soft.push(`table rows ${kindCount(f.description, '| ')}/${kindCount(e.description, '| ')}`);
    if (paragraphs(f.higherLevels).length !== paragraphs(e.higherLevels).length) soft.push('higher-level lines');
    if (soft.length > 0) softLines.push(`      ${r.en.slug}: ${soft.join(', ')} (French/English)`);
  }
  check(metaDiff === 0, `same level, school, classes, components, ritual and concentration in both languages (${metaDiff} differences)`);
  check(structure === 0, `same structure (higher-level paragraph, stat block lines, bullets, presence of a table) in both languages: ${structure} differences`);
  for (const line of structureLines) log(line);
  log(`  info: ${softLines.length} spells whose paragraph or table-row count differs between languages (cosmetic: a paragraph break the PDF layout does not show, or a wrapped table cell):`);
  for (const line of softLines) log(line);

  // ---- assemble
  const spells: SrdSpellInput[] = result.rows
    .map((r) => {
      const e = r.en.parsed;
      const text = (p: ParsedSpell, name: string) => ({
        name,
        castingTime: p.castingTime,
        range: p.range,
        material: p.material,
        duration: p.duration,
        description: p.description,
        higherLevels: p.higherLevels,
      });
      return {
        slug: r.en.slug,
        level: e.level,
        school: e.school,
        ritual: e.ritual,
        concentration: e.concentration,
        components: e.components,
        classes: [...e.classes].sort(),
        translations: { en: text(e, r.en.name), fr: text(r.fr, r.fr.title) },
      } satisfies SrdSpellInput;
    })
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));

  const debugOut = process.argv.find((a) => a.startsWith('--debug-out='))?.slice('--debug-out='.length);
  if (debugOut) writeFileSync(debugOut, JSON.stringify(spells, null, 1));

  log('');
  log('Content checks');
  const empty: string[] = [];
  const oddChars: string[] = [];
  for (const s of spells) {
    if (s.classes.length === 0) empty.push(`${s.slug}: no class`);
    if (!s.components.verbal && !s.components.somatic && !s.components.material) empty.push(`${s.slug}: no component`);
    for (const [locale, t] of Object.entries(s.translations ?? {})) {
      for (const field of ['name', 'castingTime', 'range', 'duration', 'description'] as const) {
        if (!t || t[field].trim() === '') empty.push(`${s.slug}/${locale}: empty ${field}`);
      }
      if (t && s.components.material && (t.material === null || t.material.trim() === '')) empty.push(`${s.slug}/${locale}: material component without text`);
      if (t && !s.components.material && t.material !== null) empty.push(`${s.slug}/${locale}: material text without M`);
      const all = [t?.name, t?.castingTime, t?.range, t?.material, t?.duration, t?.description, t?.higherLevels]
        .filter((x): x is string => typeof x === 'string')
        .join('\n');
      const odd = ODD.exec(all);
      const code = oddCodePoint(all);
      if (code) oddChars.push(`${s.slug}/${locale}: character ${code}`);
      if (odd) oddChars.push(`${s.slug}/${locale}: ${JSON.stringify(odd[0])} in ...${JSON.stringify(all.slice(Math.max(0, odd.index - 25), odd.index + 15))}`);
      if (/^[a-z]/.test(t?.name ?? '') && locale === 'en') oddChars.push(`${s.slug}/${locale}: name starts in lower case`);
    }
  }
  check(empty.length === 0, `no empty mandatory field (${empty.length})${empty.length ? `\n      ${empty.join('\n      ')}` : ''}`);
  check(oddChars.length === 0, `no control character, ligature, soft hyphen, double space or blank line (${oddChars.length})${oddChars.length ? `\n      ${oddChars.join('\n      ')}` : ''}`);
  const unfinished: string[] = [];
  for (const s of spells) {
    for (const [locale, t] of Object.entries(s.translations ?? {})) {
      const lines = (t?.description ?? '').split('\n');
      const last = lines[lines.length - 1] ?? '';
      if (last.startsWith('| ') || last.startsWith('> ')) continue;
      if (!/[.!?:;)”]$/.test(last) && !t?.higherLevels) unfinished.push(`${s.slug}/${locale}`);
    }
  }
  log(`  info: ${unfinished.length} descriptions whose last paragraph has no final punctuation in the source PDF (kept as printed): ${unfinished.join(', ')}`);
  check(slugs.size === spells.length, 'slugs unique');
  check(spells.every((s) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.slug) && !s.slug.startsWith('custom-') && !s.slug.startsWith('imported-')), 'slugs valid for SRD rows');
  log(`  info: ${notes.guessedHyphens.length} line-end hyphens resolved without evidence in the vocabulary (soft hyphen assumed, reviewed by hand):`);
  for (const g of notes.guessedHyphens) log(`      ${g}`);

  if (failures.length > 0) return finish();

  // ---- write
  const body = JSON.stringify(spells);
  const hash = sha256Of(new TextEncoder().encode(body)).slice(0, 12);
  const version = `${SRD_VERSION}+${hash}`;
  const data = `{"version":${JSON.stringify(version)},"spells":${body}}\n`;
  const meta = {
    version,
    srdVersion: SRD_VERSION,
    spellCount: spells.length,
    sources: {
      englishText: {
        description: 'SRD_CC_v5.2.1.pdf (spells chapter), slugs and cross-checks from 5e-bits/5e-database',
        pdfSha256: EN_PDF.sha256,
        fiveEDatabaseCommit: FIVE_E_DATABASE_SHA,
        fiveEDatabaseFileSha256: EN_JSON.sha256,
      },
      frenchText: { description: 'FR_SRD_CC_v5.2.1.pdf (spells chapter)', pdfSha256: FR_PDF.sha256 },
    },
  };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'srd-spells.json'), data);
  writeFileSync(join(OUT_DIR, 'srd-spells.meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  log('');
  log(`Wrote src/data/srd-spells.json (${data.length} bytes, version ${version}) and srd-spells.meta.json`);
  finish();
}

function finish(): void {
  log('');
  log(failures.length === 0 ? 'RESULT: all checks passed' : `RESULT: ${failures.length} check(s) failed`);
  for (const f of failures) log(`  - ${f}`);
  console.log(report.join('\n'));
  if (failures.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.log(report.join('\n'));
  console.error(error);
  process.exitCode = 1;
});
