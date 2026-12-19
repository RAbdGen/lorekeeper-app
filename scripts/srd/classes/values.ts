import type {
  ArmorTraining,
  EquipmentItem,
  EquipmentPackage,
  FeatPrerequisite,
  MulticlassTraits,
  PrimaryAbility,
  ToolFamily,
  WeaponProficiencies,
} from '../../../src/data/classes.ts';
import type { Ability } from '../../../src/rules/abilities.ts';
import type { SkillId } from '../../../src/rules/skills.ts';
import { ABILITY_EN, ABILITY_FR, SKILL_EN, SKILL_FR } from '../origins/names.ts';
import { squash } from '../textUtils.ts';
import type { Lang } from './docs.ts';
import { ITEMS, ITEM_DETAILS } from './names.ts';

/**
 * Structured values out of the texts of a class. Every function reads one
 * language and throws on what it does not know; the build compares the
 * values of both languages.
 */

const ABILITY = { en: ABILITY_EN, fr: ABILITY_FR } as const;
const SKILL = { en: SKILL_EN, fr: SKILL_FR } as const;

function ability(name: string, lang: Lang): Ability {
  const a = ABILITY[lang][name.toLowerCase()];
  if (!a) throw new Error(`unknown ability "${name}"`);
  return a;
}

function match(re: RegExp, text: string, what: string): RegExpExecArray {
  const m = re.exec(text);
  if (!m) throw new Error(`${what} not understood: "${text}"`);
  return m;
}

/** "a, b, or c" / "a, b et c" -> [a, b, c]. */
const list = (text: string, lang: Lang): string[] =>
  text
    .split(lang === 'en' ? /, (?:and |or )?| and | or / : /, (?:et |ou )?| et | ou /)
    .map(squash)
    .filter((t) => t !== '');

export function primaryAbility(text: string, lang: Lang): PrimaryAbility {
  const parts = list(text, lang).map((t) => ability(t, lang));
  return { abilities: parts, mode: new RegExp(lang === 'en' ? ' or ' : ' ou ').test(text) ? 'any' : 'all' };
}

export function hitDie(text: string, lang: Lang, frDe: string, en: string): number {
  const m = match(lang === 'en' ? /^D(\d+) per (\w+) level$/ : /^d(\d+) par niveau (d.+)$/, text, 'Hit Point Die');
  if (m[2] !== (lang === 'en' ? en : frDe)) throw new Error(`Hit Point Die of another class: "${text}"`);
  return Number(m[1]);
}

export const savingThrows = (text: string, lang: Lang): Ability[] => list(text, lang).map((t) => ability(t, lang));

/** The skills a class chooses from; `any` for "any 3 skills". */
export function skills(text: string, lang: Lang): { count: number; from: SkillId[] | 'any' } {
  const any = (lang === 'en' ? /^Choose any (\d) skills \(see “Playing the Game”\)$/ : /^(\d) compétences au choix \(cf\. « Comment jouer »\)$/).exec(text);
  if (any) return { count: Number(any[1]), from: 'any' };
  const m = match(lang === 'en' ? /^Choose (\d): (.+)$/ : /^(\d) au choix parmi : (.+)$/, text, 'skills');
  const from = list(m[2], lang).map((t) => {
    const s = SKILL[lang][t.toLowerCase()];
    if (!s) throw new Error(`unknown skill "${t}"`);
    return s;
  });
  return { count: Number(m[1]), from: from.sort() };
}

const WEAPONS: Record<Lang, Record<string, Omit<WeaponProficiencies, 'text'>>> = {
  en: {
    'Simple weapons': { simple: true, martial: 'none', martialProperties: [] },
    'Simple and Martial weapons': { simple: true, martial: 'all', martialProperties: [] },
    'Simple weapons and Martial weapons that have the Light property': { simple: true, martial: 'limited', martialProperties: ['light'] },
    'Simple weapons and Martial weapons that have the Finesse or Light property': { simple: true, martial: 'limited', martialProperties: ['finesse', 'light'] },
  },
  fr: {
    'Armes courantes': { simple: true, martial: 'none', martialProperties: [] },
    'Armes courantes et armes de guerre': { simple: true, martial: 'all', martialProperties: [] },
    'Armes courantes ; et armes de guerre dotées de la propriété Légère': { simple: true, martial: 'limited', martialProperties: ['light'] },
    'Armes courantes et armes de guerre dotées de la propriété Finesse ou Légère': { simple: true, martial: 'limited', martialProperties: ['finesse', 'light'] },
  },
};

export function weapons(text: string, lang: Lang): Omit<WeaponProficiencies, 'text'> {
  const w = WEAPONS[lang][text];
  if (!w) throw new Error(`weapon proficiencies not understood: "${text}"`);
  return w;
}

const ARMOR: Record<Lang, [RegExp, ArmorTraining][]> = {
  en: [[/\bLight\b/, 'light'], [/\bMedium\b/, 'medium'], [/\bHeavy\b/, 'heavy'], [/\bShields\b/, 'shield']],
  fr: [[/\blégères\b/, 'light'], [/\bintermédiaires\b/, 'medium'], [/\blourdes\b/, 'heavy'], [/\bboucliers\b/, 'shield']],
};
const armorWords = (text: string, lang: Lang): ArmorTraining[] => ARMOR[lang].filter(([re]) => re.test(text.normalize('NFC'))).map(([, id]) => id);

export function armor(text: string, lang: Lang): ArmorTraining[] {
  if (text === (lang === 'en' ? 'None' : 'Aucune')) return [];
  const rest = squash(text.replace(lang === 'en' ? /Light|Medium|Heavy|Shields|armor|and|,/g : /[Aa]rmures|légères|intermédiaires|lourdes|boucliers|et|,/g, ''));
  if (rest !== '') throw new Error(`armor training not understood: "${text}"`);
  return armorWords(text, lang);
}

export interface Tools {
  fixed: string[];
  choice: { count: number; from: ToolFamily[] } | null;
}

const TOOLS: Record<Lang, Record<string, Tools>> = {
  en: {
    'Herbalism Kit': { fixed: ['herbalism-kit'], choice: null },
    'Thieves’ Tools': { fixed: ['thieves-tools'], choice: null },
    'Choose 3 Musical Instruments (see “Equipment”)': { fixed: [], choice: { count: 3, from: ['musical-instrument'] } },
    'Choose one type of Artisan’s Tools or Musical Instrument (see “Equipment”)': { fixed: [], choice: { count: 1, from: ['artisans-tools', 'musical-instrument'] } },
  },
  fr: {
    'Matériel d’herboriste': { fixed: ['herbalism-kit'], choice: null },
    'Outils de voleur': { fixed: ['thieves-tools'], choice: null },
    '3 instruments de musique au choix (cf. « Équipement »)': { fixed: [], choice: { count: 3, from: ['musical-instrument'] } },
    'Choisissez un type d’outils d’artisan ou d’instrument de musique (cf. « Équipement »)': { fixed: [], choice: { count: 1, from: ['artisans-tools', 'musical-instrument'] } },
  },
};

export function tools(text: string | null, lang: Lang): Tools | null {
  if (text === null) return null;
  const t = TOOLS[lang][text];
  if (!t) throw new Error(`tool proficiencies not understood: "${text}"`);
  return t;
}

export interface RawItem {
  id: string;
  quantity: number;
  name: string;
  detail: string | null;
  choice: EquipmentItem['choice'];
}

/** "Choose A or B: (A) Greataxe, 4 Handaxes, and 15 GP; or (B) 75 GP". */
export function equipment(text: string, lang: Lang): { id: EquipmentPackage['id']; items: RawItem[]; gold: number }[] {
  const intro = match(lang === 'en' ? /^Choose (A or B|A, B, or C): (.+)$/ : /^Choisissez (A ou B|entre A, B et C) : (.+)$/, text, 'starting equipment');
  const parts = intro[2].split(lang === 'en' ? /; (?:or )?(?=\([ABC]\))/ : / ; (?:ou )?(?=\([ABC]\))/);
  const ids = parts.map((p) => match(/^\(([ABC])\) /, p, 'package')[1]).join('');
  if (ids !== (/C/.test(intro[1]) ? 'ABC' : 'AB')) throw new Error(`packages ${ids} announced as "${intro[1]}"`);
  return parts.map((part) => {
    const id = part[1].toLowerCase() as EquipmentPackage['id'];
    const body = part.slice(4);
    const m = match(lang === 'en' ? /^(?:(.+), and )?(\d+) GP$/ : /^(?:(.+) et )?(\d+) po$/, body, 'package');
    const items = m[1] === undefined ? [] : m[1].split(', ').map((t) => equipmentItem(t, lang));
    return { id, items, gold: Number(m[2]) };
  });
}

function equipmentItem(text: string, lang: Lang): RawItem {
  const m = match(/^(?:(\d+) )?(.+?)(?: \((.+)\))?$/, text, 'equipment item');
  const key = (t: string) => t.toLowerCase();
  const def = ITEMS.find((i) => i[lang].some((n) => key(n) === key(m[2])));
  if (!def) throw new Error(`unknown equipment "${m[2]}"`);
  if (m[3] !== undefined && !ITEM_DETAILS.some((d) => d[lang === 'en' ? 0 : 1] === m[3])) throw new Error(`unknown equipment detail "${m[3]}"`);
  return { id: def.id, quantity: m[1] === undefined ? 1 : Number(m[1]), name: m[2][0].toLocaleUpperCase() + m[2].slice(1), detail: m[3] ?? null, choice: def.choice ?? null };
}

export const sameDetail = (en: string | null, fr: string | null): boolean => (en === null ? fr === null : ITEM_DETAILS.some(([e, f]) => e === en && f === fr));

/** First bullet of "As a Multiclass Character". */
export function multiclass(text: string, lang: Lang): Omit<MulticlassTraits, 'text'> {
  const bullet = text.split('\n')[0];
  const none = lang === 'en' ? /^• Gain the Hit Point Die (?:trait )?from the Core \w+ Traits table\.$/ : /^• Recevez le trait Dé de vie de l’encadré Traits de base (?:du |de l’)\p{L}+\.$/u;
  if (none.test(bullet)) return { weapons: null, armor: [], skill: null, tools: [], toolChoice: null };
  const m = match(
    lang === 'en'
      ? /^• Gain the following traits from the Core \w+ Traits table: Hit Point Die(.*)\.$/
      : /^• Recevez les traits suivants de l’encadré Traits de base (?:du |de l’)\p{L}+ : Dé de vie(.*)\.$/u,
    bullet,
    'multiclass traits',
  );
  let rest = m[1];
  const cut = (re: RegExp): boolean => {
    const found = re.test(rest);
    rest = rest.replace(re, '');
    return found;
  };
  const en = lang === 'en';
  const martial = cut(en ? /proficiency with Martial weapons/ : /maîtrise des armes de guerre/);
  const classSkill = cut(en ? /proficiency in one skill of your choice from the \w+’s skill list/ : /maîtrise d’une compétence de votre choix dans la liste des compétences (?:de |du )\p{L}+/u);
  const anySkill = cut(en ? /proficiency in one skill of your choice/ : /maîtrise d’une compétence au choix/);
  const instrument = cut(en ? /proficiency with one Musical Instrument of your choice/ : /maîtrise d’un instrument de musique au choix/);
  const thieves = cut(en ? /proficiency with Thieves’ Tools/ : /maîtrise des outils de voleur/);
  const armorText = rest;
  rest = rest.replace(en ? /training with|Light|Medium|Heavy|Shields|armor|\band\b|,/g : /formation|port|des|aux|armures|légères|intermédiaires|lourdes|boucliers|\bet\b|,/g, '');
  if (squash(rest) !== '') throw new Error(`multiclass traits not understood: "${squash(rest)}" in "${bullet}"`);
  return {
    weapons: martial ? 'martial' : null,
    armor: armorWords(armorText, lang),
    skill: classSkill ? 'class' : anySkill ? 'any' : null,
    tools: thieves ? ['thieves-tools'] : [],
    toolChoice: instrument ? { count: 1, from: ['musical-instrument'] } : null,
  };
}

/** The line under the name of a feat, after its category. */
export function featPrerequisite(line: string, category: string, lang: Lang): (Omit<FeatPrerequisite, 'text'> & { text: string }) | null {
  if (line === category) return null;
  const esc = category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = match(new RegExp(lang === 'en' ? `^${esc} \\(Prerequisite: (.+)\\)$` : `^${esc} \\(prérequis : (.+)\\)$`), line, 'feat prerequisite');
  const out = { level: null as number | null, abilities: null as FeatPrerequisite['abilities'], feature: null as FeatPrerequisite['feature'] };
  for (const part of m[1].split(', ')) {
    const level = (lang === 'en' ? /^Level (\d+)\+$/ : /^niveau (\d+) ou supérieur$/).exec(part);
    const ab = (lang === 'en' ? /^(\w+) or (\w+) (\d+)\+$/ : /^(\p{L}+) ou (\p{L}+) (\d+) ou plus$/u).exec(part);
    const feature = (lang === 'en' ? /^(Fighting Style|Spellcasting) Feature$/ : /^aptitude (Style de combat|Sorts)$/).exec(part);
    if (level) out.level = Number(level[1]);
    else if (ab) out.abilities = { anyOf: [ability(ab[1], lang), ability(ab[2], lang)], min: Number(ab[3]) };
    else if (feature) out.feature = /^(Spellcasting|Sorts)$/.test(feature[1]) ? 'spellcasting' : 'fighting-style';
    else throw new Error(`feat prerequisite not understood: "${part}"`);
  }
  return { ...out, text: m[1][0].toLocaleUpperCase() + m[1].slice(1) };
}

/** "Prerequisite: Level 5+ Warlock, Pact of the Blade Invocation". `option` is the name of the other option. */
export function optionPrerequisite(line: string, lang: Lang): { level: number; option: string | null; cantrip: 'damage' | 'attack-roll' | null; text: string } {
  const m = match(lang === 'en' ? /^Prerequisite: (Level (\d+)\+ Warlock(?:, (.+))?)$/ : /^Prérequis : (Niveau d’Occultiste (\d+)\+(?:, (.+))?)$/, line, 'prerequisite');
  const text = m[1];
  const extra = m[3];
  if (extra === undefined) return { level: Number(m[2]), option: null, cantrip: null, text };
  const option = (lang === 'en' ? /^(.+) Invocation$/ : /^manifestation (.+)$/).exec(extra);
  if (option) return { level: Number(m[2]), option: option[1], cantrip: null, text };
  const cantrip = match(
    lang === 'en' ? /^a Warlock Cantrip That Deals Damage( via an Attack Roll)?$/ : /^un sort mineur d’Occultiste infligeant des dégâts( via un jet d’attaque)?$/,
    extra,
    'prerequisite',
  );
  return { level: Number(m[2]), option: null, cantrip: cantrip[1] ? 'attack-roll' : 'damage', text };
}

/** "Cost: 1 Sorcery Point". */
export function optionCost(line: string, lang: Lang): number {
  return Number(match(lang === 'en' ? /^Cost: (\d) Sorcery Points?$/ : /^Coût : (\d) points? de Sorcellerie$/, line, 'cost')[1]);
}
