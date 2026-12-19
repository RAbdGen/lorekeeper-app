import type { AbilityBonuses, GrantedSpell, SizeCategory, Species, SpeciesOption } from '../../../src/data/origins.ts';
import type { Ability } from '../../../src/rules/abilities.ts';
import { Joiner, type ParseNotes } from '../parseChapter.ts';
import { joinItems, type PdfItem } from '../pdfLayout.ts';
import { foldKey, squash, Vocabulary } from '../textUtils.ts';
import type { ParaNode, SrdDoc, TableNode } from './docs.ts';
import type { Node } from './flow.ts';
import { findHeading, isHeading, isPara, isTable, splitAt, withoutLead } from './docs.ts';
import { buildRows, cleanChars } from './flow.ts';
import {
  ABILITY_EN,
  ABILITY_FR,
  CAPTION_HEADINGS,
  DAMAGE_EN,
  DAMAGE_FR,
  DRAGON_FR,
  OPTIONS_52,
  OPTION_SPELLS_52,
  RACES_51,
  RACE_SPELLS_51,
  SPECIES_52,
  SPECIES_SPELLS_52,
  TRAITS_51,
  TRAITS_52,
  slug,
} from './names.ts';
import type { Report } from './report.ts';

/** What the spell data gives: English name -> slug and French name. */
export interface SpellIndex {
  bySlug(name: string): { slug: string; fr: string } | null;
}

interface RawTrait {
  name: string;
  text: string;
  /** Run-in paragraphs that follow the trait (list of options, bold but not italic). */
  options: { lead: string; text: string }[];
}

interface RawSpecies {
  name: string;
  /** 2024: the three labelled lines; 2014: empty. */
  labels: string[];
  /** 2014: the introduction paragraph. */
  intro: string | null;
  traits: RawTrait[];
  /** Sub-sections (2014 subraces): heading and what they hold. */
  subs: { name: string; intro: string | null; traits: RawTrait[] }[];
  tables: TableNode[];
}

const OPTION_LEAD = (p: ParaNode): boolean => p.lead !== null && !p.leadItalic;

/** Reads traits out of the body of a species (or subrace): italic run-in leads start a trait. */
function readTraits(body: readonly Node[], tables: TableNode[]): { intro: string | null; labels: string[]; traits: RawTrait[] } {
  const labels: string[] = [];
  const intro: string[] = [];
  const traits: RawTrait[] = [];
  let current: RawTrait | null = null;
  for (const n of body) {
    if (isTable(n)) {
      tables.push(n);
      continue;
    }
    if (!isPara(n)) continue;
    if (n.label && n.lead === null && traits.length === 0) {
      labels.push(n.text);
      continue;
    }
    if (n.lead !== null && n.leadItalic) {
      current = { name: n.lead, text: withoutLead(n), options: [] };
      traits.push(current);
    } else if (OPTION_LEAD(n)) {
      if (!current) throw new Error(`Option paragraph "${n.lead}" before any trait`);
      current.options.push({ lead: n.lead ?? '', text: withoutLead(n) });
    } else if (current) {
      const last = current.options[current.options.length - 1];
      if (last) last.text += `\n${n.text}`;
      else current.text += `\n${n.text}`;
    } else {
      intro.push(n.text);
    }
  }
  return { intro: intro.length > 0 ? intro.join('\n') : null, labels, traits };
}

// ---------------------------------------------------------------------------
// Parsing of the PDFs
// ---------------------------------------------------------------------------

function speciesRange52(doc: SrdDoc, lang: 'en' | 'fr') {
  const nodes = doc.nodes;
  const start = findHeading(nodes, 3, lang === 'en' ? 'Species Descriptions' : 'Description des espèces');
  if (start < 0) throw new Error(`${doc.id}: species chapter not found`);
  let end = start + 1;
  while (end < nodes.length && !(isHeading(nodes[end]) && (nodes[end] as { level: number }).level <= 1)) end += 1;
  return nodes.slice(start + 1, end);
}

function readSpecies52(doc: SrdDoc, lang: 'en' | 'fr'): RawSpecies[] {
  return splitAt(speciesRange52(doc, lang), 4).map(({ heading, body }) => {
    const tables: TableNode[] = [];
    const { labels, traits } = readTraits(body, tables);
    return { name: heading.text, labels, intro: null, traits, subs: [], tables };
  });
}

function readRaces51(doc: SrdDoc): RawSpecies[] {
  const nodes = doc.nodes;
  const first = findHeading(nodes, 2, /^(Dwarf|Elf|Nain|Elfe)$/);
  const start = nodes.findIndex((n, i) => isHeading(n) && n.level === 1 && i < first && /^(Races)$/.test(n.text));
  const from = start >= 0 ? start : 0;
  let end = from + 1;
  while (end < nodes.length && !(isHeading(nodes[end]) && (nodes[end] as { level: number }).level === 1)) end += 1;
  const range = nodes.slice(from + 1, end);
  return splitAt(range, 2).map(({ heading, body }) => {
    // body: level-3 "X Traits" heading, then traits; level-4 headings start subraces (or title a table).
    const tables: TableNode[] = [];
    const head: Node[] = [];
    const subBodies: { name: string; body: Node[] }[] = [];
    for (const n of body) {
      if (isHeading(n) && n.level === 4 && !CAPTION_HEADINGS.has(n.text.toLowerCase())) {
        subBodies.push({ name: n.text, body: [] });
        continue;
      }
      if (isHeading(n)) continue;
      (subBodies.length > 0 ? subBodies[subBodies.length - 1].body : head).push(n);
    }
    const main = readTraits(head, tables);
    const subsRead = subBodies.map((s) => {
      const r = readTraits(s.body, tables);
      return { name: s.name, intro: r.intro, traits: r.traits };
    });
    return { name: heading.text, labels: [], intro: main.intro, traits: main.traits, subs: subsRead, tables };
  });
}

// ---------------------------------------------------------------------------
// Tables read from the items (the lineage tables span both columns of the page)
// ---------------------------------------------------------------------------

interface WideRow {
  name: string;
  level1: string;
  level3: string;
  level5: string;
}

/**
 * Reads a table that runs across both columns (name, level 1 benefit, level 3 and level 5 spells): the
 * line reader splits those in two, so the cells are read from the raw items of the page.
 */
function readWideTable(doc: SrdDoc, caption: string, joiner: Joiner): WideRow[] {
  const cap = doc.items.filter((i) => i.bold && i.font.size === 16 && squash(i.text) === caption);
  if (cap.length !== 1) throw new Error(`${doc.id}: ${cap.length} captions "${caption}"`);
  const c = cap[0];
  const onPage = doc.items.filter((i) => i.page === c.page && i.top > c.top);
  const header = onPage.filter((i) => i.bold && i.font.size === 14 && i.top < c.top + 40).sort((a, b) => a.left - b.left);
  if (header.length !== 4) throw new Error(`${doc.id}: table "${caption}" has ${header.length} header cells`);
  const lefts = header.map((h) => h.left);
  const headerTop = header[0].top;
  const body = onPage.filter(
    (i) => i.top > headerTop + 8 && !i.bold && /GillSans/.test(i.font.family) && i.font.size <= 14 && i.top < 1100 && i.text.trim() !== '',
  );
  const column = (i: PdfItem): number => lefts.reduce((best, l, k) => (l <= i.left + 6 ? k : best), 0);
  // A row starts with a name in the first column; a name wrapped on two lines is one row.
  const names = body.filter((i) => column(i) === 0).sort((a, b) => a.top - b.top);
  const starts: { top: number; items: PdfItem[] }[] = [];
  for (const n of names) {
    const last = starts[starts.length - 1];
    if (last && n.top - last.items[last.items.length - 1].top < 20) last.items.push(n);
    else starts.push({ top: n.top, items: [n] });
  }
  return starts.map((s, k) => {
    const to = k + 1 < starts.length ? starts[k + 1].top - 3 : Infinity;
    const inRow = body.filter((i) => i.top >= s.top - 3 && i.top < to);
    const cell = (col: number): string => {
      const items = inRow.filter((i) => column(i) === col).sort((a, b) => a.top - b.top || a.left - b.left);
      const rows: PdfItem[][] = [];
      for (const it of items) {
        const r = rows[rows.length - 1];
        if (r && Math.abs(it.top - r[0].top) <= 4) r.push(it);
        else rows.push([it]);
      }
      return joiner.join(rows.map((r) => squash(cleanChars(joinItems([...r].sort((a, b) => a.left - b.left))))));
    };
    return { name: cell(0), level1: cell(1), level3: cell(2), level5: cell(3) };
  });
}

// ---------------------------------------------------------------------------
// Structured fields
// ---------------------------------------------------------------------------

const labelValue = (line: string): string => squash(line.replace(/^[^:]*:\s*/, ''));

export function sizesEn(text: string): SizeCategory[] {
  const found = [...text.matchAll(/\b(Small|Medium)\b/g)].map((m) => m[1].toLowerCase() as SizeCategory);
  return [...new Set(found)];
}

export function sizesFr(text: string): SizeCategory[] {
  const found = [...text.matchAll(/(?:^|\bou )([MP]) \(/g)].map((m) => (m[1] === 'P' ? 'small' : 'medium') as SizeCategory);
  return [...new Set(found)];
}

export function speedEnFeet(text: string): number | null {
  const m = /(\d+) feet/.exec(text);
  return m ? Number(m[1]) : null;
}

/** French speeds are metres: 1 ft = 0.3 m (7,50 m = 25 ft, 10,50 m = 35 ft). */
export function speedFrFeet(text: string): number | null {
  const m = /(\d+(?:,\d+)?) m\b/.exec(text);
  return m ? Math.round(Number(m[1].replace(',', '.')) / 0.3) : null;
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, un: 1, une: 1, deux: 2, trois: 3 };

/** "Your Constitution score increases by 2" (and the Human and Half-Elf variants), English. */
export function bonusesEn(text: string): AbilityBonuses {
  const fixed: Partial<Record<Ability, number>> = {};
  for (const m of text.matchAll(/[Yy]our (\w+) score increases by (\d)/g)) {
    const a = ABILITY_EN[m[1].toLowerCase()];
    if (a) fixed[a] = Number(m[2]);
  }
  const choices: AbilityBonuses['choices'] = [];
  if (/Your ability scores each increase by 1/.test(text)) {
    for (const a of Object.values(ABILITY_EN)) fixed[a] = 1;
  }
  const c = /(\w+) other ability scores of your choice increase by (\d)/.exec(text);
  if (c) choices.push({ count: NUMBER_WORDS[c[1].toLowerCase()], amount: Number(c[2]), except: Object.keys(fixed) as Ability[] });
  return { fixed, choices };
}

export function bonusesFr(text: string): AbilityBonuses {
  const fixed: Partial<Record<Ability, number>> = {};
  for (const m of text.matchAll(/[Vv]otre valeur (?:de |d’)([\p{L}]+) augmente de (\d)/gu)) {
    const a = ABILITY_FR[m[1].toLowerCase()];
    if (a) fixed[a] = Number(m[2]);
  }
  if (/Chacune de vos valeurs de caractéristique augmente de 1/.test(text)) {
    for (const a of Object.values(ABILITY_FR)) fixed[a] = 1;
  }
  const choices: AbilityBonuses['choices'] = [];
  const c = /valeur de (\p{L}+) autres caractéristiques de votre choix augmente de (\d)/u.exec(text);
  const d = /La valeur de (\p{L}+) autres caractéristiques/u.exec(text);
  const word = (c ?? d)?.[1];
  const amount = /autres caractéristiques de votre choix augmente de (\d)/.exec(text);
  if (word && amount) choices.push({ count: NUMBER_WORDS[word.toLowerCase()], amount: Number(amount[1]), except: Object.keys(fixed) as Ability[] });
  return { fixed, choices };
}

const sameBonuses = (a: AbilityBonuses, b: AbilityBonuses): boolean => JSON.stringify(sortedBonuses(a)) === JSON.stringify(sortedBonuses(b));
function sortedBonuses(b: AbilityBonuses) {
  return {
    fixed: Object.entries(b.fixed).sort(([x], [y]) => x.localeCompare(y)),
    choices: b.choices.map((c) => ({ ...c, except: [...c.except].sort() })),
  };
}

// ---------------------------------------------------------------------------
// Merging English and French
// ---------------------------------------------------------------------------

function mergeTraits(
  where: string,
  en: readonly RawTrait[],
  fr: readonly RawTrait[],
  frNames: (enName: string) => string[],
  report: Report,
  frFix: (name: string) => string,
): { id: string; name: { en: string; fr: string }; text: { en: string; fr: string }; enRaw: RawTrait; frRaw: RawTrait }[] {
  const used = new Set<number>();
  const out = en.map((e) => {
    const accepted = frNames(e.name);
    const idx = fr.findIndex((f, i) => !used.has(i) && accepted.includes(f.name));
    if (idx < 0) {
      report.fail(`${where}: no French trait for "${e.name}" (expected ${accepted.join(' / ')}; French has ${fr.map((f) => f.name).join(', ')})`);
      return null;
    }
    used.add(idx);
    const f = fr[idx];
    const fixed = frFix(f.name);
    if (fixed !== f.name) report.info(`${where}: French trait name "${f.name}" is a typo of the PDF, written "${fixed}"`);
    return { id: slug(e.name), name: { en: e.name, fr: fixed }, text: { en: e.text, fr: f.text }, enRaw: e, frRaw: f };
  });
  fr.forEach((f, i) => {
    if (!used.has(i)) report.fail(`${where}: French trait "${f.name}" has no English counterpart`);
  });
  return out.filter((x): x is NonNullable<typeof x> => x !== null);
}

/** French misprints of the 5.1 PDF in names (the text itself is kept as printed). */
const FR_NAME_FIXES: Record<string, string> = { 'Vision ans le noir': 'Vision dans le noir' };
const fixFr = (name: string): string => FR_NAME_FIXES[name] ?? name;

function grantedSpells(
  where: string,
  list: [string, number][] | undefined,
  texts: { en: Record<number, string>; fr: Record<number, string> },
  spells: SpellIndex,
  report: Report,
): GrantedSpell[] {
  const out: GrantedSpell[] = [];
  for (const [name, level] of list ?? []) {
    const s = spells.bySlug(name);
    if (!s) {
      report.fail(`${where}: spell "${name}" is not in the SRD spells`);
      continue;
    }
    const inEn = foldKey(texts.en[level] ?? '').includes(foldKey(name));
    const inFr = foldKey(texts.fr[level] ?? '').includes(foldKey(s.fr));
    report.check(inEn, `${where}: English text of level ${level} mentions "${name}"`, true);
    report.check(inFr, `${where}: French text of level ${level} mentions "${s.fr}"`, true);
    out.push({ slug: s.slug, level });
  }
  return out;
}

export function buildSpecies52(en: SrdDoc, fr: SrdDoc, spells: SpellIndex, notes: ParseNotes, report: Report): Species[] {
  const enRaw = readSpecies52(en, 'en');
  const frRaw = readSpecies52(fr, 'fr');
  const vocabEn = new Vocabulary();
  for (const l of en.lines) vocabEn.add(l.text);
  const vocabFr = new Vocabulary();
  for (const l of fr.lines) vocabFr.add(l.text);
  const joinerEn = new Joiner(vocabEn, notes, () => 'lineage table en');
  const joinerFr = new Joiner(vocabFr, notes, () => 'lineage table fr');

  report.check(enRaw.length === SPECIES_52.length, `SRD 5.2.1 English: ${enRaw.length} species (${enRaw.map((s) => s.name).join(', ')})`);
  report.check(frRaw.length === SPECIES_52.length, `SRD 5.2.1 French: ${frRaw.length} species (${frRaw.map((s) => s.name).join(', ')})`);

  const result: Species[] = [];
  for (const def of SPECIES_52) {
    const e = enRaw.find((s) => s.name === def.en);
    const f = frRaw.find((s) => s.name === def.fr);
    const where = `species ${def.id}`;
    if (!e || !f) {
      report.fail(`${where}: missing in the ${!e ? 'English' : 'French'} PDF`);
      continue;
    }
    const dict = TRAITS_52[def.id] ?? {};
    const traits = mergeTraits(where, e.traits, f.traits, (n) => (dict[n] ? [dict[n]] : []), report, (n) => n);
    report.check(e.traits.length === f.traits.length, `${where}: ${e.traits.length} English and ${f.traits.length} French traits`);

    // labels: creature type, size, speed
    const [, sizeEn = '', speedEn = ''] = e.labels.map(labelValue);
    const [, sizeFr = '', speedFr = ''] = f.labels.map(labelValue);
    report.check(e.labels.length === 3 && f.labels.length === 3, `${where}: three labelled lines (type, size, speed) in both languages`);
    const sizes = sizesEn(sizeEn);
    report.check(JSON.stringify(sizes) === JSON.stringify(sizesFr(sizeFr)), `${where}: size categories ${sizes.join('+')} in both languages`);
    const speedFt = speedEnFeet(speedEn);
    report.check(speedFt !== null && speedFt === speedFrFeet(speedFr), `${where}: speed ${speedFt} ft = "${speedFr}"`);

    // options
    const optDef = OPTIONS_52[def.id];
    let options: SpeciesOption[] = [];
    let optionsTraitId: string | null = null;
    if (optDef) {
      optionsTraitId = slug(optDef.trait);
      const tr = traits.find((t) => t.name.en === optDef.trait);
      report.check(tr !== undefined, `${where}: choice trait "${optDef.trait}" found in both languages`);
      if (optDef.source === 'run-in' && tr) {
        const enOpts = tr.enRaw.options;
        const frOpts = tr.frRaw.options;
        report.check(enOpts.length === optDef.options.length && frOpts.length === optDef.options.length, `${where}: ${enOpts.length} English and ${frOpts.length} French run-in options`);
        options = optDef.options.map((o): SpeciesOption | null => {
          const eo = enOpts.find((x) => x.lead === o.en || new RegExp(`\\(${o.en}\\)$`).test(x.lead));
          const fo = frOpts.find((x) => x.lead === o.fr || x.lead.endsWith(`(${o.fr})`));
          if (!eo || !fo) {
            report.fail(`${where}: option ${o.id} not found (${o.en} / ${o.fr})`);
            return null;
          }
          const key = `${def.id}/${o.id}`;
          const spellTexts = { en: { 1: eo.text }, fr: { 1: fo.text } };
          const text = {
            en: o.id.endsWith('giant') ? `${eo.lead}. ${eo.text}` : eo.text,
            fr: o.id.endsWith('giant') ? `${fo.lead}. ${fo.text}` : fo.text,
          };
          return {
            id: o.id,
            kind: optDef.kind,
            name: { en: o.en, fr: o.fr.charAt(0).toUpperCase() + o.fr.slice(1) },
            text,
            traits: [],
            abilityBonuses: null,
            speedFt: null,
            damageType: null,
            spells: grantedSpells(`${where}/${o.id}`, OPTION_SPELLS_52[key], spellTexts, spells, report),
          } satisfies SpeciesOption;
        }).filter((x): x is SpeciesOption => x !== null);
      } else if (optDef.source === 'wide-table') {
        const caps = def.id === 'elf' ? ['Elven Lineages', 'Lignages elfiques'] : ['Fiendish Legacies', 'Héritages fiélons'];
        const enRows = readWideTable(en, caps[0], joinerEn);
        const frRows = readWideTable(fr, caps[1], joinerFr);
        report.check(enRows.length === optDef.options.length && frRows.length === optDef.options.length, `${where}: ${enRows.length} English and ${frRows.length} French table rows`);
        options = optDef.options.map((o): SpeciesOption | null => {
          const er = enRows.find((r) => r.name === o.en);
          const fr2 = frRows.find((r) => r.name === o.fr);
          if (!er || !fr2) {
            report.fail(`${where}: lineage row ${o.id} not found (${o.en} / ${o.fr}; rows ${enRows.map((r) => r.name).join(', ')} | ${frRows.map((r) => r.name).join(', ')})`);
            return null;
          }
          const spellTexts = {
            en: { 1: er.level1, 3: er.level3, 5: er.level5 },
            fr: { 1: fr2.level1, 3: `${fr2.level3} ${fr2.level5}`, 5: `${fr2.level3} ${fr2.level5}` },
          };
          const spd = /Speed increases to (\d+) feet/.exec(er.level1);
          const spdFr = /Vitesse passe à ([\d,]+) m/.exec(fr2.level1);
          const speedOverride = spd ? Number(spd[1]) : null;
          report.check(
            (speedOverride === null && spdFr === null) || (spdFr !== null && speedFrFeet(`${spdFr[1]} m`) === speedOverride),
            `${where}/${o.id}: speed override ${speedOverride} in both languages`,
            true,
          );
          return {
            id: o.id,
            kind: optDef.kind,
            name: { en: o.en, fr: o.fr },
            text: { en: er.level1, fr: fr2.level1 },
            traits: [],
            abilityBonuses: null,
            speedFt: speedOverride,
            damageType: null,
            spells: grantedSpells(`${where}/${o.id}`, OPTION_SPELLS_52[`${def.id}/${o.id}`], spellTexts, spells, report),
          };
        }).filter((x): x is SpeciesOption => x !== null);
      } else {
        // dragon table: Dragon | Damage Type, twice per line
        const grab = (doc: SrdDoc, table: TableNode | undefined): Map<string, string> => {
          const map = new Map<string, string>();
          if (!table) return map;
          const vocab = new Vocabulary();
          const rows = buildRows(table.lines, new Joiner(vocab, notes, () => 'dragon table'), 5)
            .slice(1)
            // The PDF prints "Copper Acid" as one text run.
            .map((r) => (r.length === 3 ? [...(/^(.+) (\S+)$/.exec(r[0])?.slice(1, 3) ?? [r[0]]), r[1], r[2]] : r))
            .filter((r) => r.length === 4);
          for (const r of rows) {
            map.set(r[0], r[1]);
            map.set(r[2], r[3]);
          }
          return map;
        };
        const enMap = grab(en, e.tables.find((t) => t.caption === 'Draconic Ancestors'));
        const frMap = grab(fr, f.tables.find((t) => t.caption === 'Ancêtres draconiques'));
        report.check(enMap.size === 10 && frMap.size === 10, `${where}: ${enMap.size} English and ${frMap.size} French dragons in the table`);
        options = optDef.options.map((o) => {
          const dmgEn = enMap.get(o.en)?.toLowerCase() ?? '';
          const dmgFrWord = frMap.get(o.fr)?.toLowerCase() ?? '';
          const dmgFr = DAMAGE_FR[dmgFrWord] ?? dmgFrWord;
          report.check(DAMAGE_EN.includes(dmgEn) && dmgEn === dmgFr, `${where}/${o.id}: damage type ${dmgEn} = ${dmgFrWord}`, true);
          return {
            id: o.id,
            kind: optDef.kind,
            name: { en: o.en, fr: o.fr },
            text: null,
            traits: [],
            abilityBonuses: null,
            speedFt: null,
            damageType: dmgEn,
            spells: [],
          } satisfies SpeciesOption;
        });
      }
    }

    const tSpells = SPECIES_SPELLS_52[def.id];
    const speciesSpellTexts = { en: { 1: traits.map((t) => t.text.en).join('\n') }, fr: { 1: traits.map((t) => t.text.fr).join('\n') } };
    result.push({
      id: def.id,
      edition: '2024',
      name: { en: def.en, fr: def.fr },
      description: null,
      traits: traits.map((t) => ({ id: t.id, name: t.name, text: t.text })),
      sizeText: { en: sizeEn, fr: sizeFr },
      sizes,
      speedFt: speedFt ?? 0,
      abilityBonuses: null,
      optionsTraitId,
      options,
      spells: grantedSpells(`${where}/species`, tSpells, speciesSpellTexts, spells, report),
    });
  }
  return result;
}

export function buildRaces51(en: SrdDoc, fr: SrdDoc, spells: SpellIndex, notes: ParseNotes, report: Report): Species[] {
  const enRaw = readRaces51(en);
  const frRaw = readRaces51(fr);
  report.check(enRaw.length === RACES_51.length, `SRD 5.1 English: ${enRaw.length} races (${enRaw.map((s) => s.name).join(', ')})`);
  report.check(frRaw.length === RACES_51.length, `SRD 5.1 French: ${frRaw.length} races (${frRaw.map((s) => s.name).join(', ')})`);
  const result: Species[] = [];
  for (const def of RACES_51) {
    const e = enRaw.find((r) => r.name === def.en);
    const f = frRaw.find((r) => r.name === def.fr);
    const where = `race ${def.id}`;
    if (!e || !f) {
      report.fail(`${where}: missing in the ${!e ? 'English' : 'French'} PDF`);
      continue;
    }
    const names = (n: string) => TRAITS_51[n] ?? [];
    const traits = mergeTraits(where, e.traits, f.traits, names, report, fixFr);
    report.check(e.traits.length === f.traits.length, `${where}: ${e.traits.length} English and ${f.traits.length} French traits`);
    // French order follows the English one in 5.1: confirm it (it is a property of the source, not a requirement).
    const sameOrder = traits.every((t, i) => f.traits[i] === t.frRaw);
    if (!sameOrder) report.info(`${where}: traits are in a different order in French`);

    const get = (list: ReturnType<typeof mergeTraits>, name: string) => list.find((t) => t.name.en === name);
    const asi = get(traits, 'Ability Score Increase');
    const sizeT = get(traits, 'Size');
    const speedT = get(traits, 'Speed');
    const bonusEn = asi ? bonusesEn(asi.text.en) : { fixed: {}, choices: [] };
    const bonusFr = asi ? bonusesFr(asi.text.fr) : { fixed: {}, choices: [] };
    report.check(sameBonuses(bonusEn, bonusFr) && (Object.keys(bonusEn.fixed).length > 0 || bonusEn.choices.length > 0), `${where}: ability bonuses ${JSON.stringify(sortedBonuses(bonusEn))} in both languages`, true);
    const sizeEn = /[Yy]our size is (Small|Medium)/.exec(sizeT?.text.en ?? '')?.[1].toLowerCase() as SizeCategory | undefined;
    const sizeFrCat = /Vous êtes de taille ([MP])\b/.exec(sizeT?.text.fr ?? '')?.[1];
    report.check(sizeEn !== undefined && (sizeFrCat === 'P' ? 'small' : 'medium') === sizeEn, `${where}: size ${sizeEn} = taille ${sizeFrCat}`, true);
    const speedFt = /base walking speed is (\d+) feet/.exec(speedT?.text.en ?? '')?.[1];
    const speedFr = /est de ([\d,]+) m\b/.exec(speedT?.text.fr ?? '')?.[1];
    report.check(speedFt !== undefined && speedFr !== undefined && Number(speedFt) === speedFrFeet(`${speedFr} m`), `${where}: speed ${speedFt} ft = ${speedFr} m`, true);

    // subraces and draconic ancestry
    const options: SpeciesOption[] = [];
    let optionsTraitId: string | null = null;
    if (def.sub) {
      const es = e.subs.find((s) => s.name === def.sub!.en);
      const fs = f.subs.find((s) => s.name === def.sub!.fr);
      report.check(e.subs.length === 1 && f.subs.length === 1, `${where}: one subrace in each language (${e.subs.map((s) => s.name).join(',')} | ${f.subs.map((s) => s.name).join(',')})`);
      if (es && fs) {
        const subTraits = mergeTraits(`${where}/${def.sub.id}`, es.traits, fs.traits, names, report, fixFr);
        const subAsi = get(subTraits, 'Ability Score Increase');
        const bEn = subAsi ? bonusesEn(subAsi.text.en) : { fixed: {}, choices: [] };
        const bFr = subAsi ? bonusesFr(subAsi.text.fr) : { fixed: {}, choices: [] };
        report.check(sameBonuses(bEn, bFr) && Object.keys(bEn.fixed).length > 0, `${where}/${def.sub.id}: ability bonuses ${JSON.stringify(sortedBonuses(bEn))} in both languages`, true);
        const speedOverride = null;
        options.push({
          id: def.sub.id,
          kind: 'subrace',
          name: { en: def.sub.en, fr: def.sub.fr },
          text: es.intro && fs.intro ? { en: es.intro, fr: fs.intro } : null,
          traits: subTraits.map((t) => ({ id: t.id, name: t.name, text: t.text })),
          abilityBonuses: bEn,
          speedFt: speedOverride,
          damageType: null,
          spells: [],
        });
        report.check(es.intro !== null && fs.intro !== null, `${where}/${def.sub.id}: introduction paragraph in both languages`, true);
        optionsTraitId = null;
      }
    }
    if (def.id === 'dragonborn') {
      const tEn = e.tables[0];
      const tFr = f.tables[0];
      const parse = (t: TableNode | undefined) => (t ? t.rows.slice(1) : []);
      const rowsEn = parse(tEn);
      const rowsFr = parse(tFr);
      report.check(rowsEn.length === 10 && rowsFr.length === 10, `${where}: ${rowsEn.length} English and ${rowsFr.length} French draconic ancestries`);
      for (const [colorEn, colorFr] of Object.entries(DRAGON_FR)) {
        const re = rowsEn.find((r) => r[0] === colorEn);
        const rf = rowsFr.find((r) => r[0] === colorFr);
        if (!re || !rf) {
          report.fail(`${where}: dragon ${colorEn}/${colorFr} not in the table`);
          continue;
        }
        const dmgEn = re[1].toLowerCase();
        const dmgFr = DAMAGE_FR[rf[1].toLowerCase()] ?? rf[1].toLowerCase();
        report.check(DAMAGE_EN.includes(dmgEn) && dmgEn === dmgFr, `${where}/${colorEn}: damage type ${dmgEn} = ${rf[1]}`, true);
        options.push({
          id: slug(`${colorEn} dragon`),
          kind: 'ancestry',
          name: { en: colorEn, fr: colorFr },
          text: { en: re.slice(2).join(' | '), fr: rf.slice(2).join(' | ') },
          traits: [],
          abilityBonuses: null,
          speedFt: null,
          damageType: dmgEn,
          spells: [],
        });
      }
      optionsTraitId = 'draconic-ancestry';
    }

    const raceSpells = RACE_SPELLS_51[def.id];
    const spellTexts = {
      en: { 1: traits.map((t) => t.text.en).join('\n'), 3: traits.map((t) => t.text.en).join('\n'), 5: traits.map((t) => t.text.en).join('\n') },
      fr: { 1: traits.map((t) => t.text.fr).join('\n'), 3: traits.map((t) => t.text.fr).join('\n'), 5: traits.map((t) => t.text.fr).join('\n') },
    };
    result.push({
      id: def.id,
      edition: '2014',
      name: { en: def.en, fr: def.fr },
      description: e.intro && f.intro ? { en: e.intro, fr: f.intro } : null,
      traits: traits.map((t) => ({ id: t.id, name: t.name, text: t.text })),
      sizeText: { en: sizeT?.text.en ?? '', fr: sizeT?.text.fr ?? '' },
      sizes: sizeEn ? [sizeEn] : [],
      speedFt: speedFt ? Number(speedFt) : 0,
      abilityBonuses: bonusEn,
      optionsTraitId,
      options,
      spells: grantedSpells(`${where}/race`, raceSpells, spellTexts, spells, report),
    });
  }
  return result;
}
