/**
 * Builds the embedded SRD classes and feats (2024 rules): `npm run srd:classes`.
 *
 * Needs Node >= 22.18 and poppler's `pdftohtml`, like the other SRD builds (see
 * ../README.md), and the committed `srd-origins.json` and `srd-spells.json`,
 * which it only reads. Output: src/data/srd-classes.index.json,
 * srd-classes/<class>.json, srd-feats.json and srd-classes.meta.json. The
 * script fails (exit code 1, nothing written) when a check fails. The same
 * inputs give the same files, byte for byte.
 *
 * Only the Classes and Feats chapters are read. Subclasses, Origin feats and
 * class spell lists are already embedded: they are compared, then linked.
 *
 * Debugging aid: SRD_CLASSES_DUMP=/some/folder writes the data there even when
 * a check failed (never the committed files).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ABILITIES, type Ability } from '../../../src/rules/abilities.ts';
import type { SrdClassId } from '../../../src/rules/classes.ts';
import type { ClassIndexEntry, SrdClass } from '../../../src/data/classes.ts';
import type { LocalizedText, SrdOriginsFile } from '../../../src/data/origins.ts';
import { Report } from '../origins/report.ts';
import type { ParseNotes } from '../parseChapter.ts';
import { EN_PDF, FR_PDF, fetchPinned, sha256Of } from '../sources.ts';
import { foldKey } from '../textUtils.ts';
import { loadClassesDoc, readLetters, type ClassesDoc, type Lang } from './docs.ts';
import { mergeClass, mergeFeats, type Rules } from './merge.ts';
import { CLASSES, FEATS, FEATURE_OPTIONS, MISSING_FROM_SPELL_LIST, OPTION_LISTS, SIDEBARS, TABLE_ALIASES } from './names.ts';
import { markup, readClass, readFeats } from './read.ts';
import { Cleaner, DIGIT_WORDS, GLUED_OK, LONE_LETTER, ODD, PARAGRAPHS_DIFFER, REVIEWED_HYPHENS, SPLIT_OK, TEXT_LAYER_FIXES, UNFINISHED_OK, gluedWords, splitWords, wordCounts } from './text.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const OUT_DIR = join(ROOT, 'src', 'data');
const SRD_VERSION = '5.2.1';

/** `src/rules` is written for the bundler: its imports have no extension, which Node wants. */
async function loadRules(): Promise<Rules> {
  registerHooks({
    resolve(specifier, context, next) {
      const bare = /^\.\.?\//.test(specifier) && !/\.[a-z]+$/.test(specifier) && context.parentURL?.includes('/src/rules/');
      return next(bare ? `${specifier}.ts` : specifier, context);
    },
  });
  const [classes, hitPoints, proficiency, skills, spellcasting] = await Promise.all([
    import('../../../src/rules/classes.ts'),
    import('../../../src/rules/hitPoints.ts'),
    import('../../../src/rules/proficiency.ts'),
    import('../../../src/rules/skills.ts'),
    import('../../../src/rules/spellcasting.ts'),
  ]);
  return {
    CLASS_SPELLCASTING: classes.CLASS_SPELLCASTING,
    CLASS_HIT_DIE: hitPoints.CLASS_HIT_DIE,
    SKILL_IDS: skills.SKILL_IDS,
    proficiencyBonus: proficiency.proficiencyBonus,
    maxSpellSlots: spellcasting.maxSpellSlots,
  };
}

interface SpellRow {
  classes: string[];
  translations: Record<Lang, { name: string }>;
}

function* strings(value: unknown, path: string): Generator<[string, string]> {
  if (typeof value === 'string') yield [path, value];
  else if (Array.isArray(value)) for (const [i, v] of value.entries()) yield* strings(v, `${path}[${i}]`);
  else if (value !== null && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* strings(v, `${path}.${k}`);
}

/** Cells per row of each table of a text. */
function tableShapes(text: string): number[][] {
  const out: number[][] = [];
  let run: number[] = [];
  for (const line of [...text.split('\n'), '']) {
    if (line.startsWith('| ')) run.push(line.slice(2).split(' | ').length);
    else if (run.length > 0) {
      out.push(run);
      run = [];
    }
  }
  return out;
}

const detail = (list: readonly string[]): string => `(${list.length})${list.map((l) => `\n      ${l}`).join('')}`;

const SCORES = [15, 14, 13, 12, 10, 8];
const HEADERS = { en: /^Class Str\. Dex\. Con\. Int\. Wis\. Cha\.$/, fr: /^Classe For Dex Con Int Sag Cha$/ };

/** Both tables, read, checked (twelve classes, each a permutation of the six scores, same in both languages), by class. */
function checkStandardArrays(docs: Record<Lang, ClassesDoc>, report: Report): Record<SrdClassId, Record<Ability, number>> {
  const out = {} as Record<SrdClassId, Record<Ability, number>>;
  const read = { en: {} as Record<string, number[]>, fr: {} as Record<string, number[]> };
  for (const lang of ['en', 'fr'] as const) {
    const t = docs[lang].standardArray;
    report.check(HEADERS[lang].test(t.header), `${docs[lang].id} p.${t.page}: columns of the Standard Array table are "${t.header}", in the order of ABILITIES`);
    report.check(t.rows.length === 12, `${docs[lang].id}: ${t.rows.length} rows in the Standard Array table, 12 expected`);
    for (const r of t.rows) read[lang][r.name] = r.scores.map((x) => (/^\d+$/.test(x) ? Number(x) : NaN));
  }
  for (const def of CLASSES) {
    const en = read.en[def.en];
    const fr = read.fr[def.fr];
    report.check(en !== undefined && fr !== undefined, `class ${def.id}: a Standard Array row in both languages`);
    if (!en || !fr) continue;
    report.check(JSON.stringify([...en].sort((a, b) => b - a)) === JSON.stringify(SCORES), `class ${def.id}: the EN scores ${en.join(' ')} are 15, 14, 13, 12, 10, 8`);
    report.check(JSON.stringify(en) === JSON.stringify(fr), `class ${def.id}: same scores in both languages (EN ${en.join(' ')}, FR ${fr.join(' ')})`);
    out[def.id] = Object.fromEntries(ABILITIES.map((a, k) => [a, en[k]])) as Record<Ability, number>;
  }
  return out;
}

async function main(): Promise<void> {
  const report = new Report();
  const notes: ParseNotes = { guessedHyphens: [], warnings: [] };
  const cleaner = new Cleaner();
  report.log('SRD classes and feats build');
  report.section('Sources');
  const sink = (line: string) => report.log(`  ${line}`);
  const paths = { en: await fetchPinned(EN_PDF, sink), fr: await fetchPinned(FR_PDF, sink) };
  const rules = await loadRules();
  const origins = JSON.parse(readFileSync(join(OUT_DIR, 'srd-origins.json'), 'utf8')) as SrdOriginsFile;
  const spells = (JSON.parse(readFileSync(join(OUT_DIR, 'srd-spells.json'), 'utf8')) as { spells: SpellRow[] }).spells;
  report.info(`linked data: srd-origins.json ${origins.version}`);

  report.section('Reading of the PDFs');
  const docs = { en: loadClassesDoc('en', paths.en, notes), fr: loadClassesDoc('fr', paths.fr, notes) };
  for (const lang of ['en', 'fr'] as const) {
    const doc = docs[lang];
    const read = readLetters(doc);
    report.check(read === doc.rawLetters, `${doc.id}: ${doc.rawLetters} letters and digits on the pages, ${read} read (nothing lost, nothing read twice)`);
    report.check(doc.problems.length === 0, `${doc.id}: every value of the features tables is on the line of its level, under its column ${detail(doc.problems)}`);
    report.check(doc.levelTables.length === 12 && doc.traits.length === 12, `${doc.id}: ${doc.levelTables.length} features tables and ${doc.traits.length} traits boxes, 12 of each expected`);
    report.check(doc.sidebars.length === SIDEBARS.length, `${doc.id}: ${doc.sidebars.length} sidebars, ${SIDEBARS.length} expected`);
  }

  report.section('Standard Array by Class');
  const standardArrays = checkStandardArrays(docs, report);

  report.section('Classes');
  const ctx = { cleaner, report, rules, subclasses: origins.subclasses };
  const classes: SrdClass[] = [];
  for (const def of CLASSES) {
    try {
      const en = readClass(docs.en, def, cleaner);
      const fr = readClass(docs.fr, def, cleaner);
      classes.push(mergeClass(en, fr, ctx));
      for (const raw of [en, fr]) {
        // The French names wrap over several rows: the letters of the list are searched rather than its rows.
        const compact = (t: string) => foldKey(t).replace(/ /g, '');
        const letters = compact(raw.spells.join(''));
        const known = spells.filter((s) => s.classes.includes(def.id));
        const missing = known.filter((s) => !letters.includes(compact(s.translations[raw.lang].name))).map((s) => s.translations.en.name).sort();
        const expected = MISSING_FROM_SPELL_LIST.filter((m) => m.classes.includes(def.id)).map((m) => m.en);
        report.check(JSON.stringify(missing) === JSON.stringify(expected), `class ${def.id}: the spells of srd-spells.json are in the ${raw.lang} list of the class but for ${JSON.stringify(expected)}, missing: ${JSON.stringify(missing)}`, true);
        if (raw.lang === 'en') {
          const extra = raw.spells.filter((n) => !known.some((s) => foldKey(s.translations.en.name) === foldKey(n)));
          report.check(extra.length === 0, `class ${def.id}: every spell of the list is in srd-spells.json for that class${extra.length > 0 ? `, not: ${extra.join(', ')}` : ''}`, true);
        }
      }
    } catch (error) {
      report.fail(`class ${def.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  report.flushQuiet();
  report.check(classes.length === 12, `${classes.length} classes, 12 expected`);
  report.check(classes.every((c) => c.levels.length === 20), 'every class has 20 levels');
  for (const a of TABLE_ALIASES) report.info(`${a.lang} ${a.classId} level ${a.level}: the table prints "${a.table}", the heading "${a.heading}" (kept)`);
  for (const m of MISSING_FROM_SPELL_LIST) report.info(`${m.en}: its description names ${m.classes.join(', ')}, whose spell list lacks it (both PDFs)`);
  report.info('src/rules has no table of saving throws per class: they are only compared between both languages');

  report.section('Feats');
  const featsEn = readFeats(docs.en);
  const featsFr = readFeats(docs.fr);
  const feats = mergeFeats(featsEn.feats, featsFr.feats, ctx);
  const featRules: LocalizedText = { en: markup(featsEn.rules, 'en', cleaner), fr: markup(featsFr.rules, 'fr', cleaner) };
  for (const f of feats.filter((x) => x.entry.source === 'origins')) {
    const known = origins.originFeats.find((o) => o.edition === '2024' && o.id === f.entry.id);
    report.check(
      known !== undefined && known.name.en === f.entry.name.en && known.name.fr === f.entry.name.fr && known.text.en === f.text.en && known.text.fr === f.text.fr,
      `feat ${f.entry.id}: name and text of srd-origins.json are those of the PDFs`,
      true,
    );
  }
  report.flushQuiet();
  report.check(feats.length === 17 && FEATS.length === 17, `${feats.length} feats, 17 expected`);
  report.check(new Set(feats.map((f) => f.entry.id)).size === feats.length, 'feat ids unique');
  const featIds = new Set(feats.map((f) => f.entry.id));
  report.check(
    classes.every((c) => c.features.every((f) => f.feat === null || [f.feat.id, f.feat.recommended].every((x) => x === null || featIds.has(x)))),
    'every feat a class names exists',
  );
  report.check(
    Object.keys(FEATURE_OPTIONS).every((k) => classes.some((c) => c.features.some((f) => f.options && `${c.id}/${f.id}` === k))),
    `${Object.keys(FEATURE_OPTIONS).length} features with options`,
  );

  // --- Output files
  const texts = Object.fromEntries(feats.filter((f) => f.entry.source === 'feats').map((f) => [f.entry.id, f.text]));
  const indexClasses: ClassIndexEntry[] = classes.map((c) => ({
    id: c.id,
    edition: c.edition,
    name: c.name,
    primaryAbility: c.primaryAbility,
    standardArray: standardArrays[c.id],
    hitDie: c.hitDie,
    savingThrows: c.savingThrows,
    spellcasting: c.spellcasting,
    subclassLevel: c.subclassLevel,
    subclasses: c.subclasses,
    features: c.features.map((f) => ({ id: f.id, name: f.name, levels: f.levels, options: (f.options?.list ?? []).map((o) => ({ id: o.id, name: o.name })) })),
    optionLists: c.optionLists.map((l) => ({ id: l.id, name: l.name, options: l.options.map((o) => ({ id: o.id, name: o.name })) })),
    sidebars: c.sidebars.map((s) => ({ id: s.id, name: s.name })),
  }));
  const bodies: [string, Record<string, unknown>][] = [
    ['srd-classes.index.json', { classes: indexClasses, feats: feats.map((f) => f.entry) }],
    ...classes.map((c): [string, Record<string, unknown>] => [`srd-classes/${c.id}.json`, { class: c }]),
    ['srd-feats.json', { rules: featRules, texts }],
  ];

  report.section('Texts');
  // The index repeats what the other files hold: the texts are checked once.
  const all = bodies.slice(1).flatMap(([name, body]) => [...strings(body, name)]);
  const fields = all.filter(([path]) => /\.(en|fr)$/.test(path)).map(([path, value]) => ({ path, value, lang: path.slice(-2) as Lang }));
  const bad = { empty: [] as string[], odd: [] as string[], split: [] as string[], glued: [] as string[], lone: [] as string[], lines: [] as string[] };
  for (const [path, value] of all) if (value === '') bad.empty.push(path);
  const counts = { en: wordCounts(docs.en.lines.map((l) => l.text)), fr: wordCounts(docs.fr.lines.map((l) => l.text)) };
  const usedOk = new Set<string>();
  const unlessOk = (found: readonly string[], ok: readonly string[], path: string, into: string[]) => {
    for (const f of found) {
      if (ok.includes(f)) usedOk.add(f);
      else into.push(`${path}: ${f}`);
    }
  };
  for (const { path, value, lang } of fields) {
    const stripped = value.replace(DIGIT_WORDS, '0');
    for (const [re, label] of ODD) {
      const m = re.exec(label === 'letter next to a digit' ? stripped : value);
      if (m) bad.odd.push(`${path}: ${label}: ${JSON.stringify(value.slice(Math.max(0, m.index - 20), m.index + 20))}`);
    }
    // The packages of the starting equipment are named A, B and C.
    const lone = /\.equipment\.text\./.test(path) ? null : LONE_LETTER[lang].exec(value);
    if (lone) bad.lone.push(`${path}: ${JSON.stringify(value.slice(Math.max(0, lone.index - 20), lone.index + 20))}`);
    unlessOk(splitWords(value, docs[lang].vocab), SPLIT_OK[lang], path, bad.split);
    unlessOk(gluedWords(value, counts[lang]), GLUED_OK[lang], path, bad.glued);
    // Paragraphs of the long texts: a capital first, a sentence end last.
    if (!/\.text\.(en|fr)$|\.(levelOne|intro|rules)\.(en|fr)$|texts\.[a-z-]+\.(en|fr)$/.test(path) || /\.(prerequisite|armor|weapons|tools|equipment)\.text\./.test(path)) continue;
    const lines = value.split('\n');
    lines.forEach((l, k) => {
      if (l.startsWith('| ')) return;
      const caption = lines[k + 1]?.startsWith('| ') ?? false;
      const bullet = l.startsWith('• ');
      const body = bullet ? l.slice(2) : l;
      const ok = /^[\p{Lu}\d“«]/u.test(body) && (caption || /[.!?:]”?$/.test(body) || UNFINISHED_OK.some((u) => body.endsWith(u)));
      if (!ok) bad.lines.push(`${path}: ${JSON.stringify(`${body.slice(0, 30)} … ${body.slice(-30)}`)}`);
    });
  }
  report.check(bad.empty.length === 0, `no empty field ${detail(bad.empty)}`);
  report.check(bad.odd.length === 0, `no stray character, cut or glued word, odd spacing ${detail(bad.odd)}`);
  report.check(bad.lone.length === 0, `no lone letter ${detail(bad.lone)}`);
  report.check(bad.split.length === 0, `no word cut in two by the text layer ${detail(bad.split)}`);
  report.check(bad.glued.length === 0, `no two words printed as one ${detail(bad.glued)}`);
  report.check(bad.lines.length === 0, `every paragraph starts with a capital and ends a sentence (no mixed columns) ${detail(bad.lines)}`);
  const stale = [...SPLIT_OK.en, ...SPLIT_OK.fr, ...GLUED_OK.en, ...GLUED_OK.fr].filter((x) => !usedOk.has(x));
  report.check(stale.length === 0, `every reviewed exception is still met ${detail(stale)}`);
  for (const f of TEXT_LAYER_FIXES) {
    // The traits box and the texts are each read once.
    const n = cleaner.used.get(f.from) ?? 0;
    report.check(n === f.count, `"${f.from}" read as "${f.to}" (${f.page} as printed): ${n} time(s), ${f.count} expected`);
  }

  const pairs = new Map<string, Partial<Record<Lang, string>>>();
  for (const f of fields) pairs.set(f.path.slice(0, -3), { ...pairs.get(f.path.slice(0, -3)), [f.lang]: f.value });
  const shape: string[] = [];
  const paragraphs: string[] = [];
  const untranslated: string[] = [];
  const differ = new Set<string>();
  for (const [path, p] of pairs) {
    if (p.en === undefined || p.fr === undefined) {
      report.fail(`${path}: only one language`);
      continue;
    }
    if (p.en === p.fr && p.en.length > 40) untranslated.push(path);
    const [se, sf] = [tableShapes(p.en), tableShapes(p.fr)];
    const bullets = (t: string) => t.split('\n').filter((l) => l.startsWith('• ')).length;
    if (JSON.stringify(se) !== JSON.stringify(sf) || [...se, ...sf].some((t) => new Set(t).size > 1) || bullets(p.en) !== bullets(p.fr)) {
      shape.push(`${path}: cells EN ${JSON.stringify(se)} FR ${JSON.stringify(sf)}, bullets ${bullets(p.en)} / ${bullets(p.fr)}`);
    }
    const [le, lf] = [p.en.split('\n').length, p.fr.split('\n').length];
    if (le !== lf) {
      if (PARAGRAPHS_DIFFER.includes(path)) differ.add(path);
      else paragraphs.push(`${path}: ${le} / ${lf}`);
    }
  }
  report.check(untranslated.length === 0, `no long text identical in both languages ${detail(untranslated)}`);
  report.check(shape.length === 0, `same tables and bullets in both languages, rows of equal width ${detail(shape)}`);
  report.check(paragraphs.length === 0 && differ.size === PARAGRAPHS_DIFFER.length, `same number of paragraphs in both languages, but for the ${PARAGRAPHS_DIFFER.length} reviewed texts ${detail(paragraphs)}`);

  // Hyphens at a line end that the vocabulary could not settle.
  const corpus = `\n${fields.map((f) => f.value).join('\n').toLowerCase()}\n`;
  const guessed = new Set<string>();
  for (const g of notes.guessedHyphens) {
    const m = /: (.{0,14})\|(.{0,14}) ->/.exec(g);
    const left = /([\p{L}\p{N}’']+)-$/u.exec(m?.[1] ?? '')?.[1]?.toLowerCase();
    const right = /^([\p{L}\p{N}’']+)/u.exec(m?.[2] ?? '')?.[1]?.toLowerCase();
    if (!left || !right) continue;
    for (const w of [`${left}${right}`, `${left}-${right}`]) if (corpus.includes(w)) guessed.add(w);
  }
  const unreviewed = [...guessed].filter((w) => !REVIEWED_HYPHENS.includes(w)).sort();
  report.check(unreviewed.length === 0, `${guessed.size} line-end hyphens settled without proof, all reviewed ${detail(unreviewed)}`);
  for (const w of notes.warnings) report.log(`      warning: ${w}`);

  // --- Version and files
  const hash = sha256Of(new TextEncoder().encode(bodies.map(([name, body]) => `${name}\n${JSON.stringify(body)}\n`).join(''))).slice(0, 12);
  const version = `${SRD_VERSION}+${hash}`;
  const files = new Map(bodies.map(([name, body]) => [name, `${JSON.stringify({ version, ...body })}\n`]));
  const sum = (f: (c: SrdClass) => number): number => classes.reduce((n, c) => n + f(c), 0);
  const meta = {
    version,
    srdVersion: SRD_VERSION,
    edition: '2024',
    counts: {
      classes: classes.length,
      levels: sum((c) => c.levels.length),
      features: sum((c) => c.features.length),
      featureOptions: sum((c) => c.features.reduce((n, f) => n + (f.options?.list.length ?? 0), 0)),
      optionLists: sum((c) => c.optionLists.length),
      listedOptions: OPTION_LISTS.reduce((n, o) => n + o.options.length, 0),
      sidebars: sum((c) => c.sidebars.length),
      feats: feats.length,
      featsByCategory: Object.fromEntries((['origin', 'general', 'fighting-style', 'epic-boon'] as const).map((k) => [k, feats.filter((f) => f.entry.category === k).length])),
    },
    sources: {
      srd521English: { pdf: EN_PDF.name, url: EN_PDF.url, sha256: EN_PDF.sha256, chapters: ['Classes', 'Feats'] },
      srd521French: { pdf: FR_PDF.name, url: FR_PDF.url, sha256: FR_PDF.sha256, chapters: ['Classes', 'Dons'] },
    },
  };
  files.set('srd-classes.meta.json', `${JSON.stringify(meta, null, 2)}\n`);
  const write = (dir: string) => {
    mkdirSync(join(dir, 'srd-classes'), { recursive: true });
    for (const [name, data] of files) writeFileSync(join(dir, name), data);
  };
  if (process.env.SRD_CLASSES_DUMP) write(process.env.SRD_CLASSES_DUMP);
  report.log();
  if (report.failures.length === 0) {
    write(OUT_DIR);
    report.log(`Wrote version ${version} in src/data/:`);
    for (const [name, data] of files) report.log(`  ${name} (${Buffer.byteLength(data)} bytes)`);
    report.log();
  }
  report.log(report.failures.length === 0 ? 'RESULT: all checks passed' : `RESULT: ${report.failures.length} check(s) failed, nothing written`);
  for (const f of report.failures) report.log(`  - ${f.split('\n')[0]}`);
  console.log(report.lines.join('\n'));
  if (report.failures.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
