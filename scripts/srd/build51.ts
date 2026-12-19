/**
 * Builds the embedded SRD 5.1 spell data (2014 rules): `npm run srd:build:51`.
 *
 * Same prerequisites and conventions as `build.ts` (Node >= 22.18, poppler's
 * `pdftohtml`, see scripts/srd/README.md). Output: src/data/srd51-spells.json
 * (+ .meta.json). The script fails (exit code 1, nothing written) when a check fails.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { SrdSpellInput } from '../../src/db/spells.ts';
import type { ParseNotes, ParsedSpell } from './parseChapter.ts';
import { cleanLines, EN51, FR51, parseChapter51, parseSpellLists, vocabularyOf, type Layout51 } from './parseChapter51.ts';
import { matchSpells, signature, type EnglishEntry } from './match.ts';
import { refineParagraphs } from './paragraphs.ts';
import { readPdfLines } from './pdfLayout.ts';
import { CACHE_DIR, EN51_JSON, EN51_PDF, FIVE_E_DATABASE_SHA, FR51_PDF, fetchPinned, sha256Of } from './sources.ts';
import { foldKey } from './textUtils.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT_DIR = join(ROOT, 'src', 'data');
export const SRD_VERSION = '5.1';
/** Prefix of the slugs of 2014 SRD spells: `srd51-fireball` is the 2014 Fireball, `fireball` the 2024 one. */
export const SLUG_PREFIX = 'srd51-';
export const EXPECTED_TOTAL = 319;
export const EXPECTED_BY_LEVEL = [24, 49, 54, 42, 31, 37, 31, 20, 16, 15];

/** An entry of 5e-database `src/2014/en/5e-SRD-Spells.json` (only the fields used here). */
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
  range: string;
  duration: string;
  desc: string[];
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
    const strayHyphen = c === 0x2010 || c === 0x2011;
    if (control || privateUse || ligature || strayHyphen) return `U+${c.toString(16).toUpperCase().padStart(4, '0')}`;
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

function parsePdf(pdf: string, layout: Layout51, notes: ParseNotes) {
  const lines = cleanLines(readPdfLines(pdf, join(CACHE_DIR, `${layout.code}51-layout`)));
  const lists = parseSpellLists(lines, layout);
  const vocab = vocabularyOf(lines, layout);
  return { lists, spells: parseChapter51(lines, layout, vocab, notes, lists) };
}

/** English PDF blocks <-> 5e-database entries, by name then by level/school/classes. */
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
      log(`  note: PDF title "${p.title}" linked to 5e-database "${candidates[0].name}" by level/school/classes`);
    } else failures.push(`English PDF block "${p.title}" (p.${p.page}) has no 5e-database entry`);
  }
  return entries;
}

const paragraphs = (text: string | null): string[] => (text ? text.split('\n') : []);
const plainCount = (text: string | null): number =>
  paragraphs(text).filter((l) => !l.startsWith('| ') && !l.startsWith('> ')).length;
const kindCount = (text: string | null, prefix: string): number =>
  paragraphs(text).filter((l) => l.startsWith(prefix)).length;

async function main(): Promise<void> {
  log('SRD 5.1 spell build');
  log(`  5e-database commit ${FIVE_E_DATABASE_SHA}`);
  const sink = (line: string) => log(`  ${line}`);
  const jsonPath = await fetchPinned(EN51_JSON, sink);
  const enPdf = await fetchPinned(EN51_PDF, sink);
  const frPdf = await fetchPinned(FR51_PDF, sink);

  const json: JsonSpell[] = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const notes: ParseNotes = { guessedHyphens: [], warnings: [] };
  const en = parsePdf(enPdf, EN51, notes);
  const fr = parsePdf(frPdf, FR51, notes);
  const enParsed = en.spells;
  const frParsed = fr.spells;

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
  check(en.lists.size === EXPECTED_TOTAL, `English "Spell Lists" chapter names ${en.lists.size} distinct spells`);
  check(fr.lists.size === EXPECTED_TOTAL, `French "Listes de sorts" chapter names ${fr.lists.size} distinct spells`);
  for (const [label, spells] of [
    ['English', enParsed],
    ['French', frParsed],
  ] as const) {
    const noClass = spells.filter((s) => s.classes.length === 0).map((s) => s.title);
    check(noClass.length === 0, `${label}: every spell found in a class list${noClass.length ? ` (missing: ${noClass.join(', ')})` : ''}`);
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
  let jsonMismatch = 0;
  const divergences = { school: [] as string[], classes: [] as string[], header: [] as string[], material: 0 };
  const infos: string[] = [];
  let breaksPdfOnly = 0;
  for (const e of entries) {
    const j = jsonBySlug.get(e.slug);
    const p = e.parsed;
    if (!j) continue;
    const problems: string[] = [];
    if (p.level !== j.level) problems.push(`level ${p.level} vs ${j.level}`);
    if (p.ritual !== j.ritual) problems.push(`ritual ${p.ritual} vs ${j.ritual}`);
    if (p.concentration !== j.concentration) problems.push(`concentration ${p.concentration} vs ${j.concentration}`);
    const v = j.components.includes('V');
    const s = j.components.includes('S');
    const m = j.components.includes('M');
    if (p.components.verbal !== v || p.components.somatic !== s || p.components.material !== m) problems.push('components');
    // 5e-database holds the older web text of the SRD 5.1: its school, classes and header wording differ in places
    // from the CC PDF (the licensed text, in which English and French agree). Listed, not enforced.
    if (p.school !== j.school.index) divergences.school.push(`${e.slug}: ${p.school} (PDF) vs ${j.school.index}`);
    if ([...p.classes].sort().join() !== j.classes.map((c) => c.index).sort().join()) {
      divergences.classes.push(`${e.slug}: ${[...p.classes].sort().join('+')} (PDF) vs ${j.classes.map((c) => c.index).sort().join('+')}`);
    }
    const sameText = (a: string, b: string) => foldKey(a) === foldKey(b);
    if (!sameText(p.castingTime, j.casting_time)) divergences.header.push(`${e.slug}: casting time "${p.castingTime}" vs "${j.casting_time}"`);
    if (!sameText(p.range, j.range)) divergences.header.push(`${e.slug}: range "${p.range}" vs "${j.range}"`);
    const duration = j.concentration ? j.duration.replace(/^concentration,?\s*/i, '') : j.duration;
    if (!sameText(p.duration, duration)) divergences.header.push(`${e.slug}: duration "${p.duration}" vs "${j.duration}"`);
    if (!sameText((p.material ?? '').replace(/\s*gp\b/g, 'gp'), (j.material ?? '').replace(/\.$/, '').replace(/\s*gp\b/g, 'gp'))) divergences.material += 1;
    // Paragraph structure of the description against the JSON "desc" array (tables and lists aside).
    const jsonParas = j.desc.filter((l) => !l.startsWith('|') && !l.startsWith('- ')).length;
    if (plainCount(p.description) !== jsonParas) {
      breaksPdfOnly += 1;
      infos.push(`${e.slug}: ${plainCount(p.description)} paragraphs in the PDF, ${jsonParas} in 5e-database`);
    }
    if (problems.length > 0) {
      jsonMismatch += 1;
      failures.push(`${e.slug}: PDF and 5e-database disagree: ${problems.join('; ')}`);
    }
  }
  check(jsonMismatch === 0, `level, ritual, concentration and V/S/M components agree with 5e-database (${jsonMismatch} differences)`);
  log(
    `  info: where the CC PDF and the older 5e-database text differ (PDF kept; English and French PDFs agree, see below): school ${divergences.school.length}, classes ${divergences.classes.length}, casting time / range / duration wording ${divergences.header.length}, material text ${divergences.material}`,
  );
  for (const line of [...divergences.school, ...divergences.classes]) log(`      ${line}`);
  log(`  info: ${breaksPdfOnly} spells whose paragraph count differs from 5e-database (it splits paragraphs and merges list items differently):`);
  for (const line of infos) log(`      ${line}`);
  let missed = 0;
  const missedSlugs: string[] = [];
  for (const e of entries) {
    const j = jsonBySlug.get(e.slug);
    if (!j) continue;
    const added = refineParagraphs(e.parsed.description, j.desc.join('\n')).added;
    if (added > 0) missedSlugs.push(`${e.slug} (${added})`);
    missed += added;
  }
  log(`  info: ${missed} paragraph breaks of 5e-database fall inside a PDF paragraph (checked by hand: it splits mid-paragraph): ${missedSlugs.join(', ')}`);
  if (failures.length > 0) return finish();

  log('');
  log('French -> English matching');
  const manual: Record<string, string> = JSON.parse(readFileSync(join(HERE, 'manualMatches51.json'), 'utf8'));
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
  log('  pairs chosen by score (French -> English, score, margin to the runner-up):');
  for (const r of [...result.rows.filter((x) => x.how === 'score')].sort((a, b) => a.margin - b.margin)) {
    log(`      ${r.fr.title} -> ${r.en.slug}  ${r.score.toFixed(2)}  ${r.margin.toFixed(2)}`);
  }
  const frSlugs = new Set(result.rows.map((r) => r.en.slug));
  check(frSlugs.size === EXPECTED_TOTAL, `every English spell has a French translation (${frSlugs.size}/${EXPECTED_TOTAL})`);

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
    const problems: string[] = [];
    if ((f.higherLevels === null) !== (e.higherLevels === null)) problems.push('higher-level paragraph');
    if (kindCount(f.description, '• ') !== kindCount(e.description, '• ')) problems.push(`bullets ${kindCount(f.description, '• ')}/${kindCount(e.description, '• ')}`);
    if (kindCount(f.description, '| ') !== kindCount(e.description, '| ')) problems.push(`table rows ${kindCount(f.description, '| ')}/${kindCount(e.description, '| ')}`);
    if (plainCount(f.description) !== plainCount(e.description)) problems.push(`paragraphs ${plainCount(f.description)}/${plainCount(e.description)}`);
    if (paragraphs(f.higherLevels).length !== paragraphs(e.higherLevels).length) problems.push('higher-level lines');
    if (problems.length > 0) {
      structure += 1;
      structureLines.push(`      ${r.en.slug}: ${problems.join(', ')} (French/English)`);
    }
    // The wording of a paragraph differs between languages, its numbers do not much: keep a soft watch.
    if (Math.abs(f.description.length / Math.max(1, e.description.length) - 1.18) > 0.6) {
      softLines.push(`      ${r.en.slug}: French text ${(f.description.length / Math.max(1, e.description.length)).toFixed(2)} times the English length`);
    }
  }
  check(metaDiff === 0, `same level, school, classes, components, ritual and concentration in both languages (${metaDiff} differences)`);
  check(structure === 0, `same structure (higher-level paragraph, bullets, table rows, paragraphs) in both languages: ${structure} differences`);
  for (const line of structureLines) log(line);
  log(`  info: ${softLines.length} spells whose French/English text length ratio is unusual:`);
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
        slug: `${SLUG_PREFIX}${r.en.slug}`,
        edition: '2014',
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
      if (!/[.!?:;)”»]$/.test(last) && !t?.higherLevels) unfinished.push(`${s.slug}/${locale}`);
    }
  }
  log(`  info: ${unfinished.length} descriptions whose last paragraph has no final punctuation in the source PDF (kept as printed): ${unfinished.join(', ')}`);
  check(slugs.size === spells.length, 'slugs unique');
  check(
    spells.every((s) => /^srd51-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.slug) && !s.slug.startsWith('custom-') && !s.slug.startsWith('imported-')),
    'slugs valid for SRD rows (srd51- prefix)',
  );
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
    edition: '2014',
    spellCount: spells.length,
    sources: {
      englishText: {
        description: 'SRD_CC_v5.1.pdf (spells chapter and class spell lists), slugs and cross-checks from 5e-bits/5e-database',
        pdfSha256: EN51_PDF.sha256,
        fiveEDatabaseCommit: FIVE_E_DATABASE_SHA,
        fiveEDatabaseFileSha256: EN51_JSON.sha256,
      },
      frenchText: { description: 'SRD_CC_v5.1_FR.pdf (spells chapter and class spell lists)', pdfSha256: FR51_PDF.sha256 },
    },
  };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'srd51-spells.json'), data);
  writeFileSync(join(OUT_DIR, 'srd51-spells.meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  log('');
  log(`Wrote src/data/srd51-spells.json (${data.length} bytes, version ${version}) and srd51-spells.meta.json`);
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
