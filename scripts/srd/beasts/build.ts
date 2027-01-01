/**
 * Builds the embedded Beasts of the SRD 5.2.1 (2024 rules) and of the SRD 5.1 (2014 rules), in English and French:
 * `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/srd/beasts/build.ts`
 *
 * Needs Node >= 22.18 and poppler's `pdftohtml` (see scripts/srd/README.md).
 * Output: src/data/srd-beasts.json and src/data/srd-beasts.meta.json. The
 * script fails (exit code 1, nothing written) when a check fails.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Beast, BeastAttack, BeastEntry } from '../../../src/data/beasts.ts';
import type { LocalizedText, OriginEdition } from '../../../src/data/origins.ts';
import type { Ability, AbilityScores } from '../../../src/rules/abilities.ts';
import type { SkillId } from '../../../src/rules/skills.ts';
import { DIGIT_WORDS, gluedWords, GLUED_OK, LONE_LETTER, ODD, splitWords, SPLIT_OK, wordCounts } from '../classes/text.ts';
import { prepareLines } from '../origins/flow.ts';
import { SKILL_EN, SKILL_FR, slug } from '../origins/names.ts';
import { Report } from '../origins/report.ts';
import { EN_PDF_51, EN_PDF_52, FR_PDF_51, FR_PDF_52 } from '../origins/sources.ts';
import { buildVocabulary, type ParseNotes } from '../parseChapter.ts';
import { buildLines, parseXml, pdfToXml } from '../pdfLayout.ts';
import { CACHE_DIR, fetchPinned, sha256Of, type PinnedFile } from '../sources.ts';
import type { Vocabulary } from '../textUtils.ts';
import { ENGLISH_NAMES, ENGLISH_NAMES_51, ENTRY_NAMES } from './names.ts';
import { readBeasts, type Lang, type RawBeast, type RawEntry, type SectionKey } from './read.ts';
import {
  ATTACK_MARK,
  averageOf,
  isDamageList,
  isSwarm,
  numbersIn,
  parseAttack,
  parseChallenge,
  parseHp,
  parseSize,
  parseSpeeds,
  signed,
  type ParsedAttack,
} from './values.ts';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../src/data');
const LANGS: Lang[] = ['en', 'fr'];
const SECTIONS: SectionKey[] = ['traits', 'actions', 'bonusActions', 'reactions'];
const SCORE_ORDER: Ability[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];

const SOURCES: Record<OriginEdition, Record<Lang, PinnedFile>> = {
  '2024': { en: EN_PDF_52, fr: FR_PDF_52 },
  '2014': { en: EN_PDF_51, fr: FR_PDF_51 },
};

/** Beasts of the bestiary of each SRD (the stat blocks of spells and magic items are not creatures). */
const EXPECTED: Record<OriginEdition, number> = { '2024': 90, '2014': 92 };

/** Stat blocks a PDF prints twice: both copies must be identical, and one is kept. */
const PRINTED_TWICE = ['2014 fr Cervidé géant'];

/** Accidents of the PDFs. Each one must be met, so that a new version of a PDF cannot make it wrong in silence. */
const TEXT_FIXES: { at: string; from: string; to: string; why: string }[] = [
  {
    at: '2014 fr Nuée de corbeaux',
    from: 'allonge 5 m,',
    to: 'allonge 1,50 m,',
    why: 'The French SRD 5.1 prints the "5 ft." of the English reach as metres.',
  },
];

/** Entries whose numbers differ between the two languages in the PDFs themselves, checked on the page. */
const NUMBERS_DIFFER: Record<string, string> = {
  '2024 Octopus Compression': '"1 inch" is "2,5 cm" in French',
};

const PAGE_FURNITURE = /System Reference Document|Document de Référence|Not for resale|Interdit à la revente|usage personnel/i;

interface Entry {
  name: string;
  text: string;
  attack: ParsedAttack | null;
}

/** One stat block read in one language. */
interface Side {
  name: string;
  numbers: Omit<Beast, 'id' | 'edition' | 'name' | 'senses' | 'languages' | 'vulnerabilities' | 'resistances' | 'immunities' | 'conditionImmunities' | SectionKey>;
  texts: Partial<Record<'senses' | 'languages' | 'vulnerabilities' | 'resistances' | 'immunities' | 'conditionImmunities', string>>;
  sections: Record<SectionKey, Entry[]>;
}

function toSide(raw: RawBeast, edition: OriginEdition, lang: Lang): Side {
  const f = raw.fields;
  const need = (key: keyof typeof f): string => f[key] ?? fail(`no "${key}"`);
  const fail = (message: string): never => {
    throw new Error(message);
  };

  const ac = /^(\d+)(?: \([^)]*\))?(?: Initiative ([+−–-]\d+) \(\d+\))?$/.exec(need('ac')) ?? fail(`unreadable Armor Class "${f.ac}"`);
  if ((ac[2] !== undefined) !== (edition === '2024')) fail(`unexpected initiative in "${f.ac}"`);

  const table = edition === '2024' ? /(\d{1,2}) ([+−–-]\d+) ([+−–-]\d+)/g : /(\d{1,2}) \(([+−–-]?\d+)\)/g;
  const cells = [...raw.scores.matchAll(table)];
  if (cells.length !== 6) fail(`${cells.length} ability scores in "${raw.scores}"`);
  const challenge = parseChallenge(need('cr'));
  if ((challenge.pb !== undefined) !== (edition === '2024')) fail(`unexpected Proficiency Bonus in "${f.cr}"`);
  const abilities = {} as AbilityScores;
  const saves: Partial<Record<Ability, number>> = {};
  SCORE_ORDER.forEach((ability, i) => {
    const [, score, mod, save] = cells[i];
    abilities[ability] = Number(score);
    const expected = Math.floor((Number(score) - 10) / 2);
    if (signed(mod) !== expected) fail(`${ability} ${score} printed with modifier ${mod}`);
    if (save === undefined || signed(save) === expected) return;
    if (signed(save) !== expected + challenge.pb!) fail(`${ability} saving throw ${save} is neither the modifier nor proficient`);
    saves[ability] = signed(save);
  });

  const skills: Partial<Record<SkillId, number>> = {};
  for (const part of f.skills?.split(', ') ?? []) {
    const m = /^(.+) \+(\d+)$/.exec(part);
    const id = m && (lang === 'en' ? SKILL_EN : SKILL_FR)[m[1].toLowerCase()];
    if (!m || !id) fail(`unreadable skill "${part}"`);
    else skills[id] = Number(m[2]);
  }

  const senses = /^(?:(.+?)(?: ;|;|,) )?(?:Passive Perception|passive Perception|Perception passive) (\d+)$/.exec(need('senses')) ?? fail(`unreadable senses "${f.senses}"`);
  const languages = need('languages');
  const texts: Side['texts'] = {
    senses: senses[1],
    languages: /^(—|None|aucune)$/.test(languages) ? undefined : languages,
    vulnerabilities: f.vulnerabilities,
    resistances: f.resistances,
    conditionImmunities: f.conditionImmunities,
  };
  // 5.2.1 has one "Immunities" line, damage types and conditions separated by ";".
  for (const part of f.immunities?.split(/ ?; /) ?? []) {
    const key = isDamageList(part, lang) ? 'immunities' : 'conditionImmunities';
    if (texts[key]) fail(`two lists of ${key}`);
    texts[key] = part;
  }

  const hp = parseHp(need('hp'));
  if (averageOf(hp.formula) !== hp.average) fail(`Hit Points ${hp.average} do not match ${hp.formula}`);

  const sections = {} as Side['sections'];
  for (const key of SECTIONS) {
    sections[key] = raw.sections[key].map((entry: RawEntry) => {
      const marks = entry.text.match(ATTACK_MARK)?.length ?? 0;
      const attack = marks > 0 ? parseAttack(entry.text, edition, lang) : null;
      if (marks > 1 || (marks === 1 && !attack)) fail(`unreadable attack "${entry.name}: ${entry.text}"`);
      for (const d of attack?.damage ?? []) {
        if (averageOf(d.dice) !== d.average) fail(`${entry.name}: damage ${d.average} does not match ${d.dice}`);
      }
      return { ...entry, attack };
    });
  }

  return {
    name: raw.name,
    numbers: {
      size: parseSize(raw.type, lang),
      ...(isSwarm(raw.type) ? { swarm: true as const } : {}),
      ac: Number(ac[1]),
      ...(ac[2] ? { initiative: signed(ac[2]) } : {}),
      hp,
      speeds: parseSpeeds(need('speed'), lang),
      abilities,
      saves,
      skills,
      passivePerception: Number(senses[2]),
      ...challenge,
    },
    texts,
    sections,
  };
}

const sorted = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v,
  );

const suffix = /(?: \([^)]*\))?$/;

function merge(en: Side, fr: Side, edition: OriginEdition, report: Report, knownDifferences: Set<string>): Beast {
  const at = `${edition} ${en.name}`;
  const same = (what: string, a: unknown, b: unknown) => report.check(sorted(a) === sorted(b), `${at}: ${what} differs, EN ${sorted(a)}, FR ${sorted(b)}`, true);
  const both = (what: string, a: string, b: string): LocalizedText => {
    const [left, right] = [numbersIn(a, 'en'), numbersIn(b, 'fr')];
    const known = NUMBERS_DIFFER[`${at} ${what}`];
    if (known === undefined) same(`numbers of ${what}`, left, right);
    else {
      knownDifferences.add(`${at} ${what}`);
      report.check(sorted(left) !== sorted(right), `${at} ${what}: numbers still differ (${known})`);
    }
    return { en: a, fr: b };
  };
  for (const key of Object.keys({ ...en.numbers, ...fr.numbers }) as (keyof Side['numbers'])[]) same(key, en.numbers[key], fr.numbers[key]);

  const texts: Partial<Record<keyof Side['texts'], LocalizedText>> = {};
  for (const key of Object.keys({ ...en.texts, ...fr.texts }) as (keyof Side['texts'])[]) {
    const [a, b] = [en.texts[key], fr.texts[key]];
    if (a === undefined && b === undefined) continue;
    if (a === undefined || b === undefined) report.fail(`${at}: "${key}" in one language only`);
    else {
      // Languages are a sentence, whose commas differ; the other lists have one item per comma.
      if (key !== 'languages') same(`number of items of ${key}`, a.split(',').length, b.split(',').length);
      texts[key] = both(key, a, b);
    }
  }

  const sections = {} as Record<SectionKey, BeastEntry[]>;
  for (const key of SECTIONS) {
    const left = [...fr.sections[key]];
    sections[key] = en.sections[key].flatMap((a) => {
      const names = ENTRY_NAMES[a.name.replace(suffix, '')] ?? [];
      const i = left.findIndex((b) => names.includes(b.name.replace(suffix, '')));
      if (i < 0) {
        report.fail(`${at}: no French entry for "${a.name}" among ${left.map((b) => b.name).join(', ')}`);
        return [];
      }
      const [b] = left.splice(i, 1);
      same(`attack of ${a.name}`, a.attack && { ...a.attack, range: numbersIn(a.attack.range, 'en') }, b.attack && { ...b.attack, range: numbersIn(b.attack.range, 'fr') });
      const attack: BeastAttack | undefined = a.attack && b.attack ? { ...a.attack, range: { en: a.attack.range, fr: b.attack.range } } : undefined;
      return [{ name: both(`name ${a.name}`, a.name, b.name), text: both(a.name, a.text, b.text), ...(attack ? { attack } : {}) }];
    });
    report.check(left.length === 0, `${at}: French ${key} without English: ${left.map((b) => b.name).join(', ')}`, true);
  }

  return { id: slug(en.name), edition, name: { en: en.name, fr: fr.name }, ...en.numbers, ...texts, ...sections };
}

const textsOf = (beast: Beast, lang: Lang): { what: string; text: string; sentence: boolean }[] => [
  { what: 'name', text: beast.name[lang], sentence: false },
  ...(['senses', 'languages', 'vulnerabilities', 'resistances', 'immunities', 'conditionImmunities'] as const).flatMap((key) =>
    beast[key] ? [{ what: key, text: beast[key][lang], sentence: false }] : [],
  ),
  ...SECTIONS.flatMap((key) =>
    beast[key].flatMap((e) => [
      { what: `${e.name.en} (name)`, text: e.name[lang], sentence: false },
      { what: e.name.en, text: e.text[lang], sentence: true },
      ...(e.attack ? [{ what: `${e.name.en} (range)`, text: e.attack.range[lang], sentence: false }] : []),
    ]),
  ),
];

function checkTexts(beasts: readonly Beast[], lang: Lang, vocab: Vocabulary, counts: Map<string, number>, report: Report): void {
  for (const beast of beasts) {
    for (const { what, text, sentence } of textsOf(beast, lang)) {
      const at = `${beast.edition} ${lang} ${beast.name.en}, ${what}`;
      report.check(text.trim() !== '', `${at}: empty`, true);
      const plain = text.replace(/−/g, '-').replace(DIGIT_WORDS, 'N').replace(/\[/g, '(').replace(/\]/g, ')');
      for (const [pattern, message] of ODD) report.check(!pattern.test(plain), `${at}: ${message} in "${plain}"`, true);
      report.check(!LONE_LETTER[lang].test(plain), `${at}: lone letter in "${plain}"`, true);
      report.check(!PAGE_FURNITURE.test(text), `${at}: page header or footer in "${text}"`, true);
      if (sentence) for (const p of text.split('\n')) report.check(/[.!?»”)]$/.test(p), `${at}: unfinished "…${p.slice(-60)}"`, true);
      const cut = splitWords(text, vocab).filter((w) => !SPLIT_OK[lang].includes(w) && !SPLIT_HERE.includes(w));
      report.check(cut.length === 0, `${at}: words the document also prints as one: ${cut.join(', ')}`, true);
      const glued = gluedWords(text, counts).filter((w) => !GLUED_OK[lang].includes(w) && !GLUED_HERE.includes(w));
      report.check(glued.length === 0, `${at}: glued words? ${glued.join(', ')}`, true);
    }
  }
}

/** Rare words of the stat blocks that happen to be made of two frequent ones, read on the page. */
const GLUED_HERE = ['com|pression', 'sau|teur', 'swallow|ing'];

/** Two words that the text layer of a PDF glues somewhere else. */
const SPLIT_HERE = ['heavily obscured', 'taille M'];

async function main(): Promise<void> {
  const report = new Report();
  const notes: ParseNotes = { guessedHyphens: [], warnings: [] };
  const beasts: Beast[] = [];
  const usedNames = new Set<string>();
  const usedFixes = new Set<object>();
  const knownDifferences = new Set<string>();
  mkdirSync(CACHE_DIR, { recursive: true });

  for (const edition of ['2024', '2014'] as const) {
    report.section(`SRD ${edition}`);
    const sides = {} as Record<Lang, Side[]>;
    const docs = {} as Record<Lang, { vocab: Vocabulary; counts: Map<string, number> }>;
    const cut = {} as Record<Lang, string[]>;
    for (const lang of LANGS) {
      const path = await fetchPinned(SOURCES[edition][lang], (line) => report.log(line));
      const lines = prepareLines(buildLines(parseXml(pdfToXml(path, join(CACHE_DIR, `beasts-${edition}-${lang}`)))));
      docs[lang] = { vocab: buildVocabulary(lines), counts: wordCounts(lines.map((l) => l.text)) };
      const warned = notes.warnings.length;
      const raws = readBeasts(lines, edition, lang, docs[lang].vocab, notes, (m) => report.fail(m));
      cut[lang] = notes.warnings.slice(warned).map((w) => w.slice(0, w.indexOf(': description cut')).replace(`SRD ${edition} ${lang} `, ''));

      const byName = new Map<string, Side>();
      const twice = new Set<string>();
      for (const raw of raws) {
        const at = `${edition} ${lang} ${raw.name}`;
        for (const fix of TEXT_FIXES) {
          if (fix.at !== at) continue;
          for (const entry of SECTIONS.flatMap((key) => raw.sections[key])) {
            if (!entry.text.includes(fix.from)) continue;
            entry.text = entry.text.replace(fix.from, fix.to);
            usedFixes.add(fix);
          }
        }
        try {
          const side = toSide(raw, edition, lang);
          const first = byName.get(raw.name);
          if (first) {
            twice.add(at);
            report.check(PRINTED_TWICE.includes(at) && sorted(first) === sorted(side), `${at}: second stat block of the same name`);
          } else byName.set(raw.name, side);
        } catch (error) {
          report.fail(`${at} (p.${raw.page}): ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      for (const at of PRINTED_TWICE.filter((p) => p.startsWith(`${edition} ${lang} `))) report.check(twice.has(at), `${at}: still printed twice`);
      sides[lang] = [...byName.values()];
      report.check(sides[lang].length === EXPECTED[edition], `${lang}: ${sides[lang].length} beasts (expected ${EXPECTED[edition]})`);
    }

    const french = new Map(sides.fr.map((side) => [side.name, side]));
    const toEnglish = (name: string) => (edition === '2014' ? ENGLISH_NAMES_51[name] : undefined) ?? ENGLISH_NAMES[name];
    const english = new Map<string, Side>();
    for (const [name, side] of french) {
      const en = toEnglish(name);
      report.check(en !== undefined && !english.has(en), `${edition}: no single English name for "${name}"`, true);
      if (en) english.set(en, side);
      usedNames.add(name);
    }
    const merged = sides.en.flatMap((en) => {
      const fr = english.get(en.name);
      if (!fr) {
        report.fail(`${edition}: no French stat block for ${en.name}`);
        return [];
      }
      english.delete(en.name);
      try {
        return [merge(en, fr, edition, report, knownDifferences)];
      } catch (error) {
        report.fail(`${edition} ${en.name}: ${error instanceof Error ? error.message : String(error)}`);
        return [];
      }
    });
    report.check(english.size === 0, `${edition}: same beasts in both languages (French only: ${[...english.keys()].join(', ') || 'none'})`);

    // The description printed under a stat block is cut off: the same creatures must have one in both languages.
    const described = (lang: Lang) => [...new Set(cut[lang].map((n) => (lang === 'en' ? n : toEnglish(n))))].sort();
    report.check(sorted(described('en')) === sorted(described('fr')), `${edition}: same descriptions cut in both languages (${described('en').length}): EN ${described('en').join(', ')} / FR ${described('fr').join(', ')}`);

    for (const lang of LANGS) checkTexts(merged, lang, docs[lang].vocab, docs[lang].counts, report);
    report.check(new Set(merged.map((b) => b.id)).size === merged.length, `${edition}: unique ids`);
    report.flushQuiet();
    beasts.push(...merged);
  }

  report.section('Fixes');
  for (const name of [...Object.keys(ENGLISH_NAMES), ...Object.keys(ENGLISH_NAMES_51)]) report.check(usedNames.has(name), `name "${name}" is used`, true);
  for (const fix of TEXT_FIXES) report.check(usedFixes.has(fix), `fix of ${fix.at} ("${fix.from}") applies`);
  for (const key of Object.keys(NUMBERS_DIFFER)) report.check(knownDifferences.has(key), `known difference "${key}" applies`);
  report.flushQuiet();
  report.section('Read by a human');
  for (const line of [...notes.warnings, ...notes.guessedHyphens]) report.info(line);

  if (process.env.SRD_BEASTS_DUMP) writeFileSync(process.env.SRD_BEASTS_DUMP, JSON.stringify(beasts, null, 1));

  if (report.failures.length === 0) {
    beasts.sort((a, b) => b.edition.localeCompare(a.edition) || a.id.localeCompare(b.id, 'en'));
    const hash = sha256Of(new TextEncoder().encode(JSON.stringify(beasts))).slice(0, 12);
    const version = `5.2.1+5.1+${hash}`;
    const count = (edition: OriginEdition) => beasts.filter((b) => b.edition === edition).length;
    const meta = {
      version,
      counts: { '2024': count('2024'), '2014': count('2014'), swarms: beasts.filter((b) => b.swarm).length },
      sources: Object.values(SOURCES).flatMap((byLang) => Object.values(byLang).map(({ name, sha256 }) => ({ pdf: name, sha256 }))),
    };
    const data = `${JSON.stringify({ version, beasts })}\n`;
    writeFileSync(join(OUT_DIR, 'srd-beasts.json'), data);
    writeFileSync(join(OUT_DIR, 'srd-beasts.meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
    report.log('');
    report.log(`Wrote src/data/srd-beasts.json (${data.length} characters, version ${version}) and srd-beasts.meta.json`);
    report.log(`Counts: ${JSON.stringify(meta.counts)}`);
  }

  console.log(report.lines.join('\n'));
  if (report.failures.length > 0) {
    console.error(`\n${report.failures.length} check(s) failed, nothing written.`);
    process.exit(1);
  }
}

await main();
