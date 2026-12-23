import type {
  ClassFeature,
  ClassLevelRow,
  EquipmentPackage,
  FeatIndexEntry,
  ListedOption,
  OptionList,
  SrdClass,
} from '../../../src/data/classes.ts';
import type { LocalizedText, Subclass } from '../../../src/data/origins.ts';
import type { Ability } from '../../../src/rules/abilities.ts';
import type { CasterProgression, SrdClassId } from '../../../src/rules/classes.ts';
import type { HitDie } from '../../../src/rules/hitPoints.ts';
import type { SkillId } from '../../../src/rules/skills.ts';
import type { SlotCounts, SlotLevel } from '../../../src/rules/spellcasting.ts';
import { isPara } from '../origins/docs.ts';
import type { Node } from '../origins/flow.ts';
import { slug } from '../origins/names.ts';
import type { Report } from '../origins/report.ts';
import { squash } from '../textUtils.ts';
import type { Lang, RawLevelTable } from './docs.ts';
import { COLUMNS, COMMON_FEATURES, FEATS, FEAT_CATEGORIES, FEATURES, FEATURE_OPTIONS, OPTION_LISTS, TABLE_ALIASES } from './names.ts';
import type { RawClass, RawFeat, RawFeature } from './read.ts';
import { isRepeatable, markup } from './read.ts';
import type { Cleaner } from './text.ts';
import * as values from './values.ts';

/** The parts of `src/rules` the build checks the PDFs against. */
export interface Rules {
  CLASS_SPELLCASTING: Record<SrdClassId, { progression: CasterProgression; ability: Ability | null }>;
  CLASS_HIT_DIE: Record<SrdClassId, HitDie>;
  SKILL_IDS: readonly SkillId[];
  proficiencyBonus(level: number): number;
  maxSpellSlots(classes: { classId: SrdClassId; level: number }[], edition: '2024'): { slots: SlotCounts; pact: { max: number; slotLevel: SlotLevel } | null };
}

export interface MergeContext {
  cleaner: Cleaner;
  report: Report;
  rules: Rules;
  subclasses: Subclass[];
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The French cell of a name table, or a failure. */
const frOf = (pairs: readonly (readonly [string, string])[], en: string): string | undefined => pairs.find(([e]) => e === en)?.[1];

const SUBCLASS_ROW = { en: 'Subclass feature', fr: 'Aptitude de sous-classe' } as const;

/** "Action Surge (one use), Tactical Mind" -> names and notes. */
export function splitFeatures(cell: string): { name: string; note: string | null }[] {
  if (cell === '—') return [];
  return cell.split(', ').map((t) => {
    const m = /^(.+?)(?: \((.+)\))?$/.exec(t);
    return { name: m?.[1] ?? t, note: m?.[2] ?? null };
  });
}

/** Feet of a "+10 ft." / "+3 m" cell (1.5 m for 5 ft). */
function feet(cell: string, lang: Lang): number {
  const m = (lang === 'en' ? /^\+(\d+) ft\.$/ : /^\+(\d+(?:,\d+)?) m$/).exec(cell);
  if (!m) throw new Error(`not a distance: "${cell}"`);
  return lang === 'en' ? Number(m[1]) : (Number(m[1].replace(',', '.')) / 1.5) * 5;
}

export function columnValue(cell: string, kind: SrdClass['columns'][number]['kind'], lang: Lang): number | string | null {
  if (cell === '—') return null;
  const re = { count: /^\d+$/, bonus: /^\+\d+$/, die: /^[dD]\d+$/, dice: /^\d+d\d+$/, feet: /^\+/ }[kind];
  if (!re.test(cell)) throw new Error(`"${cell}" is no ${kind}`);
  if (kind === 'feet') return feet(cell, lang);
  return kind === 'dice' ? cell : Number(cell.replace(/^[+dD]/, ''));
}

interface ReadRow extends Omit<ClassLevelRow, 'features'> {
  features: { name: string; note: string | null }[];
}

/** Interprets a features table; the column titles must be exactly the expected ones. */
function readTable(table: RawLevelTable, classId: SrdClassId, lang: Lang, progression: CasterProgression): ReadRow[] {
  const T = {
    en: { head: ['Level', 'Proficiency Bonus', 'Class Features'], cantrips: 'Cantrips', prepared: 'Prepared Spells', pact: ['Spell Slots', 'Slot Level'], banner: 'Spell Slots per Spell Level' },
    fr: { head: ['Niveau', 'Bonus de maîtrise', 'Aptitudes de classe'], cantrips: 'Sorts mineurs', prepared: 'Sorts préparés', pact: ['Emplacements de sort', 'Niveau des emplacements'], banner: 'Emplacements par niveau de sort' },
  }[lang];
  const own = COLUMNS[classId];
  const slotCount = { full: 9, half: 5, pact: 0, none: 0 }[progression];
  const expected = [
    ...T.head,
    ...own.map((c) => c[lang]),
    ...(progression === 'full' || progression === 'pact' ? [T.cantrips] : []),
    ...(progression !== 'none' ? [T.prepared] : []),
    ...Array.from({ length: slotCount }, (_, k) => String(k + 1)),
    ...(progression === 'pact' ? T.pact : []),
  ];
  if (!same(table.header, expected)) throw new Error(`"${table.caption}": columns ${JSON.stringify(table.header)}, expected ${JSON.stringify(expected)}`);
  if (slotCount > 0 && table.banner.replace(/—/g, '') !== T.banner) throw new Error(`"${table.caption}": title of the slot columns "${table.banner}"`);
  return table.rows.map((r) => {
    if (r.cells.length !== expected.length - 3) throw new Error(`"${table.caption}": level ${r.level} has ${r.cells.length} values, ${expected.length - 3} expected`);
    const cells = [...r.cells];
    const next = () => cells.shift() ?? '';
    const number = (cell: string): number => {
      if (!/^\d+$/.test(cell)) throw new Error(`"${table.caption}": level ${r.level}: "${cell}" is no number`);
      return Number(cell);
    };
    const vals: ClassLevelRow['values'] = {};
    for (const c of own) vals[c.id] = columnValue(next(), c.kind, lang);
    const cantrips = progression === 'full' || progression === 'pact' ? number(next()) : null;
    const preparedSpells = progression !== 'none' ? number(next()) : null;
    const slots =
      slotCount > 0
        ? (Array.from({ length: 9 }, (_, k) => {
            if (k >= slotCount) return 0;
            const cell = next();
            return cell === '—' ? 0 : number(cell);
          }) as unknown as SlotCounts)
        : null;
    const pact = progression === 'pact' ? { slots: number(next()), slotLevel: number(next()) as SlotLevel } : null;
    const features = splitFeatures(r.features);
    if (!/^\+\d$/.test(r.proficiency)) throw new Error(`"${table.caption}": level ${r.level}: proficiency "${r.proficiency}"`);
    return {
      level: number(r.level),
      proficiencyBonus: Number(r.proficiency.slice(1)),
      features: features.filter((f) => f.name !== SUBCLASS_ROW[lang]),
      subclassFeature: features.some((f) => f.name === SUBCLASS_ROW[lang]),
      values: vals,
      cantrips,
      preparedSpells,
      slots,
      pact,
    };
  });
}

/** Splits a feature at the run-in headings that are its options; what precedes is its text. */
export function splitOptions(nodes: readonly Node[], names: readonly string[]): { intro: Node[]; options: { name: string; cost: string | null; nodes: Node[] }[] } {
  const intro: Node[] = [];
  const options: { name: string; cost: string | null; nodes: Node[] }[] = [];
  for (const n of nodes) {
    const m = isPara(n) && n.lead !== null ? /^(.+?)(?: \((?:Cost: |coût : )(\d+d\d+)\))?$/.exec(n.lead) : null;
    if (isPara(n) && m && names.includes(m[1])) {
      const text = squash(n.text.slice((n.lead ?? '').length + 1));
      if (!n.text.startsWith(`${n.lead}.`)) throw new Error(`run-in heading "${n.lead}" is not at the start of its paragraph`);
      options.push({ name: m[1], cost: m[2] ?? null, nodes: [{ ...n, text }] });
    } else (options.length > 0 ? options[options.length - 1].nodes : intro).push(n);
  }
  return { intro, options };
}

function featureIds(features: readonly RawFeature[]): string[] {
  const seen = new Set<string>();
  return features.map((f) => {
    const base = slug(f.name);
    const id = seen.has(base) ? `${base}-${f.level}` : base;
    seen.add(base);
    return id;
  });
}

/** The feat a feature gives: its category and the one the text recommends. */
function featOf(id: string, en: string, fr: string, ctx: MergeContext, where: string): ClassFeature['feat'] {
  const category = id === 'fighting-style' ? 'fighting-style' : id === 'epic-boon' ? 'epic-boon' : id === 'ability-score-improvement' ? 'any' : null;
  if (category === null) return null;
  if (category === 'any') return { category, id: 'ability-score-improvement', recommended: null };
  const fold = (t: string) => t.toLowerCase();
  const inEn = FEATS.filter((f) => f.category === category && en.includes(`${f.en} is recommended`));
  const inFr = FEATS.filter((f) => f.category === category && fold(fr).includes(`${fold(f.fr)} est recommandé`));
  ctx.report.check(inEn.length <= 1 && same(inEn, inFr), `${where}: recommended feat ${inEn[0]?.en ?? '(none)'} in both languages`, true);
  ctx.report.check(category !== 'epic-boon' || inEn.length === 1, `${where}: an Epic Boon is recommended`, true);
  return { category, id: null, recommended: inEn.length === 1 ? slug(inEn[0].en) : null };
}

export function mergeClass(en: RawClass, fr: RawClass, ctx: MergeContext): SrdClass {
  const { report, cleaner, rules } = ctx;
  const { def } = en;
  const where = `class ${def.id}`;
  const check = (ok: boolean, message: string) => report.check(ok, `${where}: ${message}`, true);
  const text = (e: readonly Node[], f: readonly Node[]): LocalizedText => ({ en: markup(e, 'en', cleaner), fr: markup(f, 'fr', cleaner) });
  const trait = (key: keyof RawClass['traits']): LocalizedText => {
    const [e, f] = [en.traits[key], fr.traits[key]];
    if (e === null || f === null) throw new Error(`${where}: trait "${key}" missing`);
    return { en: e, fr: f };
  };
  /** Reads a trait in both languages, which must agree. */
  const both = <T>(key: keyof RawClass['traits'], read: (t: string, lang: Lang) => T): T => {
    const t = trait(key);
    const [e, f] = [read(t.en, 'en'), read(t.fr, 'fr')];
    check(same(e, f), `${key}: ${JSON.stringify(e)}${same(e, f) ? ' in both languages' : ` in English, ${JSON.stringify(f)} in French`}`);
    return e;
  };

  // --- Traits box
  const hitDie = both('hitDie', (t, l) => values.hitDie(t, l, def.frDe, def.en)) as HitDie;
  check(hitDie === rules.CLASS_HIT_DIE[def.id], `Hit Point Die d${hitDie}, d${rules.CLASS_HIT_DIE[def.id]} in src/rules`);
  const savingThrows = both('saves', values.savingThrows);
  check(savingThrows.length === 2 && new Set(savingThrows).size === 2, `two saving throws (${savingThrows.join(', ')})`);
  const rawSkills = both('skills', values.skills);
  const skills = { count: rawSkills.count, from: rawSkills.from === 'any' ? [...rules.SKILL_IDS] : rawSkills.from };
  check(new Set(skills.from).size === skills.from.length && skills.from.every((s) => rules.SKILL_IDS.includes(s)) && skills.count < skills.from.length, `${skills.count} skills among ${skills.from.length} of src/rules`);
  check((en.traits.tools === null) === (fr.traits.tools === null), 'tool proficiencies in both languages or in none');
  const tools = en.traits.tools === null ? null : { ...(both('tools', values.tools) as values.Tools), text: trait('tools') };

  const rawEquipment = [values.equipment(trait('equipment').en, 'en'), values.equipment(trait('equipment').fr, 'fr')];
  const packages: EquipmentPackage[] = rawEquipment[0].map((p, k) => {
    const f = rawEquipment[1][k];
    const shape = (x: typeof p | undefined) => x && [x.id, x.gold, x.items.map((i) => [i.id, i.quantity, i.choice])];
    check(same(shape(p), shape(f)), `equipment package ${p.id}: ${p.items.length} items and ${p.gold} GP in both languages`);
    check(p.items.every((i, n) => values.sameDetail(i.detail, f.items[n]?.detail ?? null)), `equipment package ${p.id}: same details in both languages`);
    return {
      id: p.id,
      items: p.items.map((i, n) => ({
        id: i.id,
        quantity: i.quantity,
        name: { en: i.name, fr: f.items[n].name },
        detail: i.detail === null ? null : { en: i.detail, fr: f.items[n].detail ?? '' },
        choice: i.choice,
      })),
      gold: p.gold,
    };
  });
  check(rawEquipment[0].length === rawEquipment[1].length, 'same equipment packages in both languages');
  check(packages.filter((p) => p.items.length === 0).length === 1 && packages[packages.length - 1].items.length === 0, 'the last equipment package is gold only');

  const multiText = text(en.multiclass, fr.multiclass);
  const multi = [values.multiclass(multiText.en, 'en'), values.multiclass(multiText.fr, 'fr')];
  check(same(multi[0], multi[1]), `multiclass traits: ${JSON.stringify(multi[0])}${same(multi[0], multi[1]) ? ' in both languages' : `, in French ${JSON.stringify(multi[1])}`}`);

  // --- Features
  const pairs: [string, string][] = [...FEATURES[def.id], ...COMMON_FEATURES, [`${def.en} Subclass`, `Sous-classe ${def.frDe}`]];
  check(
    same(en.features.map((f) => [f.level, frOf(pairs, f.name)]), fr.features.map((f) => [f.level, f.name])),
    `${en.features.length} features with the same names and levels in both languages${same(en.features.map((f) => [f.level, frOf(pairs, f.name)]), fr.features.map((f) => [f.level, f.name])) ? '' : ` (EN ${JSON.stringify(en.features.map((f) => [f.level, f.name]))} FR ${JSON.stringify(fr.features.map((f) => [f.level, f.name]))})`}`,
  );
  check(
    same(en.features.map((f) => f.name).sort(), pairs.map(([e]) => e).sort()),
    'every feature of the reviewed list of names is in the text, and no other',
  );
  const ids = featureIds(en.features);
  check(new Set(ids).size === ids.length, 'feature ids unique');
  check(en.features.every((f, k) => k === 0 || f.level >= en.features[k - 1].level), 'features in the order of the levels');

  // --- Features table
  const { progression, ability } = rules.CLASS_SPELLCASTING[def.id];
  const rowsEn = readTable(en.table, def.id, 'en', progression);
  const rowsFr = readTable(fr.table, def.id, 'fr', progression);
  check(same(rowsEn.map((r) => r.level), Array.from({ length: 20 }, (_, k) => k + 1)) && same(rowsFr.map((r) => r.level), rowsEn.map((r) => r.level)), '20 levels in both tables');
  const numbers = (r: ReadRow) => [r.level, r.proficiencyBonus, r.subclassFeature, r.values, r.cantrips, r.preparedSpells, r.slots, r.pact];
  /** Feature the row of a level names: the last one of that name already gained. */
  const resolve = (name: string, level: number, lang: Lang): string | null => {
    const alias = TABLE_ALIASES.find((a) => a.lang === lang && a.classId === def.id && a.level === level && a.table === name);
    const list = lang === 'en' ? en.features : fr.features;
    let found: string | null = null;
    list.forEach((f, k) => {
      if (f.name === (alias?.heading ?? name) && f.level <= level) found = ids[k];
    });
    return found;
  };
  const levels: ClassLevelRow[] = rowsEn.map((r, k) => {
    const f = rowsFr[k];
    const at = `level ${r.level}`;
    check(same(numbers(r), numbers(f)), `${at}: same values in both tables${same(numbers(r), numbers(f)) ? '' : ` (EN ${JSON.stringify(numbers(r))} FR ${JSON.stringify(numbers(f))})`}`);
    const listEn = r.features.map((x) => ({ ...x, id: resolve(x.name, r.level, 'en') }));
    const listFr = f.features.map((x) => ({ ...x, id: resolve(x.name, r.level, 'fr') }));
    for (const x of [...listEn, ...listFr]) check(x.id !== null, `${at}: "${x.name}" of the table has a text`);
    check(same(listEn.map((x) => x.id).sort(), listFr.map((x) => x.id).sort()), `${at}: same features in both tables (${listEn.map((x) => x.id).join(', ')} / ${listFr.map((x) => x.id).join(', ')})`);
    check(r.proficiencyBonus === rules.proficiencyBonus(r.level), `${at}: Proficiency Bonus +${r.proficiencyBonus}, +${rules.proficiencyBonus(r.level)} in src/rules`);
    const expected = rules.maxSpellSlots([{ classId: def.id, level: r.level }], '2024');
    check(same(r.slots ?? [0, 0, 0, 0, 0, 0, 0, 0, 0], expected.slots), `${at}: slots ${JSON.stringify(r.slots)}, ${JSON.stringify(expected.slots)} in src/rules`);
    check(same(r.pact && { max: r.pact.slots, slotLevel: r.pact.slotLevel }, expected.pact), `${at}: Pact Magic ${JSON.stringify(r.pact)}, ${JSON.stringify(expected.pact)} in src/rules`);
    return {
      ...r,
      features: listEn.map((x) => {
        const note = listFr.find((y) => y.id === x.id)?.note ?? null;
        check((x.note === null) === (note === null), `${at}: "${x.name}" has a note in both tables or in none`);
        return { id: x.id ?? '', note: x.note === null || note === null ? null : { en: x.note, fr: note } };
      }),
    };
  });

  const features: ClassFeature[] = en.features.map((e, k) => {
    const f = fr.features[k];
    const id = ids[k];
    const key = `${def.id}/${id}`;
    const optDef = FEATURE_OPTIONS[key];
    const partsEn = splitOptions(e.nodes, optDef?.list.map(([n]) => n) ?? []);
    const partsFr = splitOptions(f.nodes, optDef?.list.map(([, n]) => n) ?? []);
    const options = optDef?.list.map(([nameEn, nameFr]) => {
      const oe = partsEn.options.filter((o) => o.name === nameEn);
      const of = partsFr.options.filter((o) => o.name === nameFr);
      if (oe.length !== 1 || of.length !== 1) throw new Error(`${key}: option "${nameEn}" / "${nameFr}" met ${oe.length} / ${of.length} times`);
      check(oe[0].cost === of[0].cost, `${id}: option "${nameEn}" has the same cost in both languages`);
      return { id: slug(nameEn), name: { en: nameEn, fr: nameFr }, cost: oe[0].cost, text: text(oe[0].nodes, of[0].nodes) };
    });
    const listedAt = levels.filter((r) => r.features.some((x) => x.id === id)).map((r) => r.level);
    check(listedAt[0] === e.level, `feature ${id} of level ${e.level} is in the table from that level (${listedAt.join(', ')})`);
    const body = text(partsEn.intro, partsFr.intro);
    return {
      id,
      name: { en: e.name, fr: f.name },
      level: e.level,
      levels: listedAt,
      text: body,
      options: options ? { kind: optDef.kind, list: options } : null,
      feat: featOf(id, body.en, body.fr, ctx, `${where}, ${id}`),
      optionList: null,
    };
  });
  for (const key of Object.keys(FEATURE_OPTIONS).filter((x) => x.startsWith(`${def.id}/`))) check(features.some((f) => key === `${def.id}/${f.id}`), `${key} is a feature`);
  /** "You gain this feature again at … levels 8, 12, and 16" must be the levels of the table. */
  const asi = features.find((f) => f.id === 'ability-score-improvement');
  const again = (t: string, re: RegExp) => (re.exec(t)?.[1].match(/\d+/g) ?? []).map(Number);
  check(
    asi !== undefined && same(asi.levels.slice(1), again(asi.text.en, /again at \w+ levels (.+)\.$/)) && same(asi.levels.slice(1), again(asi.text.fr, /aux niveaux (?:de |d’)\p{L}+ (.+)\.$/u)),
    `the levels of Ability Score Improvement (${asi?.levels.join(', ')}) are those of its text`,
  );
  if (ability !== null) {
    const spell = features.find((f) => f.id === 'spellcasting' || f.id === 'pact-magic');
    const m = spell && /Spellcasting Ability\. (\w+) is (?:your|the) spellcasting ability/.exec(spell.text.en);
    const mf = spell && /Caractéristique d’incantation\. (?:Le |La |L’)(\p{L}+) est la caractéristique d’incantation/u.exec(spell.text.fr);
    check(m?.[1].toLowerCase() === ability && mf !== undefined && mf !== null && same(values.savingThrows(mf[1], 'fr'), [ability]), `spellcasting ability ${m?.[1]} / ${mf?.[1]}, ${ability} in src/rules`);
  } else check(!features.some((f) => f.id === 'spellcasting' || f.id === 'pact-magic'), 'no spellcasting feature');

  // --- Option lists
  const optionLists: OptionList[] = OPTION_LISTS.filter((o) => o.classId === def.id).map((o, k) => mergeOptionList(o, en.optionLists[k], fr.optionLists[k], ctx));
  for (const o of optionLists) {
    const f = features.find((x) => x.id === o.featureId);
    check(f !== undefined, `feature ${o.featureId} of the list ${o.id} exists`);
    if (f) f.optionList = o.id;
  }

  // --- Subclass
  const subclassLevels = levels.filter((r) => r.subclassFeature || r.features.some((x) => x.id === `${def.id}-subclass`)).map((r) => r.level);
  const subclasses = ctx.subclasses.filter((s) => s.classId === def.id && s.edition === '2024');
  check(subclasses.length === 1, `one subclass in srd-origins.json (${subclasses.map((s) => s.id).join(', ')})`);
  for (const s of subclasses) {
    const given = [...new Set(s.features.map((x) => x.level))];
    check(same(given, subclassLevels), `levels of the subclass ${s.id} in srd-origins.json (${given.join(', ')}) are those of the table (${subclassLevels.join(', ')})`);
    const sub = features.find((f) => f.id === `${def.id}-subclass`);
    check(sub !== undefined && sub.text.en.includes(`The ${s.name.en} subclass`) && sub.text.fr.includes(`La sous-classe ${s.name.fr}`), `the text of the subclass feature names ${s.id}`);
  }

  return {
    id: def.id,
    edition: '2024',
    name: { en: def.en, fr: def.fr },
    primaryAbility: both('primary', values.primaryAbility),
    hitDie,
    savingThrows,
    skills,
    weapons: { ...both('weapons', values.weapons), text: trait('weapons') },
    armor: { training: both('armor', values.armor), text: trait('armor') },
    tools,
    equipment: { packages, text: trait('equipment') },
    levelOne: text(en.levelOne, fr.levelOne),
    multiclass: { ...multi[0], text: multiText },
    spellcasting: { progression, ability },
    subclassLevel: subclassLevels[0],
    subclassLevels,
    subclasses: subclasses.map((s) => s.id),
    intro: text(en.intro, fr.intro),
    columns: COLUMNS[def.id].map((c) => ({ id: c.id, name: { en: c.en, fr: c.fr }, kind: c.kind })),
    levels,
    features,
    optionLists,
    sidebars: en.sidebars.map((s, k) => ({
      id: slug(s.def.en),
      name: { en: s.def.en, fr: s.def.fr },
      text: text(s.raw.nodes, fr.sidebars[k].raw.nodes),
    })),
  };
}

type RawOption = { name: string; nodes: Node[] };

function mergeOptionList(def: (typeof OPTION_LISTS)[number], en: RawClass['optionLists'][number], fr: RawClass['optionLists'][number], ctx: MergeContext): OptionList {
  const id = slug(def.en);
  const { report, cleaner } = ctx;
  const check = (ok: boolean, message: string) => report.check(ok, `${id}: ${message}`, true);
  check(same(en.options.map((o) => o.name), def.options.map(([n]) => n)), `the ${def.options.length} English options are the expected ones`);
  check(same(fr.options.map((o) => o.name).sort(), def.options.map(([, n]) => n).sort()), `the ${def.options.length} French options are the expected ones`);
  // The italic line (cost or prerequisite), then the text.
  const split = (o: RawOption) => {
    const first = o.nodes[0];
    return first && isPara(first) && first.italic ? { line: first.text, body: o.nodes.slice(1) } : { line: null, body: o.nodes };
  };
  const options: ListedOption[] = def.options.map(([nameEn, nameFr]) => {
    const oe = en.options.find((o) => o.name === nameEn);
    const of = fr.options.find((o) => o.name === nameFr);
    if (!oe || !of) throw new Error(`${id}: option "${nameEn}" / "${nameFr}" missing`);
    const [pe, pf] = [split(oe), split(of)];
    check((pe.line === null) === (pf.line === null), `"${nameEn}" has a first line in both languages or in none`);
    const isCost = pe.line !== null && pe.line.startsWith('Cost');
    const cost = isCost && pe.line && pf.line ? [values.optionCost(pe.line, 'en'), values.optionCost(pf.line, 'fr')] : null;
    if (cost) check(cost[0] === cost[1], `"${nameEn}" costs ${cost[0]} in both languages`);
    const pre = !isCost && pe.line && pf.line ? [values.optionPrerequisite(pe.line, 'en'), values.optionPrerequisite(pf.line, 'fr')] : null;
    if (pre) {
      check(pre[0].level === pre[1].level && pre[0].cantrip === pre[1].cantrip && (pre[0].option === null ? pre[1].option === null : frOf(def.options, pre[0].option) === pre[1].option), `"${nameEn}": same prerequisite in both languages (${JSON.stringify(pre)})`);
      check(pre[0].option === null || def.options.some(([n]) => n === pre[0].option), `"${nameEn}": prerequisite "${pre[0].option}" is an option of the list`);
    }
    const repeatable = [isRepeatable(pe.body, 'en'), isRepeatable(pf.body, 'fr')];
    check(repeatable[0] === repeatable[1], `"${nameEn}" is repeatable in both languages or in none`);
    return {
      id: slug(nameEn),
      name: { en: nameEn, fr: nameFr },
      cost: cost ? cost[0] : null,
      prerequisite: pre ? { level: pre[0].level, option: pre[0].option === null ? null : slug(pre[0].option), cantrip: pre[0].cantrip, text: { en: pre[0].text, fr: pre[1].text } } : null,
      repeatable: repeatable[0],
      text: { en: markup(pe.body, 'en', cleaner), fr: markup(pf.body, 'fr', cleaner) },
    };
  });
  return {
    id,
    name: { en: def.en, fr: def.fr },
    featureId: def.featureId,
    text: { en: markup(en.intro, 'en', cleaner), fr: markup(fr.intro, 'fr', cleaner) },
    options,
  };
}

/** Feats: index entries, and the text of each one (Origin feats included, the build compares them to `srd-origins.json`). */
export function mergeFeats(en: RawFeat[], fr: RawFeat[], ctx: MergeContext): { entry: FeatIndexEntry; text: LocalizedText }[] {
  const { report, cleaner } = ctx;
  report.check(same(en.map((f) => [f.name, f.category]), FEATS.map((f) => [f.en, f.category])), `${en.length} English feats, the ${FEATS.length} expected ones`);
  report.check(same(fr.map((f) => `${f.category}/${f.name}`).sort(), FEATS.map((f) => `${f.category}/${f.fr}`).sort()), `${fr.length} French feats, the ${FEATS.length} expected ones`);
  return FEATS.map((def) => {
    const e = en.find((f) => f.name === def.en);
    const f = fr.find((x) => x.name === def.fr);
    const id = slug(def.en);
    if (!e || !f) throw new Error(`feat ${id}: missing in the ${!e ? 'English' : 'French'} PDF`);
    const cat = FEAT_CATEGORIES[def.category];
    const pe = values.featPrerequisite(e.categoryLine, cat.en[1], 'en');
    const pf = values.featPrerequisite(f.categoryLine, cat.fr[1], 'fr');
    const bare = (p: typeof pe) => p && [p.level, p.abilities, p.feature];
    report.check(same(bare(pe), bare(pf)), `feat ${id}: same prerequisite in both languages (${JSON.stringify(bare(pe))} / ${JSON.stringify(bare(pf))})`, true);
    report.check(e.repeatable === f.repeatable, `feat ${id}: repeatable in both languages or in none`, true);
    return {
      entry: {
        id,
        edition: '2024',
        category: def.category,
        name: { en: def.en, fr: def.fr },
        prerequisite: pe && pf ? { level: pe.level, abilities: pe.abilities, feature: pe.feature, text: { en: pe.text, fr: pf.text } } : null,
        repeatable: e.repeatable,
        source: def.category === 'origin' ? 'origins' : 'feats',
      },
      text: { en: markup(e.nodes, 'en', cleaner), fr: markup(f.nodes, 'fr', cleaner) },
    };
  });
}
