/**
 * Builds the embedded SRD origins (species, races, backgrounds, Origin feats
 * and subclasses, 2024 and 2014 rules): `npm run srd:origins`.
 *
 * Needs Node >= 22.18 and poppler's `pdftohtml` (see scripts/srd/origins/README.md).
 * Output: src/data/srd-origins.json (+ .meta.json). The script fails (exit
 * code 1, nothing written) when a check fails.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { SrdOriginsFile } from '../../../src/data/origins.ts';
import type { ParseNotes } from '../parseChapter.ts';
import { fetchPinned, sha256Of } from '../sources.ts';
import { foldKey } from '../textUtils.ts';
import { buildBackgrounds51, buildBackgrounds52, buildOriginFeats52 } from './backgrounds.ts';
import { escapeRe, loadDoc } from './docs.ts';
import { layout51, layout52 } from './flow.ts';
import { Report } from './report.ts';
import { EN_PDF_51, EN_PDF_52, FR_PDF_51, FR_PDF_52 } from './sources.ts';
import { buildRaces51, buildSpecies52, type SpellIndex } from './species.ts';
import { buildSubclasses51, buildSubclasses52 } from './subclasses.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const OUT_DIR = join(ROOT, 'src', 'data');
export const SRD_VERSIONS = '5.2.1+5.1';

interface SpellRow {
  slug: string;
  translations: { en: { name: string }; fr: { name: string } };
}

function loadSpellIndex(): SpellIndex {
  const file = JSON.parse(readFileSync(join(OUT_DIR, 'srd-spells.json'), 'utf8')) as { spells: SpellRow[] };
  const map = new Map(file.spells.map((s) => [foldKey(s.translations.en.name), { slug: s.slug, fr: s.translations.fr.name }]));
  return { bySlug: (name) => map.get(foldKey(name)) ?? null };
}

/** Every string of the output: [path, value]. */
function* strings(value: unknown, path: string): Generator<[string, string]> {
  if (typeof value === 'string') yield [path, value];
  else if (Array.isArray(value)) for (const [i, v] of value.entries()) yield* strings(v, `${path}[${i}]`);
  else if (value !== null && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* strings(v, `${path}.${k}`);
}

/** Patterns that betray a parsing accident. */
const ODD = [
  [/[­‐‑̶ ]/, 'soft hyphen, non-breaking space or odd dash'],
  [/[\u0000-\u0008\u000b-\u001f]/, 'control character'],
  [/ {2}/, 'double space'],
  [/\n\n|^\n|\n$/, 'blank line'],
  [/\p{L}-\n/u, 'hyphen at the end of a line'],
  [/ \n|\n /, 'space around a line break'],
  [/^\s|\s$/, 'leading or trailing space'],
] as const;

async function main(): Promise<void> {
  const report = new Report();
  const notes: ParseNotes = { guessedHyphens: [], warnings: [] };
  report.log('SRD origins build');
  const sink = (line: string) => report.log(`  ${line}`);
  report.section('Sources');
  const paths = {
    en52: await fetchPinned(EN_PDF_52, sink),
    fr52: await fetchPinned(FR_PDF_52, sink),
    en51: await fetchPinned(EN_PDF_51, sink),
    fr51: await fetchPinned(FR_PDF_51, sink),
  };
  const docs = {
    en52: loadDoc('en52', paths.en52, layout52('en'), notes),
    fr52: loadDoc('fr52', paths.fr52, layout52('fr'), notes),
    en51: loadDoc('en51', paths.en51, layout51('en'), notes),
    fr51: loadDoc('fr51', paths.fr51, layout51('fr'), notes),
  };
  const spells = loadSpellIndex();

  report.section('Species (SRD 5.2.1)');
  const species = buildSpecies52(docs.en52, docs.fr52, spells, notes, report);
  report.flushQuiet();
  report.section('Races (SRD 5.1)');
  const races = buildRaces51(docs.en51, docs.fr51, spells, notes, report);
  report.flushQuiet();
  report.section('Backgrounds and Origin feats');
  const backgrounds = [...buildBackgrounds52(docs.en52, docs.fr52, report), ...buildBackgrounds51(docs.en51, docs.fr51, report)];
  const originFeats = buildOriginFeats52(docs.en52, docs.fr52, report);
  report.flushQuiet();
  report.section('Subclasses (SRD 5.2.1)');
  const sub52 = buildSubclasses52(docs.en52, docs.fr52, report);
  report.flushQuiet();
  report.section('Subclasses (SRD 5.1)');
  const sub51 = buildSubclasses51(docs.en51, docs.fr51, report);
  report.flushQuiet();

  const file: SrdOriginsFile = {
    version: '',
    species: [...species, ...races],
    backgrounds,
    originFeats,
    subclasses: [...sub52, ...sub51],
  };

  report.section('Totals and consistency');
  const count = (list: { edition: string }[], edition: string) => list.filter((x) => x.edition === edition).length;
  report.check(count(file.species, '2024') === 9 && count(file.species, '2014') === 9, `species: ${count(file.species, '2024')} (2024) and ${count(file.species, '2014')} races (2014), 9 expected each`);
  const optionCounts = (edition: string) =>
    file.species
      .filter((s) => s.edition === edition && s.options.length > 0)
      .map((s) => `${s.id}:${s.options.length}`)
      .join(' ');
  report.check(
    optionCounts('2024') === 'dragonborn:10 elf:3 gnome:2 goliath:6 tiefling:3',
    `2024 options: ${optionCounts('2024')}`,
  );
  report.check(
    optionCounts('2014') === 'dwarf:1 elf:1 halfling:1 dragonborn:10 gnome:1',
    `2014 options: ${optionCounts('2014')}`,
  );
  report.check(count(file.backgrounds, '2024') === 4 && count(file.backgrounds, '2014') === 1, `backgrounds: ${count(file.backgrounds, '2024')} (2024) and ${count(file.backgrounds, '2014')} (2014), 4 and 1 expected`);
  report.check(file.originFeats.length === 4, `${file.originFeats.length} Origin feats, 4 expected`);
  report.check(count(file.subclasses, '2024') === 12 && count(file.subclasses, '2014') === 12, `subclasses: ${count(file.subclasses, '2024')} (2024) and ${count(file.subclasses, '2014')} (2014), 12 expected each`);
  // Every feat a background names exists.
  const featIds = new Set(file.originFeats.map((f) => f.id));
  report.check(
    file.backgrounds.every((b) => b.feat === null || featIds.has(b.feat.id)),
    'every feat named by a background is an Origin feat of the file',
  );
  // Ids unique within an edition.
  for (const [label, list] of [
    ['species', file.species],
    ['backgrounds', file.backgrounds],
    ['feats', file.originFeats],
    ['subclasses', file.subclasses],
  ] as const) {
    const keys = list.map((x) => `${x.edition}/${x.id}`);
    report.check(new Set(keys).size === keys.length, `${label}: ids unique within each edition`);
  }

  // No empty text, no accident of the extraction, nothing left untranslated.
  const empty: string[] = [];
  const odd: string[] = [];
  const same: string[] = [];
  const all = [...strings(file, '$')];
  for (const [path, value] of all) {
    if (path === '$.version') continue;
    if (value === '') empty.push(path);
    for (const [re, label] of ODD) if (re.test(value)) odd.push(`${path}: ${label}: ${JSON.stringify(value.slice(0, 60))}`);
  }
  const pairs = new Map<string, Record<string, string>>();
  for (const [path, value] of all) {
    const m = /^(.*)\.(en|fr)$/.exec(path);
    if (!m) continue;
    pairs.set(m[1], { ...pairs.get(m[1]), [m[2]]: value });
  }
  let lines = 0;
  const kindMismatch: string[] = [];
  const paraMismatch: string[] = [];
  const tableShape: string[] = [];
  for (const [path, p] of pairs) {
    if (p.en === undefined || p.fr === undefined) {
      report.fail(`${path}: only one language`);
      continue;
    }
    if (p.en === p.fr && p.en.length > 60) same.push(path);
    const le = p.en.split('\n');
    const lf = p.fr.split('\n');
    lines += le.length + lf.length;
    const kinds = (l: string[]) => [l.filter((x) => x.startsWith('| ')).length, l.filter((x) => x.startsWith('• ')).length];
    const shapes = (l: string[]) => {
      const out: number[][] = [];
      let run: number[] = [];
      for (const line of [...l, '']) {
        if (line.startsWith('| ')) run.push(line.slice(2).split(' | ').length);
        else if (run.length > 0) {
          out.push(run);
          run = [];
        }
      }
      return out;
    };
    const shapeEn = shapes(le);
    const shapeFr = shapes(lf);
    // Every row of a table has as many cells as its header, in both languages.
    const ragged = [...shapeEn, ...shapeFr].some((t) => new Set(t).size > 1);
    if (ragged || JSON.stringify(shapeEn.map((t) => [t.length, t[0]])) !== JSON.stringify(shapeFr.map((t) => [t.length, t[0]]))) {
      tableShape.push(`${path} (cells per row EN ${JSON.stringify(shapeEn)} FR ${JSON.stringify(shapeFr)})`);
    }
    if (JSON.stringify(kinds(le)) !== JSON.stringify(kinds(lf))) kindMismatch.push(`${path} (rows/bullets ${kinds(le)} vs ${kinds(lf)})`);
    if (le.length !== lf.length) paraMismatch.push(`${path} (${le.length} vs ${lf.length} lines)`);
  }
  report.check(empty.length === 0, `no empty field (${empty.length})${empty.length ? `\n      ${empty.join('\n      ')}` : ''}`);
  report.check(odd.length === 0, `no soft hyphen, control character, double space, blank line or hyphen at a line end (${odd.length})${odd.length ? `\n      ${odd.join('\n      ')}` : ''}`);
  report.check(same.length === 0, `no long text identical in both languages (${same.length})${same.length ? `\n      ${same.join('\n      ')}` : ''}`);
  report.check(kindMismatch.length === 0, `same number of table rows and bullets in both languages (${kindMismatch.length})${kindMismatch.length ? `\n      ${kindMismatch.join('\n      ')}` : ''}`);
  report.check(tableShape.length === 0, `every table has the same number of cells in each row and the same shape in both languages (${tableShape.length})${tableShape.length ? `\n      ${tableShape.join('\n      ')}` : ''}`);
  report.info(`${pairs.size} bilingual texts, ${lines} lines; ${paraMismatch.length} of them have a different number of paragraphs in French and English (paragraph breaks are best effort, see the README):`);
  for (const p of paraMismatch) report.log(`      ${p}`);
  // Hyphens at a line end: the whole PDFs are read, only the ones that ended up in the output matter.
  const corpus = ` ${all.map(([, v]) => v).join('\n').toLowerCase()} `;
  const relevant = new Set<string>();
  for (const g of notes.guessedHyphens) {
    const m = /: (.{0,14})\|(.{0,14}) ->/.exec(g);
    const left = /([\p{L}’']+)-$/u.exec(m?.[1] ?? '')?.[1]?.toLowerCase();
    const right = /^([\p{L}’']+)/u.exec(m?.[2] ?? '')?.[1]?.toLowerCase();
    if (!left || !right) continue;
    const soft = `${left}${right}`;
    const hard = `${left}-${right}`;
    const word = (w: string) => new RegExp(`[^\\p{L}’'-]${escapeRe(w)}[^\\p{L}’'-]`, 'u').test(corpus);
    if (word(soft)) relevant.add(`${left}-|${right}: written "${soft}"`);
    else if (word(hard)) relevant.add(`${left}-|${right}: written "${hard}"`);
  }
  report.info(`${notes.guessedHyphens.length} line-end hyphens of the PDFs resolved without evidence in the vocabulary, ${relevant.size} of them in the output (reviewed by hand):`);
  for (const g of [...relevant].sort()) report.log(`      ${g}`);
  for (const w of notes.warnings) report.log(`      warning: ${w}`);

  // Debugging aid: SRD_ORIGINS_DUMP=/some/file writes the data even when a check failed (never the committed file).
  if (process.env.SRD_ORIGINS_DUMP) writeFileSync(process.env.SRD_ORIGINS_DUMP, JSON.stringify(file, null, 1));

  if (report.failures.length === 0) {
    const body = JSON.stringify({ species: file.species, backgrounds: file.backgrounds, originFeats: file.originFeats, subclasses: file.subclasses });
    const hash = sha256Of(new TextEncoder().encode(body)).slice(0, 12);
    const version = `${SRD_VERSIONS}+${hash}`;
    const data = `{"version":${JSON.stringify(version)},${body.slice(1)}\n`;
    const meta = {
      version,
      srdVersions: ['5.2.1', '5.1'],
      counts: {
        species2024: count(file.species, '2024'),
        races2014: count(file.species, '2014'),
        backgrounds2024: count(file.backgrounds, '2024'),
        backgrounds2014: count(file.backgrounds, '2014'),
        originFeats: file.originFeats.length,
        subclasses2024: count(file.subclasses, '2024'),
        subclasses2014: count(file.subclasses, '2014'),
      },
      sources: {
        srd521English: { pdf: 'SRD_CC_v5.2.1.pdf', sha256: EN_PDF_52.sha256 },
        srd521French: { pdf: 'FR_SRD_CC_v5.2.1.pdf', sha256: FR_PDF_52.sha256 },
        srd51English: { pdf: 'SRD_CC_v5.1.pdf', sha256: EN_PDF_51.sha256 },
        srd51French: { pdf: 'SRD_CC_v5.1_FR.pdf', sha256: FR_PDF_51.sha256 },
      },
    };
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(join(OUT_DIR, 'srd-origins.json'), data);
    writeFileSync(join(OUT_DIR, 'srd-origins.meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
    report.log('');
    report.log(`Wrote src/data/srd-origins.json (${data.length} bytes, version ${version}) and srd-origins.meta.json`);
  }
  report.log('');
  report.log(report.failures.length === 0 ? 'RESULT: all checks passed' : `RESULT: ${report.failures.length} check(s) failed`);
  for (const f of report.failures) report.log(`  - ${f.split('\n')[0]}`);
  console.log(report.lines.join('\n'));
  if (report.failures.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
