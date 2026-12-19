import type { Background, BackgroundTool, OriginFeat } from '../../../src/data/origins.ts';
import type { Ability } from '../../../src/rules/abilities.ts';
import type { SkillId } from '../../../src/rules/skills.ts';
import { squash, ucfirst } from '../textUtils.ts';
import type { SrdDoc } from './docs.ts';
import { findHeading, isHeading, isPara, isTable, splitAt, textOf, untilHeading } from './docs.ts';
import type { Node } from './flow.ts';
import { ABILITY_EN, ABILITY_FR, BACKGROUNDS_52, MAGIC_INITIATE_VARIANTS, ORIGIN_FEATS_52, SKILL_EN, SKILL_FR } from './names.ts';
import type { Report } from './report.ts';

const afterLabel = (text: string): string => squash(text.replace(/^[^:]*:\s*/, ''));

function splitList(text: string, lang: 'en' | 'fr'): string[] {
  const parts = text.split(lang === 'en' ? /,\s*(?:and\s+)?|\s+and\s+/ : /,\s*|\s+et\s+/);
  return parts.map((p) => squash(p)).filter((p) => p !== '');
}

function toAbilities(list: string[], table: Record<string, Ability>): Ability[] {
  return list.map((n) => table[n.toLowerCase()]).filter((a): a is Ability => a !== undefined);
}

function toSkills(list: string[], table: Record<string, SkillId>): SkillId[] {
  return list.map((n) => table[n.toLowerCase()]).filter((a): a is SkillId => a !== undefined);
}

function labels(body: readonly Node[]) {
  return body.filter(isPara).filter((p) => p.label);
}

/** Backgrounds of the SRD 5.2.1: five labelled lines each, in the same order in both languages. */
export function buildBackgrounds52(en: SrdDoc, fr: SrdDoc, report: Report): Background[] {
  const range = (doc: SrdDoc, lang: 'en' | 'fr') => {
    const start = findHeading(doc.nodes, 3, lang === 'en' ? 'Background Descriptions' : 'Description des historiques');
    if (start < 0) throw new Error(`${doc.id}: background chapter not found`);
    return untilHeading(doc.nodes, start, 2);
  };
  const enBg = splitAt(range(en, 'en'), 4);
  const frBg = splitAt(range(fr, 'fr'), 4);
  report.check(enBg.length === BACKGROUNDS_52.length && frBg.length === BACKGROUNDS_52.length, `SRD 5.2.1 backgrounds: ${enBg.length} English (${enBg.map((b) => b.heading.text).join(', ')}), ${frBg.length} French (${frBg.map((b) => b.heading.text).join(', ')})`);
  const out: Background[] = [];
  for (const def of BACKGROUNDS_52) {
    const where = `background ${def.id}`;
    const e = enBg.find((b) => b.heading.text === def.en);
    const f = frBg.find((b) => b.heading.text === def.fr);
    if (!e || !f) {
      report.fail(`${where}: missing in the ${!e ? 'English' : 'French'} PDF`);
      continue;
    }
    const le = labels(e.body);
    const lf = labels(f.body);
    if (le.length !== 5 || lf.length !== 5) {
      report.fail(`${where}: ${le.length} English and ${lf.length} French labelled lines (5 expected)`);
      continue;
    }
    const [abEn, featEn, skEn, toolEn, eqEn] = le.map((p) => afterLabel(p.text));
    const [abFr, featFr, skFr, toolFr, eqFr] = lf.map((p) => afterLabel(p.text));

    const abilities = toAbilities(splitList(abEn, 'en'), ABILITY_EN);
    const abilitiesFr = toAbilities(splitList(abFr, 'fr'), ABILITY_FR);
    report.check(abilities.length === 3 && JSON.stringify(abilities) === JSON.stringify(abilitiesFr), `${where}: abilities ${abilities.join(', ')} in both languages`, true);

    const fe = /^(.+?)(?: \((\p{L}+)\))? \(see “Feats”\)$/u.exec(featEn);
    const ff = /^(.+?)(?: \((\p{L}+)\))? \(cf\. « Dons »\)$/u.exec(featFr);
    const feat = ORIGIN_FEATS_52.find((x) => x.en === fe?.[1]);
    const variantKey = fe?.[2] ? Object.entries(MAGIC_INITIATE_VARIANTS).find(([, v]) => v.en === fe[2])?.[0] ?? null : null;
    const variantKeyFr = ff?.[2] ? Object.entries(MAGIC_INITIATE_VARIANTS).find(([, v]) => v.fr === ff[2])?.[0] ?? null : null;
    report.check(feat !== undefined && feat.fr === ff?.[1] && variantKey === variantKeyFr, `${where}: feat ${feat?.id}${variantKey ? ` (${variantKey})` : ''} in both languages`, true);

    const skills = toSkills(splitList(skEn, 'en'), SKILL_EN);
    const skillsFr = toSkills(splitList(skFr, 'fr'), SKILL_FR);
    report.check(skills.length === 2 && JSON.stringify([...skills].sort()) === JSON.stringify([...skillsFr].sort()), `${where}: skills ${skills.join(', ')} in both languages`, true);

    const toolKindEn = /^Choose/.test(toolEn) ? 'choice' : 'fixed';
    const toolKindFr = /^Choisissez/.test(toolFr) ? 'choice' : 'fixed';
    report.check(toolKindEn === toolKindFr, `${where}: tool proficiency "${toolEn}" is a ${toolKindEn} in both languages`, true);
    const tools: BackgroundTool[] = [{ kind: toolKindEn, name: { en: toolEn, fr: ucfirst(toolFr) } }];

    const goldEn = [/(\d+) GP; or \(B\)/.exec(eqEn)?.[1], /\(B\) (\d+) GP/.exec(eqEn)?.[1]].map(Number);
    const goldFr = [/(\d+) po ; ou \(B\)/.exec(eqFr)?.[1], /\(B\) (\d+) po/.exec(eqFr)?.[1]].map(Number);
    report.check(goldEn.every((g) => g > 0) && JSON.stringify(goldEn) === JSON.stringify(goldFr), `${where}: gold ${goldEn.join(' / ')} in both languages`, true);

    out.push({
      id: def.id,
      edition: '2024',
      name: { en: def.en, fr: def.fr },
      description: null,
      abilityOptions: abilities,
      feat: feat ? { id: feat.id, variant: variantKey as 'cleric' | 'druid' | 'wizard' | null } : null,
      skills,
      tools,
      languageChoices: 0,
      equipment: { en: eqEn, fr: eqFr },
      goldPackage: goldEn[0],
      goldAlternative: goldEn[1],
      feature: null,
      suggestions: null,
    });
  }
  return out;
}

/** Origin feats of the SRD 5.2.1 (the four backgrounds point to them). */
export function buildOriginFeats52(en: SrdDoc, fr: SrdDoc, report: Report): OriginFeat[] {
  const range = (doc: SrdDoc, lang: 'en' | 'fr') => {
    const start = findHeading(doc.nodes, 3, lang === 'en' ? 'Origin Feats' : 'Dons d’origines');
    if (start < 0) throw new Error(`${doc.id}: origin feats not found`);
    return untilHeading(doc.nodes, start, 3);
  };
  const enF = splitAt(range(en, 'en'), 4);
  const frF = splitAt(range(fr, 'fr'), 4);
  report.check(enF.length === ORIGIN_FEATS_52.length && frF.length === ORIGIN_FEATS_52.length, `SRD 5.2.1 Origin feats: ${enF.length} English (${enF.map((b) => b.heading.text).join(', ')}), ${frF.length} French (${frF.map((b) => b.heading.text).join(', ')})`);
  const out: OriginFeat[] = [];
  for (const def of ORIGIN_FEATS_52) {
    const e = enF.find((b) => b.heading.text === def.en);
    const f = frF.find((b) => b.heading.text === def.fr);
    if (!e || !f) {
      report.fail(`feat ${def.id}: missing in the ${!e ? 'English' : 'French'} PDF`);
      continue;
    }
    // First line: the italic category ("Origin Feat"), dropped.
    const strip = (body: Node[]) => {
      const first = body[0];
      return first && isPara(first) && first.italic ? body.slice(1) : body;
    };
    const te = textOf(strip(e.body));
    const tf = textOf(strip(f.body));
    report.check(te !== '' && tf !== '', `feat ${def.id}: text in both languages`, true);
    report.check(e.body.filter(isPara).length === f.body.filter(isPara).length, `feat ${def.id}: same number of paragraphs in both languages (${e.body.filter(isPara).length}/${f.body.filter(isPara).length})`, true);
    out.push({ id: def.id, edition: '2024', name: { en: def.en, fr: def.fr }, text: { en: te, fr: tf } });
  }
  void isHeading;
  void isTable;
  return out;
}

/** The only background of the SRD 5.1. */
export function buildBackgrounds51(en: SrdDoc, fr: SrdDoc, report: Report): Background[] {
  const grab = (doc: SrdDoc, lang: 'en' | 'fr') => {
    const at = findHeading(doc.nodes, 2, lang === 'en' ? 'Backgrounds' : 'Historiques');
    const start = doc.nodes.findIndex((n, i) => i > at && isHeading(n) && n.level === 3);
    const heading = doc.nodes[start];
    if (at < 0 || !isHeading(heading)) throw new Error(`${doc.id}: backgrounds not found`);
    const body = untilHeading(doc.nodes, start, 3);
    return { name: heading.text, body };
  };
  const e = grab(en, 'en');
  const f = grab(fr, 'fr');
  report.check(e.name === 'Acolyte' && f.name === 'Acolyte', `SRD 5.1 background: ${e.name} / ${f.name}`);
  const split = (body: Node[]) => {
    const firstSub = body.findIndex(isHeading);
    const main = body.slice(0, firstSub);
    const subs = splitAt(body.slice(firstSub), 4);
    return { paras: main.filter(isPara), subs };
  };
  const se = split(e.body);
  const sf = split(f.body);
  const lab = (ps: ReturnType<typeof split>['paras']) => ps.filter((p) => p.label);
  const desc = (ps: ReturnType<typeof split>['paras']) => ps.filter((p) => !p.label).map((p) => p.text).join('\n');
  const le = lab(se.paras);
  const lf = lab(sf.paras);
  report.check(le.length === 3 && lf.length === 3, `background acolyte (2014): ${le.length} English and ${lf.length} French labelled lines (skills, languages, equipment)`);
  const skills = toSkills(splitList(afterLabel(le[0].text), 'en'), SKILL_EN);
  const skillsFr = toSkills(splitList(afterLabel(lf[0].text), 'fr'), SKILL_FR);
  report.check(skills.length === 2 && JSON.stringify([...skills].sort()) === JSON.stringify([...skillsFr].sort()), `background acolyte (2014): skills ${skills.join(', ')} in both languages`);
  const nEn = NUMBER[/^(\w+) of your choice/i.exec(afterLabel(le[1].text))?.[1].toLowerCase() ?? ''];
  const nFr = NUMBER[/^(\p{L}+) au choix/iu.exec(afterLabel(lf[1].text))?.[1].toLowerCase() ?? ''];
  report.check(nEn !== undefined && nEn === nFr, `background acolyte (2014): ${nEn} languages to choose in both languages`);

  const featEn = se.subs.find((s) => /^Feature: /.test(s.heading.text));
  const featFr = sf.subs.find((s) => /^Aptitude : /.test(s.heading.text));
  const sugEn = se.subs.find((s) => s.heading.text === 'Suggested Characteristics');
  const sugFr = sf.subs.find((s) => s.heading.text === 'Suggestions de personnalité');
  report.check(featEn !== undefined && featFr !== undefined && sugEn !== undefined && sugFr !== undefined, 'background acolyte (2014): feature and suggestions in both languages');
  const withCaptions = (nodes: Node[]) => {
    const out: string[] = [];
    for (const n of nodes) {
      if (isPara(n)) out.push(n.text);
      else if (isTable(n)) {
        out.push(n.rows[0][1] ?? '');
        for (const r of n.rows) out.push(`| ${r.join(' | ')}`);
      }
    }
    return out.join('\n');
  };
  const tablesEn = sugEn?.body.filter(isTable) ?? [];
  const tablesFr = sugFr?.body.filter(isTable) ?? [];
  report.check(tablesEn.length === 4 && tablesFr.length === 4, `background acolyte (2014): ${tablesEn.length} English and ${tablesFr.length} French suggestion tables`);
  report.check(
    tablesEn.every((t, i) => t.rows.length === tablesFr[i]?.rows.length),
    'background acolyte (2014): same number of rows in each suggestion table',
  );
  return [
    {
      id: 'acolyte',
      edition: '2014',
      name: { en: e.name, fr: f.name },
      description: { en: desc(se.paras), fr: desc(sf.paras) },
      abilityOptions: [],
      feat: null,
      skills,
      tools: [],
      languageChoices: nEn ?? 0,
      equipment: { en: afterLabel(le[2].text), fr: afterLabel(lf[2].text) },
      goldPackage: null,
      goldAlternative: null,
      feature:
        featEn && featFr
          ? {
              name: { en: featEn.heading.text.replace(/^Feature: /, ''), fr: featFr.heading.text.replace(/^Aptitude : /, '') },
              text: { en: textOf(featEn.body), fr: textOf(featFr.body) },
            }
          : null,
      suggestions: sugEn && sugFr ? { en: withCaptions(sugEn.body), fr: withCaptions(sugFr.body) } : null,
    },
  ];
}

const NUMBER: Record<string, number> = { one: 1, two: 2, three: 3, un: 1, une: 1, deux: 2, trois: 3 };
