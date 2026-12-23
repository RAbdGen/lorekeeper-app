import type { Subclass, SubclassFeature } from '../../../src/data/origins.ts';
import type { SrdClassId } from '../../../src/rules/classes.ts';
import type { SrdDoc, TableNode } from './docs.ts';
import { isHeading, isPara, isTable, textOf, untilHeading } from './docs.ts';
import type { Node } from './flow.ts';
import {
  CAPTION_HEADINGS,
  CLASS_EN,
  CLASS_FR,
  SUBCLASSES_51,
  SUBCLASSES_52,
  SUBCLASS_LEVELS_51,
  SUBCLASS_LEVELS_52,
  slug,
} from './names.ts';
import type { Report } from './report.ts';

interface RawFeature {
  name: string;
  /** Level read from the heading (2024) or from the text (2014); null when the text gives none. */
  level: number | null;
  text: string;
}

interface RawSubclass {
  classId: SrdClassId;
  name: string;
  category: string;
  tagline: string | null;
  intro: string;
  features: RawFeature[];
  /** Sidebars left out. */
  sidebars: string[];
}

function bodyText(nodes: readonly Node[], sidebars: string[]): string {
  return textOf(nodes, { onSidebar: (t: TableNode) => sidebars.push(t.caption ?? t.rows[0]?.[0]?.slice(0, 30) ?? '?') });
}

/** Features of a subclass body: level-4 headings start them; headings that only title a table caption it. */
function readFeatures(
  body: readonly Node[],
  parseHeading: (text: string) => { name: string; level: number | null },
  levelFromText: (text: string) => number | null,
  sidebars: string[],
): { intro: string; tagline: string | null; features: RawFeature[] } {
  const introNodes: Node[] = [];
  const features: { name: string; level: number | null; nodes: Node[] }[] = [];
  let caption: string | null = null;
  for (const n of body) {
    if (isHeading(n)) {
      if (n.level === 4 && CAPTION_HEADINGS.has(n.text.toLowerCase())) {
        caption = n.text;
        continue;
      }
      if (n.level === 4) {
        const h = parseHeading(n.text);
        features.push({ name: h.name, level: h.level, nodes: [] });
        caption = null;
      }
      continue;
    }
    // A heading that only titles a table: the table gets it as its caption (and is no sidebar).
    const node = isTable(n) && caption !== null && n.caption === null ? { ...n, caption, sidebarTitled: false } : n;
    if (isTable(n)) caption = null;
    (features.length > 0 ? features[features.length - 1].nodes : introNodes).push(node);
  }
  let tagline: string | null = null;
  const first = introNodes[0];
  if (first && isPara(first) && first.italic) {
    tagline = first.text;
    introNodes.shift();
  }
  return {
    intro: bodyText(introNodes, sidebars),
    tagline,
    features: features.map((f) => {
      const text = bodyText(f.nodes, sidebars);
      return { name: f.name, level: f.level ?? levelFromText(text), text };
    }),
  };
}

// ---------------------------------------------------------------------------
// SRD 5.2.1
// ---------------------------------------------------------------------------

function readSubclasses52(doc: SrdDoc, lang: 'en' | 'fr', report: Report): RawSubclass[] {
  const out: RawSubclass[] = [];
  doc.nodes.forEach((n, i) => {
    if (!isHeading(n) || n.level !== 3) return;
    const m = lang === 'en' ? /^(\w+) Subclass: (.+)$/.exec(n.text) : /^(Sous-classe d(?:e |’)(\p{L}+)) : (.+)$/u.exec(n.text);
    if (!m) return;
    const className = lang === 'en' ? m[1] : m[2];
    const classId = (lang === 'en' ? CLASS_EN : CLASS_FR)[className.toLowerCase()];
    if (!classId) {
      report.fail(`${doc.id}: unknown class in heading "${n.text}"`);
      return;
    }
    const sidebars: string[] = [];
    const body = untilHeading(doc.nodes, i, 3);
    const heading = (text: string) => {
      const h = (lang === 'en' ? /^Level (\d+): (.+)$/ : /^Niveau (\d+) : (.+)$/).exec(text);
      if (!h) throw new Error(`${doc.id}: feature heading not understood: "${text}"`);
      return { name: h[2], level: Number(h[1]) };
    };
    const r = readFeatures(body, heading, () => null, sidebars);
    out.push({
      classId,
      name: lang === 'en' ? m[2] : m[3],
      category: lang === 'en' ? `${m[1]} Subclass` : m[1],
      tagline: r.tagline,
      intro: r.intro,
      features: r.features,
      sidebars,
    });
  });
  return out;
}

// ---------------------------------------------------------------------------
// SRD 5.1
// ---------------------------------------------------------------------------

// "at 3rd level", "At 3rd, 5th, 7th, and 9th level" (the first one counts), "au niveau 3", "Aux niveaux 3, 5, 7 et 9".
const EN_LEVEL = /\b(\d+)(?:st|nd|rd|th)(?= level\b|,)/;
const FR_LEVEL = /\bniveaux? (\d+)\b|\b(\d+)(?:er|e) niveau\b/;

function levelFromText(lang: 'en' | 'fr') {
  return (text: string): number | null => {
    const m = (lang === 'en' ? EN_LEVEL : FR_LEVEL).exec(text);
    if (!m) return null;
    return Number(m[1] ?? m[2]);
  };
}

function readSubclasses51(doc: SrdDoc, lang: 'en' | 'fr', report: Report): RawSubclass[] {
  const out: RawSubclass[] = [];
  const classes = lang === 'en' ? CLASS_EN : CLASS_FR;
  const nodes = doc.nodes;
  nodes.forEach((n, i) => {
    if (!isHeading(n) || n.level !== 1 || !(n.text.toLowerCase() in classes)) return;
    const classId = classes[n.text.toLowerCase()];
    const chapter = untilHeading(nodes, i, 1);
    const level3 = chapter.map((c, k) => ({ c, k })).filter(({ c }) => isHeading(c) && c.level === 3);
    const last = level3[level3.length - 1];
    const def = SUBCLASSES_51.find((s) => s.classId === classId);
    if (!last || !def || !isHeading(last.c)) {
      report.fail(`${doc.id}: no subclass found in chapter "${n.text}"`);
      return;
    }
    const category = lang === 'en' ? def.categoryEn : def.categoryFr;
    report.check(
      level3.some(({ c }) => isHeading(c) && c.text === category),
      `${doc.id} ${classId}: "${category}" is a heading of the chapter`,
      true,
    );
    const sidebars: string[] = [];
    const body = chapter.slice(last.k + 1);
    const heading = (text: string) => ({ name: text, level: null });
    const r = readFeatures(body, heading, levelFromText(lang), sidebars);
    out.push({ classId, name: last.c.text, category, tagline: null, intro: r.intro, features: r.features, sidebars });
  });
  return out;
}

// ---------------------------------------------------------------------------
// Merge
// ---------------------------------------------------------------------------

function merge(
  edition: '2014' | '2024',
  en: RawSubclass[],
  fr: RawSubclass[],
  names: { classId: SrdClassId; en: string; fr: string }[],
  allowed: Record<SrdClassId, number[]>,
  report: Report,
): Subclass[] {
  report.check(en.length === 12 && fr.length === 12, `SRD ${edition === '2024' ? '5.2.1' : '5.1'}: ${en.length} English and ${fr.length} French subclasses`);
  const out: Subclass[] = [];
  const inherited: string[] = [];
  for (const def of names) {
    const where = `subclass ${def.classId} (${edition})`;
    const e = en.find((s) => s.classId === def.classId);
    const f = fr.find((s) => s.classId === def.classId);
    if (!e || !f) {
      report.fail(`${where}: missing in the ${!e ? 'English' : 'French'} PDF`);
      continue;
    }
    report.check(e.name === def.en && f.name === def.fr, `${where}: names "${e.name}" / "${f.name}" are the expected ones`, true);
    report.check(e.features.length === f.features.length && e.features.length > 0, `${where}: ${e.features.length} English and ${f.features.length} French features`, true);
    const levels = (list: RawFeature[]) => {
      // A feature whose text gives no level takes the one of the next feature that has one.
      const out2: number[] = [];
      let next: number | null = null;
      for (let k = list.length - 1; k >= 0; k -= 1) {
        const lv: number | null = list[k].level ?? next;
        if (list[k].level === null) inherited.push(`${def.classId}/${list[k].name}`);
        if (lv !== null) next = lv;
        out2[k] = lv ?? 0;
      }
      return out2;
    };
    const lvEn = levels(e.features);
    const lvFr = levels(f.features);
    report.check(JSON.stringify(lvEn) === JSON.stringify(lvFr), `${where}: levels ${lvEn.join(',')} are the same in both languages${JSON.stringify(lvEn) === JSON.stringify(lvFr) ? '' : ` (French: ${lvFr.join(',')})`}`, true);
    report.check(
      lvEn.every((l, k) => l > 0 && (k === 0 || l >= lvEn[k - 1]) && allowed[def.classId].includes(l)),
      `${where}: levels ${lvEn.join(',')} are ascending and among the subclass levels of the class (${allowed[def.classId].join(',')})`,
      true,
    );
    const ids = e.features.map((x) => slug(x.name));
    report.check(new Set(ids).size === ids.length, `${where}: feature ids unique`, true);
    report.check(e.intro !== '' && f.intro !== '', `${where}: introduction in both languages`, true);
    if (edition === '2024') report.check(e.tagline !== null && f.tagline !== null, `${where}: tagline in both languages`, true);
    const features: SubclassFeature[] = e.features.map((x, k) => ({
      id: ids[k],
      level: lvEn[k],
      name: { en: x.name, fr: f.features[k].name },
      text: { en: x.text, fr: f.features[k].text },
    }));
    out.push({
      id: slug(def.en),
      classId: def.classId,
      edition,
      name: { en: e.name, fr: f.name },
      category: { en: e.category, fr: f.category },
      tagline: e.tagline !== null && f.tagline !== null ? { en: e.tagline, fr: f.tagline } : null,
      description: { en: e.intro, fr: f.intro },
      firstLevel: lvEn[0],
      features,
    });
    for (const s of [...e.sidebars, ...f.sidebars]) report.info(`${where}: sidebar "${s}" left out`);
  }
  const once = [...new Set(inherited)];
  if (once.length > 0) report.info(`${edition}: features whose text gives no level (level of the next one used): ${once.join(', ')}`);
  return out;
}

export function buildSubclasses52(en: SrdDoc, fr: SrdDoc, report: Report): Subclass[] {
  return merge('2024', readSubclasses52(en, 'en', report), readSubclasses52(fr, 'fr', report), SUBCLASSES_52, SUBCLASS_LEVELS_52, report);
}

export function buildSubclasses51(en: SrdDoc, fr: SrdDoc, report: Report): Subclass[] {
  return merge('2014', readSubclasses51(en, 'en', report), readSubclasses51(fr, 'fr', report), SUBCLASSES_51, SUBCLASS_LEVELS_51, report);
}
