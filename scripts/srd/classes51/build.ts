/**
 * Builds the embedded SRD 5.1 (2014 rules) classes, in English and French:
 * `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/srd/classes51/build.ts`
 *
 * Needs Node >= 22.18 and poppler's `pdftohtml` (see scripts/srd/README.md).
 * Output: src/data/srd51-classes/<class>.json and
 * src/data/srd51-classes.meta.json. The script fails (exit code 1, nothing
 * written) when a check fails.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ClassFeature, ClassLevelRow, ListedOption, OptionList } from '../../../src/data/classes.ts';
import type { Srd51Class } from '../../../src/data/classes51.ts';
import type { LocalizedText, Subclass } from '../../../src/data/origins.ts';
import type { SlotCounts, SlotLevel } from '../../../src/rules/spellcasting.ts';
import { columnValue, splitFeatures } from '../classes/merge.ts';
import { DIGIT_WORDS, gluedWords, ODD, splitWords, wordCounts } from '../classes/text.ts';
import { loadDoc, type SrdDoc } from '../origins/docs.ts';
import { layout51, type Node } from '../origins/flow.ts';
import { ABILITY_EN, ABILITY_FR, SKILL_EN, SKILL_FR, slug, SUBCLASS_LEVELS_51, SUBCLASSES_51 } from '../origins/names.ts';
import { Report } from '../origins/report.ts';
import { EN_PDF_51, FR_PDF_51 } from '../origins/sources.ts';
import { buildVocabulary, type ParseNotes } from '../parseChapter.ts';
import { fetchPinned, sha256Of } from '../sources.ts';
import { foldKey, ucfirst } from '../textUtils.ts';
import { CLASSES, FEATURE_OPTIONS, FRENCH_NAMES, INVOCATIONS, METAMAGIC, NONE, SUBCLASS_CELLS, TABLE_ALIASES, TEXT_FIXES, type ClassDef, type Pair } from './names.ts';
import { fixesMet, markup, readClass, sections, type Lang, type RawClass, type RawSection } from './read.ts';

// `src/rules` imports its modules without extensions, as the bundler wants; plain Node needs them.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') && !/\.\w+$/.test(specifier)) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', '..', '..', 'src', 'data');
const SRD_VERSION = '5.1';

/** What the PDFs print on every page: none of it belongs in a text. */
const PAGE_FURNITURE = /System Reference Document|Document de Référence|Interdit à la revente|strictement personnel|Not for resale/i;
/** A line that is only a number. */
const PAGE_NUMBER = /(^|\n)\d+(\n|$)/;
/** The patterns of the 2024 build, but for the formulas and the ordinals the 5.1 texts are full of ("2nd level"). */
const ACCIDENTS: [RegExp, string][] = [
  ...ODD.filter(([, label]) => label !== 'unexpected character' && label !== 'letter next to a digit'),
  [/[^\p{L}\p{N}\p{M} \n.,;:!?()'’“”«»—–\-+×/%•|=œ…]/u, 'unexpected character'],
  [/\p{L}\d|\d\p{L}/u, 'letter next to a digit'],
];
const ordinals = (text: string): string => text.replace(DIGIT_WORDS, '').replace(/\d+(?:st|nd|rd|th)\b/g, '');
/** A level named by a feature's text: it must be one of the levels of the table. */
const TEXT_LEVEL: Record<Lang, RegExp> = {
  en: /^(?:Starting |Beginning |By the time you reach |By |At |When you reach |Once you reach |Also at )(?:when you (?:reach|choose this \w+ at) )?(\d+)(?:st|nd|rd|th) level/i,
  fr: /^(?:Dès le |À partir du |Au |À compter du |Une fois au |Lorsque vous (?:atteignez|arrivez au) (?:le )?)niveau (\d+)/i,
};

const rules = {
  ...(await import('../../../src/rules/classes.ts')),
  ...(await import('../../../src/rules/hitPoints.ts')),
  ...(await import('../../../src/rules/proficiency.ts')),
  ...(await import('../../../src/rules/spellcasting.ts')),
};

const report = new Report();
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const both = (en: string, fr: string): LocalizedText => ({ en, fr });

interface Both {
  en: RawClass;
  fr: RawClass;
}

/** One value read in both languages: they must agree. */
function agreed<T>(where: string, read: (raw: RawClass, lang: Lang) => T, raw: Both): T {
  const en = read(raw.en, 'en');
  const fr = read(raw.fr, 'fr');
  report.check(same(en, fr), `${where}: ${JSON.stringify(en)} in English, ${JSON.stringify(fr)} in French`, true);
  return en;
}

function skills(text: string, lang: Lang): { count: number; from: string[] } {
  const names = lang === 'en' ? SKILL_EN : SKILL_FR;
  const counts: Record<string, number> = lang === 'en' ? { two: 2, three: 3, four: 4 } : { deux: 2, trois: 3, quatre: 4 };
  const m = (lang === 'en' ? /^Choose (?:any )?(\w+)(?: skills)?(?: from (.+))?$/ : /^(\w+) au choix(?: parmi ?:? (.+))?$/).exec(text);
  const count = m && counts[m[1].toLowerCase()];
  if (!m || !count) throw new Error(`skills not understood: "${text}"`);
  if (m[2] === undefined) return { count, from: Object.values(SKILL_EN).sort() };
  const from = m[2]
    .split(lang === 'en' ? /, (?:and )?| and / : /, | et /)
    .filter(Boolean)
    .map((name) => {
      const id = names[name.trim().toLowerCase()];
      if (!id) throw new Error(`unknown skill "${name}" in "${text}"`);
      return id;
    });
  return { count, from: from.sort() };
}

function savingThrows(text: string, lang: Lang) {
  return text.split(', ').map((name) => {
    const id = (lang === 'en' ? ABILITY_EN : ABILITY_FR)[name.toLowerCase()];
    if (!id) throw new Error(`unknown ability "${name}"`);
    return id;
  });
}

/** Options of a list, matched by name; returns them in the order of the English page. */
function matchOptions(pairs: readonly Pair[], en: readonly RawSection[], fr: readonly RawSection[], where: string) {
  report.check(
    same(en.map((o) => o.name).sort(), pairs.map((p) => p[0]).sort()) && same(fr.map((o) => o.name).sort(), pairs.map((p) => p[1]).sort()),
    `${where}: options "${en.map((o) => o.name).join(', ')}" / "${fr.map((o) => o.name).join(', ')}" are the expected ones`,
    true,
  );
  return en.flatMap((e) => {
    const pair = pairs.find((p) => p[0] === e.name);
    const f = pair && fr.find((o) => o.name === pair[1]);
    return pair && f ? [{ id: slug(pair[0]), name: both(pair[0], pair[1]), en: e.nodes, fr: f.nodes }] : [];
  });
}

/** Sorcery Points of a Metamagic option, null when they depend on the spell. */
function metamagicCost(text: string, lang: Lang): number | null {
  const m = (lang === 'en' ? /spend (\d+) sorcery points?/ : /dépense[rz] (\d+) points? de sorcellerie/).exec(text);
  return m ? Number(m[1]) : null;
}

/** "Prerequisite: 12th level, Pact of the Blade feature": the italic line of an invocation, and what follows it. */
function prerequisite(nodes: readonly Node[], lang: Lang): { line: string | null; level: number | null; pact: string | null; rest: Node[] } {
  const [first, ...rest] = nodes;
  const m = first?.kind === 'p' ? (lang === 'en' ? /^Prerequisite: (.+)$/ : /^Prérequis ?: ?(.+)$/).exec(first.text) : null;
  if (!m) return { line: null, level: null, pact: null, rest: [...nodes] };
  const level = (lang === 'en' ? /(\d+)(?:st|nd|rd|th) level/ : /niveau (\d+)/i).exec(m[1]);
  const pacts: [RegExp, string][] =
    lang === 'en'
      ? [[/Pact of the Chain/, 'pact-of-the-chain'], [/Pact of the Blade/, 'pact-of-the-blade'], [/Pact of the Tome/, 'pact-of-the-tome']]
      : [[/Pacte de la chaîne/, 'pact-of-the-chain'], [/Pacte de la lame/, 'pact-of-the-blade'], [/Pacte du grimoire/, 'pact-of-the-tome']];
  return { line: ucfirst(m[1]), level: level ? Number(level[1]) : null, pact: pacts.find(([re]) => re.test(m[1]))?.[1] ?? null, rest };
}

/** The features table of one language, its names turned into feature ids. */
function rowsOf(raw: RawClass, def: ClassDef, lang: Lang, ids: string[], where: string) {
  const byName = new Map(raw.features.map((f, i) => [foldKey(f.name), ids[i]]));
  return raw.rows.map((row) => {
    let subclassFeature = false;
    const features: { id: string; note: string | null; improvement: boolean }[] = [];
    for (const { name, note } of splitFeatures(row.features)) {
      if (foldKey(SUBCLASS_CELLS[def.id][lang]) === foldKey(name)) {
        subclassFeature = true;
        continue;
      }
      const alias = TABLE_ALIASES[lang][name];
      for (const heading of alias?.headings ?? [name]) {
        const id = byName.get(foldKey(heading));
        if (!id) report.fail(`${where}: "${name}" at level ${row.level} is no feature of the class`);
        else features.push({ id, note, improvement: alias?.improvement === true });
      }
    }
    return { level: row.level, features, subclassFeature };
  });
}

/**
 * The French PDF leaves out the "Armes" line of the sorcerer (p. 25). The English PDF gives the sorcerer and the
 * wizard the same weapons, word for word: the French line of the wizard is the official wording of that list.
 */
function fillSorcererWeapons(all: ReadonlyMap<string, Both>): void {
  const sorcerer = all.get('sorcerer')!;
  const wizard = all.get('wizard')!;
  report.check(
    sorcerer.fr.traits.weapons === undefined && sorcerer.en.traits.weapons === wizard.en.traits.weapons,
    'sorcerer: no French weapons line in the PDF, and the English list is that of the wizard',
  );
  sorcerer.fr.traits.weapons = wizard.fr.traits.weapons;
}

function buildClass(def: ClassDef, raw: Both, subclasses: Subclass[]): Srd51Class {
  const where = def.id;
  report.check(
    raw.en.features.length === raw.fr.features.length,
    `${where}: ${raw.en.features.length} English and ${raw.fr.features.length} French features`,
  );
  const ids = raw.en.features.map((f) => slug(f.name));
  report.check(new Set(ids).size === ids.length, `${where}: feature ids unique`, true);

  const rowsEn = rowsOf(raw.en, def, 'en', ids, `${where} en`);
  const rowsFr = rowsOf(raw.fr, def, 'fr', ids, `${where} fr`);
  report.check(same(raw.en.rows.map((r) => r.level), Array.from({ length: 20 }, (_, i) => i + 1)), `${where}: table of levels 1 to 20`);
  rowsEn.forEach((row, i) => {
    const other = rowsFr[i];
    const key = (r: typeof row) => [r.subclassFeature, ...r.features.map((f) => `${f.id} ${f.note !== null} ${f.improvement}`).sort()];
    report.check(other !== undefined && same(key(row), key(other)), `${where} level ${row.level}: ${key(row).join('; ')} in English, ${other && key(other).join('; ')} in French`, true);
  });

  const { progression, ability } = rules.CLASS_SPELLCASTING[def.id];
  const columns = def.columns;
  const levels: ClassLevelRow[] = rowsEn.map((row, i) => {
    const at = `${where} level ${row.level}`;
    const values = Object.fromEntries(
      columns.map((c) => [
        c.id,
        agreed(`${at} ${c.id}`, (r, lang) => {
          const cell = r.rows[i].cells[c.id];
          return cell === (lang === 'en' ? 'Unlimited' : 'Illimité') ? 'unlimited' : columnValue(cell, c.kind, lang);
        }, raw),
      ]),
    );
    const number = (id: string) =>
      agreed(`${at} ${id}`, (r) => {
        const cell = r.rows[i].cells[id];
        return cell === undefined || cell === '—' ? null : parseInt(cell, 10);
      }, raw);
    const slots = agreed(`${at} slots`, (r) => r.rows[i].slots, raw) as SlotCounts | null;
    const pactSlots = number('pact-slots');
    const computed = rules.maxSpellSlots([{ classId: def.id, level: row.level }], '2014');
    const casts = progression === 'full' || progression === 'half';
    report.check(same(slots, casts ? computed.slots : null), `${at}: slots ${JSON.stringify(slots)} are those of src/rules`, true);
    const pact = pactSlots === null ? null : { slots: pactSlots, slotLevel: number('pact-level') as SlotLevel };
    report.check(same(pact && [pact.slots, pact.slotLevel], computed.pact && [computed.pact.max, computed.pact.slotLevel]), `${at}: Pact Magic ${JSON.stringify(pact)} is that of src/rules`, true);
    const proficiencyBonus = agreed(`${at} proficiency`, (r) => r.rows[i].proficiencyBonus, raw);
    report.check(proficiencyBonus === rules.proficiencyBonus(row.level), `${at}: proficiency bonus +${proficiencyBonus}`, true);
    return {
      level: row.level,
      proficiencyBonus,
      features: row.features.map((f) => {
        const note = (lang: Lang, rows: typeof rowsEn) => {
          const found = rows[i].features.find((x) => x.id === f.id);
          return found?.note ?? (found?.improvement ? (lang === 'en' ? 'improvement' : 'amélioration') : null);
        };
        const en = note('en', rowsEn);
        return { id: f.id, note: en === null ? null : both(en, note('fr', rowsFr) ?? '') };
      }),
      subclassFeature: row.subclassFeature,
      values,
      cantrips: number('cantrips'),
      preparedSpells: null,
      slots,
      pact,
    };
  });

  const optionLists: OptionList[] = [];
  const features: ClassFeature[] = raw.en.features.map((en, k) => {
    const fr = raw.fr.features[k] ?? { name: '', nodes: [] };
    const id = ids[k];
    const at = `${where}/${id}`;
    const at4 = levels.filter((row) => row.features.some((f) => f.id === id)).map((row) => row.level);
    report.check(at4.length > 0, `${at}: listed in the features table`, true);

    const pairs = FEATURE_OPTIONS[at];
    const listed = pairs !== undefined || id === 'metamagic';
    const cut = (s: RawSection) => (listed ? sections(s.nodes, 4) : { intro: s.nodes, options: [] as RawSection[] });
    const partEn = cut(en);
    const partFr = cut(fr);
    const text = both(markup(partEn.intro, 'en', en.name), markup(partFr.intro, 'fr', fr.name));
    for (const lang of ['en', 'fr'] as const) {
      const named = TEXT_LEVEL[lang].exec(text[lang]);
      if (named) report.check(at4.includes(Number(named[1])), `${at} (${lang}): the text says level ${named[1]}, the table ${at4.join(', ')}`, true);
    }

    let options: ClassFeature['options'] = null;
    if (pairs) {
      options = {
        kind: 'choice',
        list: matchOptions(pairs, partEn.options, partFr.options, at).map((o) => ({
          id: o.id,
          name: o.name,
          cost: null,
          text: both(markup(o.en, 'en', o.name.en), markup(o.fr, 'fr', o.name.fr)),
        })),
      };
    }

    let optionList: string | null = null;
    if (id === 'metamagic') {
      optionList = 'metamagic-options';
      const list: ListedOption[] = matchOptions(METAMAGIC, partEn.options, partFr.options, at).map((o) => {
        const body = both(markup(o.en, 'en', o.name.en), markup(o.fr, 'fr', o.name.fr));
        const cost = metamagicCost(body.en, 'en');
        report.check(cost === metamagicCost(body.fr, 'fr'), `${at}/${o.id}: same cost in both languages`, true);
        report.check(cost !== null || o.id === 'twinned-spell', `${at}/${o.id}: cost ${cost}`, true);
        return { id: o.id, name: o.name, cost, prerequisite: null, repeatable: false, text: body };
      });
      optionLists.push({ id: optionList, name: both(en.name, fr.name), featureId: id, text, options: list });
    }
    if (id === 'eldritch-invocations') {
      optionList = 'eldritch-invocation-options';
      const invEn = raw.en.invocations ?? { intro: [], options: [] };
      const invFr = raw.fr.invocations ?? { intro: [], options: [] };
      const list: ListedOption[] = matchOptions(INVOCATIONS, invEn.options, invFr.options, at).map((o) => {
        const pe = prerequisite(o.en, 'en');
        const pf = prerequisite(o.fr, 'fr');
        report.check(same([pe.line === null, pe.level, pe.pact], [pf.line === null, pf.level, pf.pact]), `${at}/${o.id}: prerequisite "${pe.line}" / "${pf.line}"`, true);
        return {
          id: o.id,
          name: o.name,
          cost: null,
          prerequisite:
            pe.line === null
              ? null
              : // Without a level of its own, an invocation asks for the level that gives invocations.
                { level: pe.level ?? at4[0], option: pe.pact, cantrip: null, text: both(pe.line, pf.line ?? '') },
          repeatable: false,
          text: both(markup(pe.rest, 'en', o.name.en), markup(pf.rest, 'fr', o.name.fr)),
        };
      });
      optionLists.push({ id: optionList, name: both('Eldritch Invocations', 'Manifestations occultes'), featureId: id, text: both(markup(invEn.intro, 'en', ''), markup(invFr.intro, 'fr', '')), options: list });
    }

    const renamed = FRENCH_NAMES[at];
    if (renamed) report.check(fr.name === renamed.printed, `${at}: the French PDF prints "${renamed.printed}"`);
    return { id, name: both(en.name, renamed?.shown ?? fr.name), level: at4[0], levels: at4, text, options, feat: null, optionList };
  });

  const spellFeature = features.find((f) => f.id === (progression === 'pact' ? 'pact-magic' : 'spellcasting'));
  report.check((spellFeature !== undefined) === (ability !== null), `${where}: ${ability ? 'has' : 'has no'} spellcasting feature`, true);
  if (spellFeature && ability) {
    const en = /(\w+) is your spellcasting ability/.exec(spellFeature.text.en)?.[1].toLowerCase();
    const fr = /(\p{L}+) est (?:votre|la) caractéristique d’incantation/u.exec(spellFeature.text.fr)?.[1].toLowerCase();
    report.check(en !== undefined && ABILITY_EN[en] === ability && fr !== undefined && ABILITY_FR[fr] === ability, `${where}: spellcasting ability ${en} / ${fr}`);
  }

  const hitDie = agreed(`${where} hit die`, (r, lang) => Number((lang === 'en' ? /^1d(\d+) per / : /^1d(\d+) par /).exec(r.traits.hitDice)?.[1]), raw);
  report.check(hitDie === rules.CLASS_HIT_DIE[def.id], `${where}: hit die d${hitDie}`, true);
  const trait = (key: 'armor' | 'weapons' | 'tools') => both(ucfirst(raw.en.traits[key]), ucfirst(raw.fr.traits[key]));
  const noTool = agreed(`${where} no tool`, (r, lang) => r.traits.tools.toLowerCase() === NONE[lang].toLowerCase(), raw);

  const category = SUBCLASSES_51.find((s) => s.classId === def.id)!.categoryEn;
  const subclassLevel = features.find((f) => f.name.en === category)?.level ?? 0;
  report.check(subclassLevel > 0, `${where}: the subclass is chosen with "${category}"`, true);
  const own = subclasses.filter((s) => s.classId === def.id);
  const subclassLevels = [...new Set([subclassLevel, ...levels.filter((l) => l.subclassFeature).map((l) => l.level), ...own.flatMap((s) => s.features.map((f) => f.level))])].sort((a, b) => a - b);
  report.check(same(subclassLevels, SUBCLASS_LEVELS_51[def.id]), `${where}: subclass levels ${subclassLevels.join(', ')}`);
  report.check(own.length === 1 && own[0].firstLevel === subclassLevel, `${where}: subclass ${own.map((s) => s.id).join()} of srd-origins.json starts at level ${subclassLevel}`);

  return {
    id: def.id,
    edition: '2014',
    name: both(def.en, def.fr),
    hitDie: rules.CLASS_HIT_DIE[def.id],
    savingThrows: agreed(`${where} saving throws`, (r, lang) => savingThrows(r.traits.saves, lang), raw),
    skills: agreed(`${where} skills`, (r, lang) => skills(r.traits.skills, lang), raw) as Srd51Class['skills'],
    weapons: { text: trait('weapons') },
    armor: { text: trait('armor') },
    tools: noTool ? null : { text: trait('tools') },
    spellcasting: { progression, ability },
    subclassLevel,
    subclassLevels,
    subclasses: own.map((s) => s.id),
    columns: columns.map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
    levels,
    features,
    optionLists,
  };
}

/** Every string of the output: [path, value]. */
function* strings(value: unknown, path: string): Generator<[string, string]> {
  if (typeof value === 'string') yield [path, value];
  else if (Array.isArray(value)) for (const [i, v] of value.entries()) yield* strings(v, `${path}[${i}]`);
  else if (value !== null && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* strings(v, `${path}.${k}`);
}

/** Lines, bullets and table shape of a text: the same in both languages. */
function shape(text: string) {
  const lines = text.split('\n');
  return {
    paragraphs: lines.filter((l) => !l.startsWith('| ') && !l.startsWith('• ')).length,
    bullets: lines.filter((l) => l.startsWith('• ')).length,
    rows: lines.filter((l) => l.startsWith('| ')).map((l) => l.split(' | ').length),
  };
}

function checkTexts(classes: Srd51Class[], docs: Record<Lang, SrdDoc>): void {
  const problems: Record<string, string[]> = { empty: [], odd: [], furniture: [], start: [], end: [], shape: [] };
  const paragraphs: string[] = [];
  const texts: Record<Lang, string[]> = { en: [], fr: [] };
  const all = [...strings(classes, '$')];
  const byPath = new Map(all);
  for (const [path, value] of all) {
    const lang = /\.(en|fr)$/.exec(path)?.[1] as Lang | undefined;
    if (value === '') problems.empty.push(path);
    if (!lang) continue;
    texts[lang].push(value);
    for (const [re, label] of ACCIDENTS) {
      // "Destroys Undead of CR . . ." is printed so.
      const read = label === 'letter next to a digit' ? ordinals(value) : value.replace('CR . . .', 'CR');
      const m = re.exec(read);
      if (m) problems.odd.push(`${path}: ${label}: ${JSON.stringify(read.slice(Math.max(0, m.index - 30), m.index + 30))}`);
    }
    if (PAGE_FURNITURE.test(value)) problems.furniture.push(path);
    // The proficiency lists are printed without a final stop.
    if (!/\.text\.(en|fr)$/.test(path) || /\.(weapons|armor|tools)\.text\./.test(path)) continue;
    if (PAGE_NUMBER.test(value)) problems.furniture.push(path);
    for (const line of value.split('\n')) {
      if (/^\p{Ll}/u.test(line)) problems.start.push(`${path}: ${JSON.stringify(line.slice(0, 60))}`);
      if (!line.startsWith('| ') && !line.includes(' = ') && line.length > 60 && !/[.!?:;»”)]$/.test(line)) problems.end.push(`${path}: ${JSON.stringify(line.slice(-60))}`);
    }
    if (lang === 'en') {
      const fr = byPath.get(path.replace(/\.en$/, '.fr')) ?? '';
      const a = shape(value);
      const b = shape(fr);
      if (a.bullets !== b.bullets || !same(a.rows, b.rows) || new Set(a.rows).size > 2) problems.shape.push(`${path}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`);
      if (a.paragraphs !== b.paragraphs) paragraphs.push(`${path} (${a.paragraphs} / ${b.paragraphs})`);
    }
  }
  const labels: Record<string, string> = {
    empty: 'no empty field',
    odd: 'no soft hyphen, control character, cut word or punctuation accident',
    furniture: 'no page number, running footer or licence footer',
    start: 'no line starting in the middle of a sentence',
    end: 'no paragraph ending in the middle of a sentence',
    shape: 'same bullets and table shape in both languages',
  };
  for (const [key, list] of Object.entries(problems)) report.check(list.length === 0, `${labels[key]} (${list.length})${list.map((x) => `\n      ${x}`).join('')}`);
  report.info(`${paragraphs.length} texts have a different number of paragraphs in French and English`);
  for (const p of paragraphs) report.log(`      ${p}`);
  // For the reader of this report: words the text layer may have cut or glued.
  for (const lang of ['en', 'fr'] as const) {
    const vocab = buildVocabulary(docs[lang].lines);
    const counts = wordCounts(docs[lang].lines.map((l) => l.text));
    const output = texts[lang].join('\n');
    report.info(`${lang}: possibly cut words: ${[...new Set(splitWords(output, vocab))].join(', ') || 'none'}`);
    report.info(`${lang}: possibly glued words: ${[...new Set(gluedWords(output, counts))].join(', ') || 'none'}`);
  }
}

async function main(): Promise<void> {
  const notes: ParseNotes = { guessedHyphens: [], warnings: [] };
  report.log('SRD 5.1 classes build');
  report.section('Sources');
  const sink = (line: string) => report.log(`  ${line}`);
  const docs: Record<Lang, SrdDoc> = {
    en: loadDoc('classes51-en', await fetchPinned(EN_PDF_51, sink), layout51('en'), notes),
    fr: loadDoc('classes51-fr', await fetchPinned(FR_PDF_51, sink), layout51('fr'), notes),
  };
  const origins = JSON.parse(readFileSync(join(OUT_DIR, 'srd-origins.json'), 'utf8')) as { subclasses: Subclass[] };
  const subclasses = origins.subclasses.filter((s) => s.edition === '2014');

  report.section('Classes');
  const read = new Map(
    CLASSES.map((def): [string, Both] => {
      const sub = SUBCLASSES_51.find((s) => s.classId === def.id)!;
      return [def.id, { en: readClass(docs.en, def, sub.en, notes), fr: readClass(docs.fr, def, sub.fr, notes) }];
    }),
  );
  fillSorcererWeapons(read);
  for (const [id, raw] of read) {
    for (const lang of ['en', 'fr'] as const) {
      const missing = ['hitDice', 'armor', 'weapons', 'tools', 'saves', 'skills'].filter((k) => !raw[lang].traits[k as keyof RawClass['traits']]);
      if (missing.length > 0) throw new Error(`${lang} ${id}: labels not found: ${missing.join(', ')}`);
    }
  }
  const classes = CLASSES.map((def) => buildClass(def, read.get(def.id)!, subclasses));
  report.flushQuiet();
  report.section('Texts');
  report.check(classes.length === 12, `${classes.length} classes`);
  checkTexts(classes, docs);
  for (const fix of TEXT_FIXES) {
    report.check(fixesMet.filter((f) => f === fix.from).length === 1, `${fix.lang} p. ${fix.page}: the reviewed fix "${fix.from}" is met once`);
  }
  report.info(`line-end hyphens resolved without evidence in the class chapters: ${[...new Set(notes.guessedHyphens.filter((g) => !g.startsWith('SRD')))].length}`);
  for (const g of new Set(notes.guessedHyphens.filter((g) => !g.startsWith('SRD')))) report.log(`      ${g}`);

  if (process.env.SRD_CLASSES51_DUMP) writeFileSync(process.env.SRD_CLASSES51_DUMP, JSON.stringify(classes, null, 1));

  if (report.failures.length === 0) {
    const hash = sha256Of(new TextEncoder().encode(classes.map((c) => `${c.id}\n${JSON.stringify(c)}\n`).join(''))).slice(0, 12);
    const version = `${SRD_VERSION}+${hash}`;
    const count = (f: (c: Srd51Class) => number) => classes.reduce((n, c) => n + f(c), 0);
    const meta = {
      version,
      srdVersion: SRD_VERSION,
      edition: '2014',
      counts: {
        classes: classes.length,
        levels: count((c) => c.levels.length),
        features: count((c) => c.features.length),
        featureOptions: count((c) => c.features.reduce((n, f) => n + (f.options?.list.length ?? 0), 0)),
        listedOptions: count((c) => c.optionLists.reduce((n, l) => n + l.options.length, 0)),
      },
      sources: {
        english: { pdf: EN_PDF_51.name, sha256: EN_PDF_51.sha256 },
        french: { pdf: FR_PDF_51.name, sha256: FR_PDF_51.sha256 },
      },
    };
    mkdirSync(join(OUT_DIR, 'srd51-classes'), { recursive: true });
    let bytes = 0;
    for (const c of classes) {
      const data = `${JSON.stringify({ version, class: c })}\n`;
      bytes += Buffer.byteLength(data);
      writeFileSync(join(OUT_DIR, 'srd51-classes', `${c.id}.json`), data);
    }
    writeFileSync(join(OUT_DIR, 'srd51-classes.meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
    report.log('');
    report.log(`Wrote src/data/srd51-classes/ (${bytes} bytes, version ${version}) and srd51-classes.meta.json`);
    report.log(`Counts: ${JSON.stringify(meta.counts)}`);
  }
  report.log('');
  report.log(report.failures.length === 0 ? 'RESULT: all checks passed' : `RESULT: ${report.failures.length} check(s) failed`);
  for (const f of report.failures) report.log(`  - ${f.split('\n')[0]}`);
  console.log(report.lines.join('\n'));
  if (report.failures.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.log(report.lines.join('\n'));
  console.error(error);
  process.exitCode = 1;
});
