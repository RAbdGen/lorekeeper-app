import type { HeadingNode } from '../origins/docs.ts';
import { findHeading, isHeading, isPara, isTable, splitAt, untilHeading } from '../origins/docs.ts';
import type { Node } from '../origins/flow.ts';
import type { ClassesDoc, Lang, RawLevelTable, RawSidebar, RawTraits } from './docs.ts';
import { letters, TRAIT_LABELS } from './docs.ts';
import type { ClassName } from './names.ts';
import { FEAT_CATEGORIES, OPTION_LISTS, SIDEBARS } from './names.ts';
import type { Cleaner } from './text.ts';

/** One class as one PDF gives it: structure found, values still text. */
export interface RawFeature {
  name: string;
  level: number;
  nodes: Node[];
}

export interface RawOptionList {
  name: string;
  intro: Node[];
  options: { name: string; nodes: Node[] }[];
}

export interface RawClass {
  def: ClassName;
  lang: Lang;
  traits: Record<keyof typeof TRAIT_LABELS, string | null>;
  levelOne: Node[];
  multiclass: Node[];
  intro: Node[];
  features: RawFeature[];
  optionLists: RawOptionList[];
  table: RawLevelTable;
  sidebars: { def: (typeof SIDEBARS)[number]; raw: RawSidebar }[];
  /** Names of the spell list. The list itself is not kept, `srd-spells.json` has it. */
  spells: string[];
}

/** Plain-text markup of paragraphs and tables, see `src/data/classes.ts`. */
export function markup(nodes: readonly Node[], lang: Lang, cleaner: Cleaner): string {
  const out: string[] = [];
  for (const n of nodes) {
    if (isPara(n)) out.push(n.text);
    else if (isTable(n)) {
      if (n.caption) out.push(n.caption);
      for (const r of n.rows) out.push(`| ${r.join(' | ')}`);
    } else throw new Error(`unexpected heading "${n.text}" inside a text`);
  }
  return cleaner.clean(out.join('\n'), lang);
}

const captionOf = {
  traits: (def: ClassName, lang: Lang) => (lang === 'en' ? `Core ${def.en} Traits` : `Traits de base ${def.frOf}`),
  table: (def: ClassName, lang: Lang) => (lang === 'en' ? `${def.en} Features` : `Aptitudes ${def.frOf}`),
};

function readTraits(raw: RawTraits, lang: Lang, cleaner: Cleaner): RawClass['traits'] {
  const value = (key: keyof typeof TRAIT_LABELS): string | null => {
    const found = raw.entries.filter((e) => e.label === TRAIT_LABELS[key][lang]);
    if (found.length > 1) throw new Error(`"${raw.caption}": label "${TRAIT_LABELS[key][lang]}" met twice`);
    return found.length === 1 ? cleaner.clean(found[0].text, lang) : null;
  };
  return {
    primary: value('primary'),
    hitDie: value('hitDie'),
    saves: value('saves'),
    skills: value('skills'),
    weapons: value('weapons'),
    tools: value('tools'),
    armor: value('armor'),
    equipment: value('equipment'),
  };
}

export function readClass(doc: ClassesDoc, def: ClassName, cleaner: Cleaner): RawClass {
  const { lang } = doc;
  const name = def[lang];
  const where = `${doc.id} ${def.id}`;
  const start = findHeading(doc.nodes, 2, name);
  if (start < 0) throw new Error(`${where}: chapter "${name}" not found`);
  const sections = splitAt(untilHeading(doc.nodes, start, 2), 3);
  const leftovers = [...sections];
  const take = (text: string): Node[] => {
    const k = leftovers.findIndex((s) => s.heading.text === text);
    if (k < 0) throw new Error(`${where}: section "${text}" not found`);
    return leftovers.splice(k, 1)[0].body;
  };
  const titles =
    lang === 'en'
      ? { becoming: `Becoming a ${name} …`, levelOne: 'As a Level 1 Character', multi: 'As a Multiclass Character', features: `${name} Class Features`, subclass: `${name} Subclass: ` }
      : { becoming: `Devenir ${name}…`, levelOne: 'En tant que personnage de niveau 1', multi: 'En tant que personnage multiclassé', features: `Aptitudes de classe ${def.frOf}`, subclass: `Sous-classe ${def.frDe} : ` };

  const becoming = splitAt(take(titles.becoming), 4);
  if (becoming.length !== 2 || becoming[0].heading.text !== titles.levelOne || becoming[1].heading.text !== titles.multi) {
    throw new Error(`${where}: "${titles.becoming}" does not have its two parts`);
  }

  const featureNodes = take(titles.features);
  const firstFeature = featureNodes.findIndex(isHeading);
  const features = splitAt(featureNodes, 4).map(({ heading, body }) => {
    const m = (lang === 'en' ? /^Level (\d+): (.+)$/ : /^Niveau (\d+) : (.+)$/).exec(heading.text);
    if (!m) throw new Error(`${where}: feature heading not understood: "${heading.text}"`);
    return { name: m[2], level: Number(m[1]), nodes: body };
  });

  const optionLists = OPTION_LISTS.filter((o) => o.classId === def.id).map((o) => {
    const nodes = take(o[lang]);
    return { name: o[lang], intro: nodes.slice(0, nodes.findIndex(isHeading)), options: splitAt(nodes, 4).map((s) => ({ name: s.heading.text, nodes: s.body })) };
  });

  const spells: string[] = [];
  const spellTitles = lang === 'en' ? [`${name} Spell List`] : [`Liste des sorts ${def.frDe}`];
  for (const t of spellTitles) {
    const k = leftovers.findIndex((s) => s.heading.text === t);
    if (k < 0) continue;
    for (const n of leftovers.splice(k, 1)[0].body) if (isTable(n)) for (const r of n.rows) if (!/^(Spell|Sort)$/.test(r[0])) spells.push(r[0]);
  }

  // What remains must be the subclass, which is in `srd-origins.json`.
  if (leftovers.length !== 1 || !leftovers[0].heading.text.startsWith(titles.subclass)) {
    throw new Error(`${where}: unexpected sections: ${leftovers.map((s: { heading: HeadingNode }) => s.heading.text).join(', ')}`);
  }

  const traits = doc.traits.filter((t) => t.caption === captionOf.traits(def, lang));
  const table = doc.levelTables.filter((t) => t.caption === captionOf.table(def, lang));
  if (traits.length !== 1 || table.length !== 1) throw new Error(`${where}: ${traits.length} traits boxes and ${table.length} features tables`);

  const sidebars = SIDEBARS.filter((s) => s.classId === def.id).map((s) => {
    const raw = doc.sidebars.filter((r) => r.titleKey === letters(s[lang]));
    if (raw.length !== 1) throw new Error(`${where}: sidebar "${s[lang]}" met ${raw.length} times`);
    return { def: s, raw: raw[0] };
  });

  return {
    def,
    lang,
    traits: readTraits(traits[0], lang, cleaner),
    levelOne: becoming[0].body,
    multiclass: becoming[1].body,
    intro: featureNodes.slice(0, firstFeature),
    features,
    optionLists,
    table: table[0],
    sidebars,
    spells,
  };
}

export interface RawFeat {
  name: string;
  category: keyof typeof FEAT_CATEGORIES;
  /** The italic line under the name: "General Feat (Prerequisite: Level 4+)". */
  categoryLine: string;
  nodes: Node[];
  repeatable: boolean;
}

const REPEATABLE = { en: 'Repeatable', fr: 'Répétable' } as const;
export const isRepeatable = (nodes: readonly Node[], lang: Lang): boolean => nodes.some((n) => isPara(n) && n.lead === REPEATABLE[lang]);

/** The Feats chapter: general rules, then the feats of each category. */
export function readFeats(doc: ClassesDoc): { rules: Node[]; feats: RawFeat[] } {
  const { lang } = doc;
  const start = findHeading(doc.nodes, 1, lang === 'en' ? 'Feats' : 'Dons');
  if (start < 0) throw new Error(`${doc.id}: chapter of the feats not found`);
  const chapter = untilHeading(doc.nodes, start, 1);
  const level2 = chapter.filter((n): n is HeadingNode => isHeading(n) && n.level === 2).map((n) => n.text);
  if (level2.length !== 1) throw new Error(`${doc.id}: sections of the feats chapter: ${level2.join(', ')}`);
  const [parts, ...sections] = splitAt(chapter, 3);
  if (parts.heading.text !== (lang === 'en' ? 'Parts of a Feat' : 'Éléments d’un don')) throw new Error(`${doc.id}: "${parts.heading.text}" is not the first section of the feats`);
  const feats: RawFeat[] = [];
  for (const { heading, body } of sections) {
    const category = (Object.keys(FEAT_CATEGORIES) as RawFeat['category'][]).find((c) => FEAT_CATEGORIES[c][lang][0] === heading.text);
    if (!category) throw new Error(`${doc.id}: unknown category of feats "${heading.text}"`);
    for (const f of splitAt(body, 4)) {
      const [line, ...nodes] = f.body;
      if (!line || !isPara(line) || !line.italic) throw new Error(`${doc.id}: feat "${f.heading.text}" has no category line`);
      feats.push({ name: f.heading.text, category, categoryLine: line.text, nodes, repeatable: isRepeatable(nodes, lang) });
    }
  }
  return { rules: parts.body, feats };
}

