import type { PdfLine } from '../pdfLayout.ts';
import type { Node } from '../origins/flow.ts';
import type { ParaNode, TableNode } from '../origins/docs.ts';
import { isHeading, isPara, isTable, splitAt } from '../origins/docs.ts';
import { squash, section, sectionsOf, type EquipmentDoc, type Lang } from './docs.ts';
import { PACKS, PACK_UNITS, SECTIONS, TOOL_LABELS } from './names.ts';
import { nodeRows, readWideTable, splitMerged, type WideRow } from './tables.ts';
import * as values from './values.ts';

/**
 * One language of the chapter, as the PDF gives it: structure found, values
 * read (see `values.ts`), nothing paired with the other language yet
 * (`merge.ts`).
 */

export interface RawPrice {
  /** null: "Varies". */
  price: ReturnType<typeof values.price>;
  text: string;
}

export interface RawCoin {
  name: string;
  abbreviation: string;
  /** "1/100". */
  value: string;
}

export interface RawWeapon {
  name: string;
  group: string;
  damage: values.Dice;
  properties: values.ParsedProperty[];
  mastery: string;
  weight: values.RawWeight;
  cost: NonNullable<RawPrice['price']>;
}

export interface RawArmor {
  name: string;
  /** Title of the group, as printed. */
  group: string;
  category: ReturnType<typeof values.armorCategory>;
  ac: values.ParsedAc;
  strength: number | null;
  stealth: boolean;
  weight: values.RawWeight;
  cost: NonNullable<RawPrice['price']>;
}

export interface RawTool {
  name: string;
  family: 'artisans-tools' | 'other';
  cost: RawPrice['price'];
  ability: ReturnType<typeof values.abilityOf>;
  weight: values.RawWeight;
  utilize: string;
  craft: string | null;
  variants: { name: string; cost: NonNullable<RawPrice['price']>; weight: values.RawWeight | null }[];
}

export interface RawVariant {
  name: string;
  note: string | null;
  weight: values.RawWeight;
  cost: NonNullable<RawPrice['price']>;
  amount: number | null;
  storage: string | null;
}

export interface RawGear {
  /** As printed in the table of the language. */
  name: string;
  weight: values.RawWeight;
  cost: RawPrice['price'];
}

export interface RawDescription {
  /** Name as printed in the heading, without the price. */
  name: string;
  cost: RawPrice['price'];
  /** Paragraphs, one per line, tables left out. */
  text: string;
  /** Captions of the tables met in the description. */
  tables: string[];
  /** The text of a pack: items as printed. */
  pack: { quantity: number; unit: 'flask' | 'day' | 'sheet' | null; noun: string }[] | null;
  /** The Spell Scroll heading prints two prices: "30 GP", "50 GP". */
  scrollPrices?: [string, string];
}

/** Letters and digits, to check that nothing is lost or read twice. */
export const letters = (text: string): number => (text.match(/[\p{L}\p{N}]/gu) ?? []).length;

export interface RawEquipment {
  lang: Lang;
  /** Letters and digits printed in the body font of the chapter, and in the paragraphs read from it. */
  chapterLetters: { printed: number; read: number };
  /** Letters and digits of the paragraphs under the level-4 headings of the Weapons and Adventuring Gear sections, and of the texts kept from them. */
  sectionLetters: { weapons: [number, number]; gear: [number, number] };
  coins: { list: RawCoin[]; perPound: number; weightText: string };
  /** id -> text, in the order of the PDF. */
  properties: { name: string; text: string }[];
  masteries: { name: string; text: string }[];
  weapons: RawWeapon[];
  armor: RawArmor[];
  tools: RawTool[];
  gear: RawGear[];
  descriptions: RawDescription[];
  variantTables: Record<'arcane' | 'druidic' | 'holy' | 'ammunition', RawVariant[]>;
}

const paragraphs = (nodes: readonly Node[], where: string): string => {
  const out: string[] = [];
  for (const n of nodes) {
    if (!isPara(n)) throw new Error(`${where}: a ${n.kind} where only paragraphs were expected`);
    out.push(n.text);
  }
  return out.join('\n');
};

function readCoins(doc: EquipmentDoc, nodes: Node[]): RawEquipment['coins'] {
  const lang = doc.lang;
  const table = nodes.find((n): n is TableNode => isTable(n) && n.caption === (lang === 'en' ? 'Coin Values' : 'Monnaie et valeurs'));
  if (!table) throw new Error(`${doc.id}: table of the coins not found`);
  const list = table.rows.slice(1).map((r) => {
    if (r.length !== 2) throw new Error(`${doc.id}: coin row with ${r.length} cells: ${r.join(' | ')}`);
    const m = /^(.+) \(([A-Za-z]{2})\)$/.exec(r[0]);
    if (!m) throw new Error(`${doc.id}: coin not understood: "${r[0]}"`);
    return { name: m[1], abbreviation: m[2], value: r[1] };
  });
  const sentence = nodes.filter(isPara).find((p) => (lang === 'en' ? /^A coin weighs/ : /^Une pièce pèse/).test(p.text));
  if (!sentence) throw new Error(`${doc.id}: sentence on the weight of a coin not found`);
  const re =
    lang === 'en'
      ? /^A coin weighs about a third of an ounce, so fifty coins weigh a pound\.$/
      : /^Une pièce pèse environ 10 grammes, si bien que cent pièces font un kilogramme\.$/;
  if (!re.test(sentence.text)) throw new Error(`${doc.id}: weight of a coin not understood: "${sentence.text}"`);
  return { list, perPound: 50, weightText: sentence.text };
}

/** Property and mastery definitions of the Weapons section: level-4 headings under "Properties" and "Mastery Properties". */
function readDefinitions(doc: EquipmentDoc, nodes: Node[]): Pick<RawEquipment, 'properties' | 'masteries'> {
  const titles = doc.lang === 'en' ? { p: 'Properties', m: 'Mastery Properties' } : { p: 'Propriétés', m: 'Propriétés botte' };
  const out = { properties: [] as RawEquipment['properties'], masteries: [] as RawEquipment['masteries'] };
  let into: RawEquipment['properties'] | null = null;
  let current: { name: string; nodes: Node[] } | null = null;
  const close = () => {
    if (current && into) into.push({ name: current.name, text: paragraphs(current.nodes, `${doc.id} "${current.name}"`) });
    current = null;
  };
  for (const n of nodes) {
    if (isHeading(n) && n.level === 3) {
      close();
      into = n.text === titles.p ? out.properties : n.text === titles.m ? out.masteries : null;
    } else if (isHeading(n) && n.level === 4) {
      close();
      if (into) current = { name: n.text, nodes: [] };
    } else if (current) {
      // The Weapons table comes after the last definition; a sidebar (a table with no title) floats between two of them.
      if (isTable(n) && n.caption !== null) close();
      else if (!isTable(n)) current.nodes.push(n);
    }
  }
  close();
  return out;
}

function priceOf(text: string, lang: Lang): RawPrice['price'] {
  return values.price(text, lang);
}

const cellsOf = (row: WideRow): string[] => row.cells;

function readWeapons(doc: EquipmentDoc): RawWeapon[] {
  const lang = doc.lang;
  const table = readWideTable(doc, SECTIONS.weapons[lang], ['name', 'damage', 'props', 'mastery', 'weight', 'cost']);
  return table.rows.map((row) => {
    const [name, dmg, props, mastery, weight, cost] = cellsOf(row);
    if (row.group === null) throw new Error(`${doc.id}: weapon "${name}" in no group`);
    const price = priceOf(cost, lang);
    if (price === null) throw new Error(`${doc.id}: weapon "${name}" has no price`);
    return { name, group: row.group, damage: values.damage(dmg, lang), properties: values.properties(props, lang), mastery, weight: values.weight(weight, lang), cost: price };
  });
}

function readArmor(doc: EquipmentDoc): RawArmor[] {
  const lang = doc.lang;
  const table = readWideTable(doc, SECTIONS.armor[lang], ['name', 'text', 'text', 'text', 'weight', 'cost']);
  return table.rows.map((row) => {
    const [name, ac, str, stealth, weight, cost] = cellsOf(row);
    if (row.group === null) throw new Error(`${doc.id}: armor "${name}" in no group`);
    const price = priceOf(cost, lang);
    if (price === null) throw new Error(`${doc.id}: armor "${name}" has no price`);
    return {
      name,
      group: row.group,
      category: values.armorCategory(row.group, lang),
      ac: values.armorClass(ac, lang),
      strength: values.strength(str, lang),
      stealth: values.stealth(stealth, lang),
      weight: values.weight(weight, lang),
      cost: price,
    };
  });
}

/** Lines of a tool, as `label -> text` with the wrapped lines joined. */
function toolFields(doc: EquipmentDoc, lines: readonly PdfLine[], where: string): Record<string, string> {
  const lang = doc.lang;
  const first = lines[0];
  const head = new RegExp(`^${TOOL_LABELS.ability[lang]} (.+?) ${TOOL_LABELS.weight[lang]} (.+)$`).exec(first?.text ?? '');
  if (!head) throw new Error(`${where}: first line not understood: "${first?.text}"`);
  const fields: Record<string, string[]> = { ability: [head[1]], weight: [head[2]] };
  let current: string | null = null;
  for (const l of lines.slice(1)) {
    const label = (['utilize', 'craft', 'variants'] as const).find((k) => l.text.startsWith(`${TOOL_LABELS[k][lang]} `));
    if (label) {
      if (fields[label]) throw new Error(`${where}: label "${label}" met twice`);
      current = label;
      fields[label] = [l.text.slice(TOOL_LABELS[label][lang].length + 1)];
    } else if (current) fields[current].push(l.text);
    else throw new Error(`${where}: line "${l.text}" belongs to no field`);
  }
  const joined = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, doc.joiner.join(v)]));
  // Nothing lost, nothing read twice: the labels and the values hold every letter and digit of the lines.
  const printed = lines.reduce((n, l) => n + letters(l.text), 0);
  const kept = Object.entries(joined).reduce((n, [k, v]) => n + letters(v) + letters(TOOL_LABELS[k as keyof typeof TOOL_LABELS][lang]), 0);
  if (printed !== kept) throw new Error(`${where}: ${printed} letters and digits printed, ${kept} read`);
  return joined;
}

function readTools(doc: EquipmentDoc, nodes: Node[]): RawTool[] {
  const lang = doc.lang;
  const families: Record<string, RawTool['family']> =
    lang === 'en' ? { 'Artisan’s Tools': 'artisans-tools', 'Other Tools': 'other' } : { 'Outils d’artisan': 'artisans-tools', 'Autres outils': 'other' };
  const tools: RawTool[] = [];
  let family: RawTool['family'] | null = null;
  for (let k = 0; k < nodes.length; k += 1) {
    const n = nodes[k];
    if (!isHeading(n)) continue;
    if (n.level === 3) family = families[n.text] ?? null;
    if (n.level !== 4) continue;
    const where = `${doc.id} tool "${n.text}"`;
    doc.where.value = where;
    const m = /^(.+) \((.+)\)$/.exec(n.text);
    const table = nodes[k + 1];
    if (!m || !table || !isTable(table) || family === null) throw new Error(`${where}: not a tool block`);
    const f = toolFields(doc, table.lines, where);
    let variants: RawTool['variants'] = [];
    if (f.variants) {
      variants = values.splitTopLevel(f.variants).map((v) => {
        const vm = /^(.+?) \((.+)\)$/.exec(v);
        if (!vm) throw new Error(`${where}: variant not understood: "${v}"`);
        const [cost, wt] = vm[2].split(', ');
        const price = priceOf(cost, lang);
        if (price === null) throw new Error(`${where}: variant "${v}" has no price`);
        return { name: vm[1], cost: price, weight: wt === undefined ? null : values.weight(wt, lang) };
      });
    }
    tools.push({
      name: m[1],
      family,
      cost: priceOf(m[2], lang),
      ability: values.abilityOf(f.ability, lang),
      weight: values.weight(f.weight, lang),
      utilize: f.utilize,
      craft: f.craft ?? null,
      variants,
    });
  }
  return tools;
}

/** Rows of a three- or five-column table of items: Item, [Amount, Storage,] Weight, Cost. */
function itemRows(doc: EquipmentDoc, table: TableNode, columns: 3 | 5): string[][] {
  return nodeRows(table, doc).map((row) => {
    const cells = [...row];
    // "Weight Cost" printed as one cell: cut it.
    if (cells.length === columns - 1) {
      const cut = splitMerged(cells[cells.length - 1], ['weight', 'cost']);
      if (!cut) throw new Error(`${doc.id} table "${table.caption}": cannot cut "${cells[cells.length - 1]}" into a weight and a cost: ${row.join(' | ')}`);
      cells.splice(cells.length - 1, 1, ...cut);
    }
    if (cells.length !== columns) throw new Error(`${doc.id} table "${table.caption}": ${cells.length} cells, ${columns} expected: ${row.join(' | ')}`);
    return cells;
  });
}

function readVariants(doc: EquipmentDoc, table: TableNode, columns: 3 | 5): RawVariant[] {
  const lang = doc.lang;
  return itemRows(doc, table, columns).map((cells) => {
    const [first, ...rest] = cells;
    const m = /^(.+?)(?: \((.+)\))?$/.exec(first);
    if (!m) throw new Error(`${doc.id}: variant "${first}" not understood`);
    const price = priceOf(rest[rest.length - 1], lang);
    if (price === null) throw new Error(`${doc.id}: variant "${first}" has no price`);
    const wt = values.weight(rest[rest.length - 2], lang);
    return {
      name: m[1],
      note: m[2] ?? null,
      weight: wt,
      cost: price,
      amount: columns === 5 ? Number(rest[0]) : null,
      storage: columns === 5 ? rest[1] : null,
    };
  });
}

const SCROLL_HEADING = {
  en: /^Spell Scroll \(Cantrip, (\d+ GP); Level 1, (\d+ GP)\)$/,
  fr: /^Parchemin de sort \(sort mineur, (\d+ po) ; du 1er niveau, (\d+ po)\)$/,
};

function readPack(doc: EquipmentDoc, text: string, where: string): NonNullable<RawDescription['pack']> {
  const lang = doc.lang;
  const m = (lang === 'en' ? /^An? (.+?) contains the following items: (.+)\.$/ : /^Le (.+?) contient les objets suivants : (.+)\.$/).exec(text);
  if (!m) throw new Error(`${where}: pack contents not understood: "${text}"`);
  const list = (lang === 'en' ? m[2].replace(/, and /, ', ') : m[2]).split(', ');
  return list.map((entry) => {
    const q = /^(\d+) (.+)$/.exec(entry);
    const quantity = q ? Number(q[1]) : 1;
    let rest = q ? q[2] : entry;
    let unit: 'flask' | 'day' | 'sheet' | null = null;
    for (const u of PACK_UNITS) {
      if (rest.startsWith(u[lang])) {
        unit = u.id;
        rest = rest.slice(u[lang].length);
      }
    }
    return { quantity, unit, noun: rest };
  });
}

function readGear(doc: EquipmentDoc, nodes: Node[]): Pick<RawEquipment, 'gear' | 'descriptions' | 'variantTables'> {
  const lang = doc.lang;
  const caption = {
    gear: lang === 'en' ? 'Adventuring Gear' : 'Matériel d’aventurier',
    arcane: lang === 'en' ? 'Arcane Focuses' : 'Focaliseurs arcaniques',
    druidic: lang === 'en' ? 'Druidic Focuses' : 'Focaliseurs druidiques',
    holy: lang === 'en' ? 'Holy Symbols' : 'Symboles sacrés',
    ammunition: lang === 'en' ? 'Ammunition' : 'Munitions',
  };
  const tables = nodes.filter(isTable);
  const oneTable = (name: string): TableNode => {
    const found = tables.filter((t) => t.caption === name);
    if (found.length !== 1) throw new Error(`${doc.id}: table "${name}" met ${found.length} times`);
    return found[0];
  };
  const gear = itemRows(doc, oneTable(caption.gear), 3).map(([name, weight, cost]): RawGear => ({ name, weight: values.weight(weight, lang), cost: priceOf(cost, lang) }));
  const known = new Set(Object.values(caption));
  const descriptions: RawDescription[] = [];
  for (const { heading, body } of splitAt(nodes, 4)) {
    const where = `${doc.id} gear "${heading.text}"`;
    doc.where.value = where;
    const scroll = SCROLL_HEADING[lang].exec(heading.text);
    const m = /^(.+) \((.+)\)$/.exec(heading.text);
    if (!m) throw new Error(`${where}: heading without a price`);
    const tableCaptions: string[] = [];
    const paras: ParaNode[] = [];
    for (const n of body) {
      if (isPara(n)) paras.push(n);
      else if (isTable(n)) {
        if (n.caption === null || !known.has(n.caption)) throw new Error(`${where}: unexpected table "${n.caption}"`);
        tableCaptions.push(n.caption);
      } else throw new Error(`${where}: heading inside a description`);
    }
    const text = paras.map((p) => p.text).join('\n');
    const isPack = PACKS.some((id) => id === m[1]) || /(Pack|Paquetage)/.test(m[1]);
    descriptions.push({
      name: scroll ? (lang === 'en' ? 'Spell Scroll' : 'Parchemin de sort') : m[1],
      cost: scroll ? null : priceOf(m[2], lang),
      text,
      tables: tableCaptions,
      pack: isPack ? readPack(doc, paras[0]?.text ?? '', where) : null,
    });
    if (scroll) {
      // The two prices of the heading: checked against the rows by the merge.
      descriptions[descriptions.length - 1].scrollPrices = [scroll[1], scroll[2]];
    }
  }
  return {
    gear,
    descriptions,
    variantTables: {
      arcane: readVariants(doc, oneTable(caption.arcane), 3),
      druidic: readVariants(doc, oneTable(caption.druidic), 3),
      holy: readVariants(doc, oneTable(caption.holy), 3),
      ammunition: readVariants(doc, oneTable(caption.ammunition), 5),
    },
  };
}

/** Letters and digits of the paragraphs that follow a level-4 heading, up to the end of the section. */
function lettersUnderHeadings(nodes: readonly Node[]): number {
  let under = false;
  let n = 0;
  for (const node of nodes) {
    if (isHeading(node)) under = node.level === 4;
    else if (under && isPara(node)) n += letters(node.text);
  }
  return n;
}

export function readEquipment(doc: EquipmentDoc): RawEquipment {
  const lang = doc.lang;
  const sections = sectionsOf(doc);
  const get = (key: keyof typeof SECTIONS) => section(sections, SECTIONS[key][lang], doc);
  const pages = doc.chapter.map((n) => n.page);
  const [first, last] = [Math.min(...pages), Math.max(...pages)];
  const printed = doc.items.filter((i) => i.page >= first && i.page <= last && i.top >= 30 && i.top < 1100 && /Cambria/.test(i.font.family)).map((i) => i.text);
  const definitions = readDefinitions(doc, get('weapons'));
  const gear = readGear(doc, get('gear'));
  return {
    lang,
    chapterLetters: { printed: letters(printed.join(' ')), read: letters(doc.chapter.filter(isPara).map((n) => n.text).join(' ')) },
    sectionLetters: {
      weapons: [lettersUnderHeadings(get('weapons')), letters([...definitions.properties, ...definitions.masteries].map((d) => d.text).join(' '))],
      gear: [lettersUnderHeadings(get('gear')), letters(gear.descriptions.map((d) => d.text).join(' '))],
    },
    coins: readCoins(doc, get('coins')),
    ...definitions,
    weapons: readWeapons(doc),
    armor: readArmor(doc),
    tools: readTools(doc, get('tools')),
    ...gear,
  };
}

export { squash };
