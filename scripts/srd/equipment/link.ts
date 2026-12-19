import type { BackgroundItem, BackgroundLink, ClassItemLink, EquipmentRef, Gear, Armor, Tool, Weapon } from '../../../src/data/equipment.ts';
import type { SrdClass } from '../../../src/data/classes.ts';
import type { Background, LocalizedText } from '../../../src/data/origins.ts';
import { ITEMS } from '../classes/names.ts';
import type { Lang } from './docs.ts';
import type { Check } from './merge.ts';
import { GEAR, slug } from './names.ts';
import { packForms } from './merge.ts';

/**
 * Links the starting equipment of the classes and of the backgrounds to the
 * items of the chapter. Every item must be found or listed in `EXCEPTIONS`
 * with the reason: a new item in `srd-classes.json` or `srd-origins.json` that
 * matches nothing fails the build.
 */

export interface Equipment {
  weapons: Weapon[];
  armors: Armor[];
  tools: Tool[];
  gear: Gear[];
}

/** Items of the starting equipment that are not in the Equipment chapter, with the reason (English, for maintainers). */
export const EXCEPTIONS: Record<string, string> = {
  spellbook: 'The Spellbook is defined by the Wizard class (Spellbook feature, with its own rules), not by the Equipment chapter.',
  'tool-proficiency': 'A choice of the player (the Artisan’s Tools or Musical Instrument chosen as tool proficiency), not an item.',
};

/** Ids of the classes that the equipment names under another id. */
const ALIASES: Record<string, EquipmentRef> = {
  arrow: { kind: 'gear', id: 'ammunition', variant: 'arrows' },
};

/** `EquipmentItem.detail` (English) of an item of the classes -> id of the variant it picks. */
const DETAIL_VARIANTS: Record<string, Record<string, string>> = {
  'arcane-focus': { Quarterstaff: 'staff' },
  'druidic-focus': { Quarterstaff: 'wooden-staff' },
};

/** Items of the 2014 Acolyte (SRD 5.1) that the SRD 5.2.1 Equipment chapter does not hold. */
const NOT_IN_52 = 'Item of the SRD 5.1 (2014 Acolyte); the SRD 5.2.1 Equipment chapter does not list it.';

const DETAIL_PAIRS: [string, string][] = [
  ['prayers', 'de prières'],
  ['history', 'd’histoire'],
  ['same as above', 'du même type que ci-dessus'],
];

const BACKGROUND_2014: { en: string; fr: string; quantity: number; ref: EquipmentRef | null; exception: string | null }[] = [
  { en: 'A holy symbol', fr: 'un symbole sacré', quantity: 1, ref: { kind: 'gear', id: 'holy-symbol', variant: null }, exception: null },
  { en: 'a prayer book or prayer wheel', fr: 'un livre de prières ou un moulin à prières', quantity: 1, ref: null, exception: NOT_IN_52 },
  { en: '5 sticks of incense', fr: '5 bâtons d’encens', quantity: 5, ref: null, exception: NOT_IN_52 },
  { en: 'vestments', fr: 'des habits de cérémonie', quantity: 1, ref: null, exception: NOT_IN_52 },
  { en: 'a set of common clothes', fr: 'des habits courants', quantity: 1, ref: null, exception: NOT_IN_52 },
  { en: 'a pouch containing 15 gp', fr: 'une bourse contenant 15 po', quantity: 1, ref: { kind: 'gear', id: 'pouch', variant: null }, exception: null },
];

type Index = Map<string, EquipmentRef[]>;

/** Every name an item can be met under, per language, lower case. Plurals are tried by `lookup`. */
function indexOf(eq: Equipment, lang: Lang): Index {
  const index: Index = new Map();
  const add = (name: string, ref: EquipmentRef) => {
    const key = name.toLowerCase();
    const list = index.get(key) ?? [];
    if (!list.some((r) => r.kind === ref.kind && r.id === ref.id && r.variant === ref.variant)) list.push(ref);
    index.set(key, list);
  };
  for (const w of eq.weapons) add(w.name[lang], { kind: 'weapon', id: w.id, variant: null });
  for (const a of eq.armors) add(a.name[lang], { kind: 'armor', id: a.id, variant: null });
  for (const t of eq.tools) add(t.name[lang], { kind: 'tool', id: t.id, variant: null });
  for (const n of GEAR) {
    const id = slug(n.en);
    for (const form of packForms(n, lang)) add(form, { kind: 'gear', id, variant: null });
  }
  for (const g of eq.gear) for (const v of g.variants) if (g.id === 'ammunition') add(v.name[lang], { kind: 'gear', id: g.id, variant: v.id });
  return index;
}

function lookup(index: Index, noun: string, where: string): EquipmentRef {
  const key = noun.toLowerCase();
  const candidates = [key, key.replace(/es$/, ''), key.replace(/s$/, '')];
  for (const c of candidates) {
    const found = index.get(c);
    if (found) {
      if (found.length !== 1) throw new Error(`${where}: "${noun}" names ${found.map((r) => `${r.kind}/${r.id}`).join(' and ')}`);
      return found[0];
    }
  }
  throw new Error(`${where}: "${noun}" is not an item of the chapter`);
}

const refKey = (r: EquipmentRef | null): string => (r === null ? 'none' : `${r.kind}/${r.id}/${r.variant ?? ''}`);

function exists(eq: Equipment, ref: EquipmentRef): boolean {
  if (ref.kind === 'weapon') return eq.weapons.some((x) => x.id === ref.id);
  if (ref.kind === 'armor') return eq.armors.some((x) => x.id === ref.id);
  if (ref.kind === 'tool') {
    const t = eq.tools.find((x) => x.id === ref.id);
    return t !== undefined && (ref.variant === null || t.variants.some((v) => v.id === ref.variant));
  }
  const g = eq.gear.find((x) => x.id === ref.id);
  return g !== undefined && (ref.variant === null || g.variants.some((v) => v.id === ref.variant));
}

/** The starting equipment of the classes: one link per item id of `classes/names.ts`. */
export function linkClasses(eq: Equipment, classes: readonly SrdClass[], check: Check): ClassItemLink[] {
  const ids = (['weapon', 'armor', 'tool', 'gear'] as const).flatMap((kind) => {
    const list = kind === 'weapon' ? eq.weapons : kind === 'armor' ? eq.armors : kind === 'tool' ? eq.tools : eq.gear;
    return list.map((x): [string, EquipmentRef] => [x.id, { kind, id: x.id, variant: null }]);
  });
  const used = new Map<string, Set<string>>();
  for (const c of classes) {
    for (const p of c.equipment.packages) {
      for (const i of p.items) {
        const set = used.get(i.id) ?? new Set<string>();
        if (i.detail) set.add(i.detail.en);
        used.set(i.id, set);
      }
    }
  }
  const known = new Set(ITEMS.map((i) => i.id));
  check([...used.keys()].every((id) => known.has(id)), 'every item of the starting equipment of the classes is in classes/names.ts');
  const out = ITEMS.map((item): ClassItemLink => {
    const exception = EXCEPTIONS[item.id] ?? null;
    const matches = ids.filter(([id]) => id === item.id).map(([, ref]) => ref);
    check(matches.length <= 1, `class item ${item.id}: found as ${matches.map((m) => m.kind).join(' and ')}`, true);
    const ref = ALIASES[item.id] ?? (exception === null ? matches[0] ?? null : null);
    check((ref === null) === (exception !== null), `class item ${item.id}: linked to an item or listed in the exceptions, ${exception === null ? '' : 'not both'}`, true);
    if (ref) check(exists(eq, ref), `class item ${item.id}: ${refKey(ref)} exists`, true);
    // The details the classes give to this item.
    const detailVariants: Record<string, string> = {};
    const target = ref && ref.kind === 'gear' ? eq.gear.find((g) => g.id === ref.id) : undefined;
    for (const detail of used.get(item.id) ?? []) {
      const variant = target?.variants.find((v) => v.name.en.toLowerCase() === detail.toLowerCase())?.id ?? DETAIL_VARIANTS[item.id]?.[detail];
      if (variant) {
        check(target?.variants.some((v) => v.id === variant) === true, `class item ${item.id} (${detail}): variant ${variant} exists`, true);
        detailVariants[detail] = variant;
      } else check(target === undefined || target.variants.length === 0, `class item ${item.id} (${detail}): the detail picks no variant of an item that has some`, true);
    }
    return { id: item.id, ref, exception, detailVariants };
  });
  for (const e of Object.keys(EXCEPTIONS)) check(known.has(e), `exception ${e} is an item of classes/names.ts`, true);
  return out;
}

/** The tools the classes and backgrounds grant must be tools of the chapter. */
export function checkToolReferences(eq: Equipment, classes: readonly SrdClass[], backgrounds: readonly Background[], check: Check): void {
  const toolIds = new Set(eq.tools.map((t) => t.id));
  for (const c of classes) {
    for (const id of [...(c.tools?.fixed ?? []), ...c.multiclass.tools]) check(toolIds.has(id), `class ${c.id}: tool ${id} is a tool of the chapter`, true);
    for (const choice of [c.tools?.choice, c.multiclass.toolChoice]) {
      for (const family of choice?.from ?? []) {
        const ok = family === 'musical-instrument' ? toolIds.has('musical-instrument') : eq.tools.some((t) => t.family === family);
        check(ok, `class ${c.id}: tool family ${family} exists`, true);
      }
    }
  }
  for (const b of backgrounds.filter((x) => x.edition === '2024')) {
    for (const t of b.tools) {
      if (t.kind === 'fixed') {
        const tool = eq.tools.find((x) => x.id === slug(t.name.en));
        check(tool !== undefined && tool.name.fr === t.name.fr, `background ${b.id}: tool "${t.name.en}" is a tool of the chapter, named "${t.name.fr}"`, true);
      } else {
        const tool = eq.tools.find((x) => t.name.en.includes(x.name.en));
        check(tool !== undefined && t.name.fr.toLowerCase().includes(tool.name.fr.toLowerCase()), `background ${b.id}: the tool to choose ("${t.name.en}") is a tool of the chapter`, true);
      }
    }
  }
}

interface ParsedBackground {
  items: { quantity: number; ref: EquipmentRef; detail: string | null }[];
  gold: number;
  goldB: number;
}

function parseBackground(text: string, lang: Lang, index: Index, where: string): ParsedBackground {
  const m = (lang === 'en' ? /^Choose A or B: \(A\) (.+); or \(B\) (\d+) GP$/ : /^Choisissez A ou B : \(A\) (.+) ; ou \(B\) (\d+) po$/).exec(text);
  if (!m) throw new Error(`${where}: equipment not understood: "${text}"`);
  const parts = m[1].split(', ');
  const goldPart = (lang === 'en' ? /^(\d+) GP$/ : /^(\d+) po$/).exec(parts[parts.length - 1]);
  if (!goldPart) throw new Error(`${where}: no gold at the end of "${m[1]}"`);
  const items: ParsedBackground['items'] = [];
  for (const raw of parts.slice(0, -1)) {
    // "Arc court + 20 flèches": two items in one entry (French only).
    for (const piece of raw.split(' + ')) {
      const p = /^(?:(\d+) )?(.+?)(?: \((.+)\))?$/.exec(piece);
      if (!p) throw new Error(`${where}: item "${piece}" not understood`);
      let quantity = p[1] === undefined ? 1 : Number(p[1]);
      let detail: string | null = p[3] ?? null;
      const sheets = detail === null ? null : (lang === 'en' ? /^(\d+) sheets$/ : /^(\d+) feuilles$/).exec(detail);
      if (sheets) {
        quantity = Number(sheets[1]);
        detail = null;
      }
      items.push({ quantity, ref: lookup(index, p[2], where), detail });
    }
  }
  return { items, gold: Number(goldPart[1]), goldB: Number(m[2]) };
}

export function linkBackgrounds(eq: Equipment, backgrounds: readonly Background[], check: Check): BackgroundLink[] {
  const index = { en: indexOf(eq, 'en'), fr: indexOf(eq, 'fr') };
  const out: BackgroundLink[] = [];
  for (const b of backgrounds) {
    const where = `background ${b.id} ${b.edition}`;
    if (b.edition === '2024') {
      const en = parseBackground(b.equipment.en, 'en', index.en, `${where} EN`);
      const fr = parseBackground(b.equipment.fr, 'fr', index.fr, `${where} FR`);
      const key = (i: ParsedBackground['items'][number]) => `${refKey(i.ref)}|${i.quantity}`;
      check(JSON.stringify(en.items.map(key).sort()) === JSON.stringify(fr.items.map(key).sort()), `${where}: same items in both languages`, true);
      check(en.gold === fr.gold && en.goldB === fr.goldB, `${where}: same gold in both languages`, true);
      check(b.goldPackage === en.gold && b.goldAlternative === en.goldB, `${where}: gold of the package and of the alternative are those of srd-origins.json`, true);
      // The items stay in the order of the English text; each one takes its French twin to pair the details.
      const remaining = [...fr.items];
      const items = en.items.map((i): BackgroundItem => {
        check(exists(eq, i.ref), `${where}: ${refKey(i.ref)} exists`, true);
        const at = remaining.findIndex((o) => key(o) === key(i));
        const other = at >= 0 ? remaining.splice(at, 1)[0] : { detail: null as string | null };
        let detail: LocalizedText | null = null;
        if (i.detail !== null) {
          const pair = DETAIL_PAIRS.find(([e]) => e === i.detail);
          check(pair !== undefined && other.detail === pair[1], `${where}: detail "${i.detail}" / "${other.detail}" is a known pair`, true);
          if (pair) detail = { en: pair[0], fr: pair[1] };
        } else check(other.detail === null, `${where}: no French detail where the English has none`, true);
        return { quantity: i.quantity, ref: i.ref, exception: null, detail };
      });
      out.push({
        id: b.id,
        edition: '2024',
        packages: [
          { id: 'a', items, gold: en.gold },
          { id: 'b', items: [], gold: en.goldB },
        ],
      });
    } else {
      // 2014: one sentence in prose, linked by hand (6 items and a purse of gold).
      const items = BACKGROUND_2014.map((i): BackgroundItem => {
        check(b.equipment.en.includes(i.en) && b.equipment.fr.includes(i.fr), `${where}: "${i.en}" / "${i.fr}" is in the text`, true);
        if (i.ref) check(exists(eq, i.ref), `${where}: ${refKey(i.ref)} exists`, true);
        return { quantity: i.quantity, ref: i.ref, exception: i.exception, detail: null };
      });
      check(/ 15 gp$/.test(b.equipment.en) && / 15 po$/.test(b.equipment.fr), `${where}: 15 gp / 15 po`, true);
      out.push({ id: b.id, edition: '2014', packages: [{ id: 'a', items, gold: 15 }] });
    }
  }
  return out;
}
