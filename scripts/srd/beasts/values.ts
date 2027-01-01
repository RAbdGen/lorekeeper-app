import type { BeastAttack, BeastDamage, BeastSize, BeastSpeeds } from '../../../src/data/beasts.ts';
import type { DamageType } from '../../../src/rules/attacks.ts';
import type { Lang } from './read.ts';

/** Turns the printed values of a stat block into data. Every function throws on what it does not know. */

const unknown = (what: string, text: string): never => {
  throw new Error(`unreadable ${what}: "${text}"`);
};

/** "−1", "+3", "–1" -> number. */
export const signed = (text: string): number => Number(text.replace(/[−–]/g, '-'));

/** "1,50" metres are 5 feet. */
export function metresToFeet(metres: string): number {
  const feet = Number(metres.replace(',', '.')) / 0.3;
  if (Math.abs(feet - Math.round(feet)) > 1e-6) unknown('distance in metres', metres);
  return Math.round(feet);
}

export const distanceFt = (value: string, lang: Lang): number => (lang === 'en' ? Number(value) : metresToFeet(value));

export function parseSize(type: string, lang: Lang): BeastSize {
  const sizes: Record<string, BeastSize> =
    lang === 'en'
      ? { Tiny: 'tiny', Small: 'small', Medium: 'medium', Large: 'large', Huge: 'huge', Gargantuan: 'gargantuan' }
      : { TP: 'tiny', P: 'small', M: 'medium', G: 'large', TG: 'huge', Gig: 'gargantuan' };
  const word = lang === 'en' ? type.split(' ')[0] : /\btaille (\S+?)(?=[ ,])/.exec(type)?.[1];
  return sizes[word ?? ''] ?? unknown('size', type);
}

export const isSwarm = (type: string): boolean => /\bswarm\b|^Nuée\b/i.test(type);

const SPEED_MODES: Record<Lang, Record<string, 'burrow' | 'climb' | 'fly' | 'swim'>> = {
  en: { burrow: 'burrow', climb: 'climb', fly: 'fly', swim: 'swim' },
  fr: { fouissement: 'burrow', escalade: 'climb', vol: 'fly', nage: 'swim' },
};

/** "40 ft., Climb 30 ft." / "12 m, escalade 9 m" */
export function parseSpeeds(text: string, lang: Lang): BeastSpeeds {
  // French decimals have a comma too, but no space after it.
  const [walk, ...others] = text.split(', ');
  const unit = lang === 'en' ? 'ft\\.' : 'm';
  const distance = new RegExp(`^([\\d,]+) ${unit}$`);
  const speeds: BeastSpeeds = { walk: distanceFt(distance.exec(walk)?.[1] ?? unknown('speed', text), lang) };
  for (const part of others) {
    const either = /^(?:Climb or Fly|escalade ou vol) ([\d,]+) (?:ft\.|m) \([^)]*\)$/i.exec(part);
    if (either) {
      speeds.climb = speeds.fly = distanceFt(either[1], lang);
      speeds.climbOrFly = true;
      continue;
    }
    const m = new RegExp(`^(\\p{L}+) ([\\d,]+) ${unit}( \\((?:hover|stationnaire)\\))?$`, 'u').exec(part);
    const mode = m ? SPEED_MODES[lang][m[1].toLowerCase()] : undefined;
    if (!m || !mode) unknown('speed', text);
    else {
      speeds[mode] = distanceFt(m[2], lang);
      if (m[3]) speeds.hover = true;
    }
  }
  return speeds;
}

/** "22 (3d10 + 6)" */
export function parseHp(text: string): { average: number; formula: string } {
  const m = /^(\d+) \((\d+d\d+)(?: ?([+−–-]) ?(\d+))?\)$/.exec(text);
  if (!m) return unknown('Hit Points', text);
  return { average: Number(m[1]), formula: m[3] ? `${m[2]}${m[3] === '+' ? '+' : '-'}${m[4]}` : m[2] };
}

/** Average of "3d10+6" as the books print it: rounded down, never under 1. */
export function averageOf(formula: string): number {
  const m = /^(\d+)(?:d(\d+)([+-]\d+)?)?$/.exec(formula);
  if (!m) return unknown('dice formula', formula);
  const [, count, sides, constant] = m;
  if (sides === undefined) return Number(count);
  return Math.max(1, Math.floor((Number(count) * (Number(sides) + 1)) / 2 + Number(constant ?? 0)));
}

/** "2 (XP 450; PB +2)", "2 (450 PX ; BM +2)", "2 (450 XP)" */
export function parseChallenge(text: string): { cr: string; xp: number; pb?: number } {
  const m = /^(\d+(?:\/\d+)?) \((?:XP )?(\d{1,3}(?:[, ]?\d{3})*)(?: (?:XP|PX))?(?: ?; (?:PB|BM) \+(\d))?\)$/.exec(text);
  if (!m) return unknown('challenge rating', text);
  return { cr: m[1], xp: Number(m[2].replace(/[, ]/g, '')), ...(m[3] ? { pb: Number(m[3]) } : {}) };
}

const DAMAGE_WORDS: Record<Lang, Record<string, DamageType>> = {
  en: {
    acid: 'acid',
    bludgeoning: 'bludgeoning',
    cold: 'cold',
    fire: 'fire',
    force: 'force',
    lightning: 'lightning',
    necrotic: 'necrotic',
    piercing: 'piercing',
    poison: 'poison',
    psychic: 'psychic',
    radiant: 'radiant',
    slashing: 'slashing',
    thunder: 'thunder',
  },
  fr: {
    'd’acide': 'acid',
    contondant: 'bludgeoning',
    'de froid': 'cold',
    'de feu': 'fire',
    'de force': 'force',
    'de foudre': 'lightning',
    nécrotique: 'necrotic',
    perforant: 'piercing',
    'de poison': 'poison',
    psychique: 'psychic',
    radiant: 'radiant',
    tranchant: 'slashing',
    'de tonnerre': 'thunder',
  },
};

/** Is this list of immunities one of damage types (the others are conditions)? */
export const isDamageList = (text: string, lang: Lang): boolean => {
  const first = text.split(',')[0].trim().toLowerCase();
  const words = Object.keys(DAMAGE_WORDS[lang]).map((w) => w.replace(/^d(?:e |’)/, ''));
  return words.some((w) => first === w || first === `${w}s`);
};

const DICE = '(\\d+)(?: \\((\\d+d\\d+(?: ?[+−–-] ?\\d+)?)\\))?';

/** One "7 (1d8 + 3) Piercing damage" at the start of `text`, and what follows it. */
function damageAt(text: string, lang: Lang): { damage: BeastDamage; rest: string } {
  const words = Object.keys(DAMAGE_WORDS[lang]).join('|');
  const re = lang === 'en' ? `^${DICE} (${words}) damage` : `^${DICE} dégâts? (${words})s?`;
  const m = new RegExp(re, 'i').exec(text);
  if (!m) return unknown('damage', text);
  const average = Number(m[1]);
  const dice = m[2] ? m[2].replace(/ /g, '').replace(/[−–]/g, '-') : m[1];
  return { damage: { dice, average, type: DAMAGE_WORDS[lang][m[3].toLowerCase()] }, rest: text.slice(m[0].length) };
}

const ATTACKS: Record<'2024' | '2014', Record<Lang, RegExp>> = {
  '2024': {
    en: /^(Melee or Ranged|Melee|Ranged) Attack Roll: ([+−-]\d+)(?: \([^)]*\))?, (.+?) Hit: (.*)$/s,
    fr: /^(Corps à corps ou à distance|Corps à corps|À distance) : ([+−-]\d+)(?: \([^)]*\))?, (.+?) Touché : (.*)$/s,
  },
  '2014': {
    en: /^(Melee or Ranged|Melee|Ranged) Weapon Attack: ?([+−-]\d+) to hit, (.+?), one [^.]+\. Hit: (.*)$/s,
    fr: /^Attaque d’arme (au corps à corps ou à distance|au corps à corps|à distance) : ([+−-]\d+) pour toucher, (.+?), une (?:cible|créature)[^.]*\. Touché : (.*)$/s,
  },
};

/** What betrays an attack, whatever the wording around it. */
export const ATTACK_MARK = /Attack Roll:|Weapon Attack:|Attaque d’arme |(?<!arme )(?:Corps à corps|À distance|à distance) : [+−-]\d/g;

export type ParsedAttack = Omit<BeastAttack, 'range'> & { range: string };

/** The attack a text starts with, null when the text is not an attack. */
export function parseAttack(text: string, edition: '2024' | '2014', lang: Lang): ParsedAttack | null {
  const m = ATTACKS[edition][lang].exec(text);
  if (!m) return null;
  const [, how, bonus, range, hit] = m;
  const kind = / ou | or /.test(how) ? 'either' : /Ranged|distance/.test(how) ? 'ranged' : 'melee';
  const damage: BeastDamage[] = [];
  if (/^\d/.test(hit)) {
    let next = damageAt(hit, lang);
    damage.push(next.damage);
    // What the swarm deals when Bloodied stands between the damage and its "plus": in dashes or parentheses.
    const plus = /^(?:—[^—]+—|,? \([^()]*(?:\[[^\]]*\])?[^()]*\),?|,)? ?plus (?=\d)/;
    for (let found = plus.exec(next.rest); found; found = plus.exec(next.rest)) {
      next = damageAt(next.rest.slice(found[0].length), lang);
      damage.push(next.damage);
    }
    if (/^[^.]*\bplus \d/.test(next.rest)) unknown('additional damage', hit);
  }
  return { kind, bonus: signed(bonus), range: range.replace(/(?<!ft)\.$/, ''), damage };
}

/** Every number of a text, distances in feet whatever the language: both languages must give the same. */
export function numbersIn(text: string, lang: Lang): number[] {
  let t = text.replace(/(\d)[  ](?=\d{3}\b)/g, '$1').replace(/(\d),(?=\d{3}\b)/g, '$1');
  if (lang === 'fr') {
    t = t.replace(/(\d+(?:,\d+)?)(?=(?:\/\d+(?:,\d+)?)? m(?![\p{L}’']))/gu, (v) => String(metresToFeet(v)));
  }
  return (t.match(/\d+/g) ?? []).map(Number).sort((a, b) => a - b);
}
