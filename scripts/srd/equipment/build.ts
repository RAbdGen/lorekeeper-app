/**
 * Builds the embedded Equipment chapter of the SRD 5.2.1: `npm run srd:equipment`.
 *
 * Needs Node >= 22.18 and poppler's `pdftohtml`, like the other SRD builds (see
 * ../README.md), and the committed `srd-classes/*.json` and `srd-origins.json`,
 * which it only reads (to link the starting equipment). Output:
 * src/data/srd-equipment.json and srd-equipment.meta.json. The script fails
 * (exit code 1, nothing written) when a check fails. The same inputs give the
 * same files, byte for byte.
 *
 * Only the Equipment chapter is read: coins, weapons, armor, tools, adventuring
 * gear and packs. Magic items, mounts and vehicles, lifestyle and services are
 * left out.
 *
 * Debugging aid: SRD_EQUIPMENT_DUMP=/some/folder writes the data there even when
 * a check failed (never the committed files).
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { SrdClass } from '../../../src/data/classes.ts';
import type { SrdEquipment } from '../../../src/data/equipment.ts';
import type { SrdOriginsFile } from '../../../src/data/origins.ts';
import { Report } from '../origins/report.ts';
import type { ParseNotes } from '../parseChapter.ts';
import { EN_PDF, FR_PDF, fetchPinned, sha256Of } from '../sources.ts';
import { DIGIT_WORDS, LONE_LETTER, ODD, gluedWords, splitWords, wordCounts } from '../classes/text.ts';
import { loadEquipmentDoc, type EquipmentDoc, type Lang } from './docs.ts';
import { checkToolReferences, linkBackgrounds, linkClasses } from './link.ts';
import { PACK_PRICE_EXCEPTIONS, WEIGHT_EXCEPTIONS, mergeArmor, mergeCoins, mergeDefinitions, mergeGear, mergeTools, mergeWeapons } from './merge.ts';
import { ARMORS, COINS, GEAR, MASTERIES, PACKS, PROPERTIES, TOOLS, WEAPONS, WEAPON_GROUPS, slug } from './names.ts';
import { readEquipment } from './read.ts';
import { Cleaner, GLUED_OK, LONE_OK, REVIEWED_HYPHENS, SPLIT_OK, TEXT_FIXES, UNFINISHED_OK } from './text.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const OUT_DIR = join(ROOT, 'src', 'data');
const SRD_VERSION = '5.2.1';

/** What the chapter holds, as counted on the printed pages (checked against the data). */
export const EXPECTED = {
  coins: 5,
  weapons: 38,
  weaponsByGroup: { 'simple-melee': 10, 'simple-ranged': 4, 'martial-melee': 18, 'martial-ranged': 6 },
  properties: 10,
  masteries: 8,
  armors: 13,
  tools: 25,
  artisansTools: 17,
  gear: 82,
  packs: 7,
  variants: { ammunition: 5, 'arcane-focus': 5, 'druidic-focus': 3, 'holy-symbol': 3, 'gaming-set': 4, 'musical-instrument': 10 },
};

/** Letters of the sidebar titles (small capitals) that the text layer puts in the paragraph above: "… that lets you use it. s E". */
const LEAKED_LETTERS: Record<Lang, number> = { en: 4, fr: 2 };

function* strings(value: unknown, path: string): Generator<[string, string]> {
  if (typeof value === 'string') yield [path, value];
  else if (Array.isArray(value)) for (const [i, v] of value.entries()) yield* strings(v, `${path}[${i}]`);
  else if (value !== null && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* strings(v, `${path}.${k}`);
}

const detail = (list: readonly string[]): string => `(${list.length})${list.map((l) => `\n      ${l}`).join('')}`;

/** Descriptions: paragraphs that must start with a capital and end with a stop. */
const SENTENCES = /^equipment\.(gear\[\d+\]|weaponProperties\[\d+\]|weaponMasteries\[\d+\])\.text\.(en|fr)$|^equipment\.coins\.weightText\.(en|fr)$/;
/** Running text, as opposed to names and figures: the checks on words only make sense here. */
const RUNNING = /^equipment\.(gear\[\d+\]|weaponProperties\[\d+\]|weaponMasteries\[\d+\])\.text\.(en|fr)$|^equipment\.coins\.weightText\.(en|fr)$|^equipment\.tools\[\d+\]\.(utilize|craft)\.(en|fr)$/;

async function main(): Promise<void> {
  const report = new Report();
  const notes: ParseNotes = { guessedHyphens: [], warnings: [] };
  report.log('SRD equipment build');
  report.section('Sources');
  const sink = (line: string) => report.log(`  ${line}`);
  const paths = { en: await fetchPinned(EN_PDF, sink), fr: await fetchPinned(FR_PDF, sink) };
  const classes = readdirSync(join(OUT_DIR, 'srd-classes'))
    .sort()
    .map((f) => (JSON.parse(readFileSync(join(OUT_DIR, 'srd-classes', f), 'utf8')) as { class: SrdClass }).class);
  const origins = JSON.parse(readFileSync(join(OUT_DIR, 'srd-origins.json'), 'utf8')) as SrdOriginsFile;
  report.info(`linked data: ${classes.length} classes (${classes[0].id}...), srd-origins.json ${origins.version}`);

  report.section('Reading of the PDFs');
  const docs: Record<Lang, EquipmentDoc> = { en: loadEquipmentDoc('en', paths.en, notes), fr: loadEquipmentDoc('fr', paths.fr, notes) };
  const raw = { en: readEquipment(docs.en), fr: readEquipment(docs.fr) };
  for (const lang of ['en', 'fr'] as const) {
    const r = raw[lang];
    report.check(
      r.weapons.length === EXPECTED.weapons && r.armor.length === EXPECTED.armors && r.tools.length === EXPECTED.tools && r.gear.length === EXPECTED.gear && r.coins.list.length === EXPECTED.coins,
      `${lang}: ${r.weapons.length} weapons, ${r.armor.length} armors, ${r.tools.length} tools, ${r.gear.length} gear rows, ${r.coins.list.length} coins read`,
    );
    // The small capitals of a sidebar title come out as stray letters at the end of the paragraph above (see ../README.md).
    const leak = LEAKED_LETTERS[lang];
    report.check(r.chapterLetters.read - leak === r.chapterLetters.printed, `${lang}: ${r.chapterLetters.printed} letters and digits printed in the body font of the chapter, ${r.chapterLetters.read} read, of which ${leak} stray small capitals (nothing lost, nothing read twice)`);
    report.check(r.sectionLetters.weapons[0] === r.sectionLetters.weapons[1], `${lang}: every paragraph under a property or mastery heading is kept (${r.sectionLetters.weapons[0]} / ${r.sectionLetters.weapons[1]} letters and digits)`);
    report.check(r.sectionLetters.gear[0] === r.sectionLetters.gear[1], `${lang}: every paragraph under a gear heading is kept (${r.sectionLetters.gear[0]} / ${r.sectionLetters.gear[1]} letters and digits)`);
    report.check(r.properties.length === EXPECTED.properties && r.masteries.length === EXPECTED.masteries, `${lang}: ${r.properties.length} properties and ${r.masteries.length} mastery properties read`);
  }

  report.section('Pairing of the two languages');
  const exceptionsUsed = new Set<string>();
  const cleaner = new Cleaner();
  const ctx = { check: (ok: boolean, message: string, quiet = false) => report.check(ok, message, quiet), exceptionsUsed, cleaner };
  const coins = mergeCoins(raw.en, raw.fr, ctx);
  const defs = mergeDefinitions(raw.en, raw.fr, ctx);
  const weapons = mergeWeapons(raw.en, raw.fr, ctx);
  const { categories: armorCategories, armors } = mergeArmor(raw.en, raw.fr, ctx);
  const tools = mergeTools(raw.en, raw.fr, ctx);
  const gear = mergeGear(raw.en, raw.fr, ctx);
  report.flushQuiet('per-item checks passed (names, dice, prices, weights, properties, ranges)');

  report.section('Counts and ids');
  const ids = (list: readonly { id: string }[]) => list.map((x) => x.id);
  const unique = (list: readonly string[]) => new Set(list).size === list.length;
  report.check(weapons.length === WEAPONS.length && weapons.length === EXPECTED.weapons, `${weapons.length} weapons, ${EXPECTED.weapons} expected`);
  for (const g of WEAPON_GROUPS) {
    const n = weapons.filter((w) => w.category === g.category && w.kind === g.kind).length;
    report.check(n === EXPECTED.weaponsByGroup[`${g.category}-${g.kind}` as keyof typeof EXPECTED.weaponsByGroup], `${n} ${g.category} ${g.kind} weapons`);
  }
  report.check(armors.length === ARMORS.length && armors.length === EXPECTED.armors && armorCategories.length === 4, `${armors.length} armors in ${armorCategories.length} categories`);
  report.check(tools.length === TOOLS.length && tools.length === EXPECTED.tools && tools.filter((t) => t.family === 'artisans-tools').length === EXPECTED.artisansTools, `${tools.length} tools, ${tools.filter((t) => t.family === 'artisans-tools').length} of them Artisan’s Tools`);
  report.check(gear.length === GEAR.length && gear.length === EXPECTED.gear, `${gear.length} gear items, ${EXPECTED.gear} expected`);
  report.check(gear.filter((g) => g.pack !== null).length === EXPECTED.packs && PACKS.every((p) => gear.find((g) => g.id === p)?.pack != null), `${gear.filter((g) => g.pack !== null).length} packs, ${EXPECTED.packs} expected`);
  report.check(coins.list.length === COINS.length && defs.properties.length === PROPERTIES.length && defs.masteries.length === MASTERIES.length, 'coins, properties and masteries are those of names.ts');
  for (const [id, n] of Object.entries(EXPECTED.variants)) {
    const found = [...tools, ...gear].find((x) => x.id === id);
    report.check(found?.variants.length === n, `${id}: ${found?.variants.length} variants, ${n} expected`);
  }
  report.check(unique(ids(weapons)) && unique(ids(armors)) && unique(ids(tools)) && unique(ids(gear)), 'ids unique in each list');
  const all = [...ids(weapons), ...ids(armors), ...ids(tools), ...ids(gear)];
  const clash = all.filter((id, k) => all.indexOf(id) !== k);
  report.check(clash.length === 0, `ids unique across weapons, armor, tools and gear (the starting equipment finds an item by its id) ${detail(clash)}`);
  report.check(
    weapons.every((w) => w.properties.every((p) => defs.properties.some((d) => d.id === p && d.listed)) && defs.masteries.some((m) => m.id === w.mastery)) &&
      weapons.every((w) => w.ammunition === null || gear.find((g) => g.id === 'ammunition')?.variants.some((v) => v.id === w.ammunition)),
    'every property, mastery and ammunition a weapon names exists',
  );
  report.check(
    gear.every((g) => g.pack === null || g.pack.every((p) => gear.some((x) => x.id === p.item))) &&
      gear.every((g) => g.variants.every((v) => v.storage === null || gear.some((x) => x.id === v.storage))),
    'every item a pack contains and every storage of ammunition exists',
  );
  report.check(coins.list.every((c) => c.valueCp === { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 }[c.id]), 'coin values: 1, 10, 50, 100, 1000 copper pieces');

  report.section('Starting equipment');
  const equipment = { weapons, armors, tools, gear };
  const classItems = linkClasses(equipment, classes, ctx.check);
  const backgrounds = linkBackgrounds(equipment, origins.backgrounds, ctx.check);
  checkToolReferences(equipment, classes, origins.backgrounds, ctx.check);
  report.flushQuiet('checks on the starting equipment passed');
  const linked = classItems.filter((c) => c.ref !== null).length;
  report.check(classItems.length > 0 && linked + classItems.filter((c) => c.exception !== null).length === classItems.length, `${classItems.length} items of the classes: ${linked} linked, ${classItems.length - linked} exceptions`);
  report.check(backgrounds.length === origins.backgrounds.length, `${backgrounds.length} backgrounds linked`);
  for (const c of classItems.filter((x) => x.exception !== null)) report.info(`class item ${c.id} is not in the chapter: ${c.exception}`);
  for (const b of backgrounds) for (const p of b.packages) for (const i of p.items.filter((x) => x.exception !== null)) report.info(`background ${b.id} ${b.edition} (${p.id}): ${i.exception}`);

  // --- Output
  const body = {
    coins,
    weaponProperties: defs.properties,
    weaponMasteries: defs.masteries,
    weapons,
    armorCategories,
    armors,
    tools,
    gear,
    starting: { classItems, backgrounds },
  };
  const hash = sha256Of(new TextEncoder().encode(`${JSON.stringify(body)}\n`)).slice(0, 12);
  const version = `${SRD_VERSION}+${hash}`;
  const data: SrdEquipment = { version, ...body };

  report.section('Texts');
  const fields = [...strings(body, 'equipment')].filter(([path]) => /\.(en|fr)$/.test(path)).map(([path, value]) => ({ path, value, lang: path.slice(-2) as Lang }));
  const bad = { empty: [] as string[], odd: [] as string[], split: [] as string[], glued: [] as string[], lone: [] as string[], lines: [] as string[] };
  for (const [path, value] of strings(body, 'equipment')) if (value === '') bad.empty.push(path);
  const counts = { en: wordCounts(docs.en.lines.map((l) => l.text)), fr: wordCounts(docs.fr.lines.map((l) => l.text)) };
  const usedOk = new Set<string>();
  const unlessOk = (found: readonly string[], ok: readonly string[], path: string, into: string[]) => {
    for (const f of found) {
      if (ok.includes(f)) usedOk.add(f);
      else into.push(`${path}: ${f}`);
    }
  };
  // Names and figures are short: the checks on words only make sense on running text.
  const isText = (path: string) => RUNNING.test(path);
  for (const { path, value, lang } of fields) {
    const stripped = value.replace(DIGIT_WORDS, '0');
    for (const [re, label] of ODD) {
      const m = re.exec(label === 'letter next to a digit' ? stripped : value);
      if (m) bad.odd.push(`${path}: ${label}: ${JSON.stringify(value.slice(Math.max(0, m.index - 20), m.index + 20))}`);
    }
    if (!isText(path)) continue;
    const lone = LONE_LETTER[lang].exec(LONE_OK.reduce((t, ok) => t.split(ok).join('·'), value));
    if (lone) bad.lone.push(`${path}: ${JSON.stringify(value.slice(Math.max(0, lone.index - 20), lone.index + 20))}`);
    unlessOk(splitWords(value, docs[lang].vocab), SPLIT_OK[lang], path, bad.split);
    unlessOk(gluedWords(value, counts[lang]), GLUED_OK[lang], path, bad.glued);
    if (!SENTENCES.test(path)) continue;
    value.split('\n').forEach((l) => {
      const ok = /^[\p{Lu}\d“«]/u.test(l) && (/[.!?:]”?$/.test(l) || UNFINISHED_OK.some((u) => l.endsWith(u)));
      if (!ok) bad.lines.push(`${path}: ${JSON.stringify(`${l.slice(0, 30)} … ${l.slice(-30)}`)}`);
    });
  }
  report.check(bad.empty.length === 0, `no empty field ${detail(bad.empty)}`);
  report.check(bad.odd.length === 0, `no stray character, cut or glued word, odd spacing ${detail(bad.odd)}`);
  report.check(bad.lone.length === 0, `no lone letter ${detail(bad.lone)}`);
  report.check(bad.split.length === 0, `no word cut in two by the text layer ${detail(bad.split)}`);
  report.check(bad.glued.length === 0, `no two words printed as one ${detail(bad.glued)}`);
  report.check(bad.lines.length === 0, `every paragraph of a description starts with a capital and ends a sentence ${detail(bad.lines)}`);
  for (const f of TEXT_FIXES) {
    const n = cleaner.used.get(f.what) ?? 0;
    report.check(n === f.count, `${f.lang}: ${f.what}: ${n} time(s), ${f.count} expected`);
  }
  const stale = [...SPLIT_OK.en, ...SPLIT_OK.fr, ...GLUED_OK.en, ...GLUED_OK.fr].filter((x) => !usedOk.has(x));
  report.check(stale.length === 0, `every reviewed exception is still met ${detail(stale)}`);
  const texts = fields.filter((f) => SENTENCES.test(f.path));
  const pairs = new Map<string, Partial<Record<Lang, string>>>();
  for (const f of fields) pairs.set(f.path.slice(0, -3), { ...pairs.get(f.path.slice(0, -3)), [f.lang]: f.value });
  const onlyOne = [...pairs].filter(([, p]) => p.en === undefined || p.fr === undefined).map(([k]) => k);
  report.check(onlyOne.length === 0, `every text in both languages ${detail(onlyOne)}`);
  const same = [...pairs].filter(([k, p]) => p.en === p.fr && p.en !== undefined && p.en.length > 40 && isText(`${k}.en`)).map(([k]) => k);
  report.check(same.length === 0, `no long text identical in both languages ${detail(same)}`);
  const paragraphs = [...pairs]
    .filter(([k, p]) => isText(`${k}.en`) && p.en !== undefined && p.fr !== undefined && p.en.split('\n').length !== p.fr.split('\n').length)
    .map(([k, p]) => `${k}: ${p.en?.split('\n').length} / ${p.fr?.split('\n').length}`);
  report.check(paragraphs.length === 0, `same number of paragraphs in both languages ${detail(paragraphs)}`);
  report.info(`${texts.length} descriptions checked`);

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
  report.check(unreviewed.length === 0, `${guessed.size} line-end hyphens settled without proof in the texts, all reviewed ${detail(unreviewed)}`);
  for (const w of notes.warnings) report.log(`      warning: ${w}`);

  report.section('Reviewed exceptions');
  for (const e of WEIGHT_EXCEPTIONS) {
    report.check(exceptionsUsed.has(e.id), `weight of ${e.id}: ${e.why}`);
  }
  for (const e of PACK_PRICE_EXCEPTIONS) report.check(exceptionsUsed.has(`pack-price:${e.id}`), `price of ${e.id}: ${e.why}`);

  // --- Files
  const meta = {
    version,
    srdVersion: SRD_VERSION,
    edition: '2024',
    counts: {
      coins: coins.list.length,
      weaponProperties: defs.properties.length,
      weaponMasteries: defs.masteries.length,
      weapons: weapons.length,
      armors: armors.length,
      tools: tools.length,
      gear: gear.length,
      packs: gear.filter((g) => g.pack !== null).length,
      variants: gear.reduce((n, g) => n + g.variants.length, 0) + tools.reduce((n, t) => n + t.variants.length, 0),
      classItems: classItems.length,
      backgrounds: backgrounds.length,
    },
    sources: {
      srd521English: { pdf: EN_PDF.name, url: EN_PDF.url, sha256: EN_PDF.sha256, chapters: ['Equipment'] },
      srd521French: { pdf: FR_PDF.name, url: FR_PDF.url, sha256: FR_PDF.sha256, chapters: ['Équipement'] },
    },
  };
  const files = new Map<string, string>([
    ['srd-equipment.json', `${JSON.stringify(data)}\n`],
    ['srd-equipment.meta.json', `${JSON.stringify(meta, null, 2)}\n`],
  ]);
  const write = (dir: string) => {
    mkdirSync(dir, { recursive: true });
    for (const [name, text] of files) writeFileSync(join(dir, name), text);
  };
  if (process.env.SRD_EQUIPMENT_DUMP) write(process.env.SRD_EQUIPMENT_DUMP);
  report.log();
  if (report.failures.length === 0) {
    write(OUT_DIR);
    report.log(`Wrote version ${version} in src/data/:`);
    for (const [name, text] of files) report.log(`  ${name} (${Buffer.byteLength(text)} bytes)`);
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
