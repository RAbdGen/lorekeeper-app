import type { CharacterSpellStatus } from '../../db/characterSpells';
import type {
  Alignment,
  CharacterAttackInput,
  CharacterClassInput,
  CharacterFeatureInput,
  NewCharacterInput,
  ProficiencyKind,
} from '../../db/characters';
import { ABILITIES, abilityModifier, type Ability, type AbilityScores } from '../../rules/abilities';
import { CLASS_SPELLCASTING, isSrdClassId, type SrdClassId } from '../../rules/classes';
import { spellcastingOf } from '../../rules/customClasses';
import { metersToFeet } from '../../rules/combat';
import { fixedHitPointMax } from '../../rules/hitPoints';
import { MAX_CHARACTER_LEVEL, proficiencyBonus } from '../../rules/proficiency';
import { SKILL_ABILITY, SKILL_IDS, type ProficiencyRank, type SkillId } from '../../rules/skills';
import { maxSpellSlots, type SlotCounts } from '../../rules/spellcasting';
import { normalizeText } from '../spells/normalize';
import {
  findLabel,
  inRegion,
  labelKey,
  leftOf,
  lines,
  rightOf,
  toBoxes,
  toInt,
  valueAbove,
  type Box,
} from './layout';
import { normalizeSheetScale } from './pageScale';
import type { PdfPageText } from './pdfText';
import { ImportError, type ImportedCharacterDraft, type ImportedSpell, type ImportWarning } from './types';

/**
 * Reads the "Feuille de personnage" printed from the AideDD builder (2014
 * rules, French), from the positioned text of its three pages.
 *
 * The sheet is a form: a value sits above its label (name, class, race, CA…)
 * or beside it (maximum Hit Points, coins), and the columns interleave in
 * reading order. So every field is found from an anchor label and its
 * position, never from the order of the text. The coordinates below are
 * those of a Letter page (612 × 792 pt), with y growing downwards.
 *
 * The sheet prints totals only. What it does not print (current Hit Points,
 * used slots) is left to the defaults; what it prints but the rules would
 * compute differently (AC, spell save DC, slots, skill totals that fit no
 * proficiency) goes into the manual totals (`*Override`).
 */

export const AIDEDD_SHEET_2014_SOURCE_ID = 'aidedd-sheet-2014-pdf';

const CLASS_BY_FRENCH_NAME: Record<string, SrdClassId> = {
  barbare: 'barbarian',
  barde: 'bard',
  clerc: 'cleric',
  druide: 'druid',
  guerrier: 'fighter',
  moine: 'monk',
  paladin: 'paladin',
  rodeur: 'ranger',
  roublard: 'rogue',
  ensorceleur: 'sorcerer',
  occultiste: 'warlock',
  magicien: 'wizard',
};

export function classFromName(name: string): SrdClassId | null {
  const key = normalizeText(name);
  if (CLASS_BY_FRENCH_NAME[key]) return CLASS_BY_FRENCH_NAME[key];
  return isSrdClassId(key) ? key : null;
}

const ALIGNMENT_BY_FRENCH_NAME: Record<string, Alignment> = {
  'loyal bon': 'lawful-good',
  'neutre bon': 'neutral-good',
  'chaotique bon': 'chaotic-good',
  'loyal neutre': 'lawful-neutral',
  neutre: 'neutral',
  'neutre strict': 'neutral',
  'chaotique neutre': 'chaotic-neutral',
  'loyal mauvais': 'lawful-evil',
  'neutre mauvais': 'neutral-evil',
  'chaotique mauvais': 'chaotic-evil',
};

const SKILL_BY_FRENCH_NAME: Record<string, SkillId> = {
  acrobaties: 'acrobatics',
  arcanes: 'arcana',
  athletisme: 'athletics',
  discretion: 'stealth',
  dressage: 'animal-handling',
  escamotage: 'sleight-of-hand',
  histoire: 'history',
  intimidation: 'intimidation',
  intuition: 'insight',
  investigation: 'investigation',
  medecine: 'medicine',
  nature: 'nature',
  perception: 'perception',
  persuasion: 'persuasion',
  religion: 'religion',
  representation: 'performance',
  survie: 'survival',
  tromperie: 'deception',
};

const ABILITY_BY_FRENCH_NAME: Record<string, Ability> = {
  force: 'strength',
  dexterite: 'dexterity',
  constitution: 'constitution',
  intelligence: 'intelligence',
  sagesse: 'wisdom',
  charisme: 'charisma',
};

/** Classes that know a fixed list of spells; the others prepare theirs from a larger list. */
const KNOWN_CASTERS: readonly SrdClassId[] = ['bard', 'sorcerer', 'warlock', 'ranger'];

const COIN_LABELS = [
  ['PC', 'cp'],
  ['PA', 'sp'],
  ['PE', 'ep'],
  ['PO', 'gp'],
  ['PP', 'pp'],
] as const;

const PROFICIENCY_LABELS: readonly (readonly [string, ProficiencyKind])[] = [
  ['Armes', 'weapon'],
  ['Armures', 'armor'],
  ['Outils', 'tool'],
  ['Langues', 'language'],
];

class Collector {
  readonly warnings: ImportWarning[] = [];
  missing(field: string): void {
    this.warnings.push({ code: 'fieldMissing', params: { field } });
  }
  add(code: ImportWarning['code'], params?: ImportWarning['params']): void {
    this.warnings.push({ code, params });
  }
}

const sizeIs = (min: number, max: number) => (b: Box) => b.fontSize >= min && b.fontSize <= max;

// ---------------------------------------------------------------------------

/** True when the pages look like an AideDD character sheet (page 1 carries its anchors). */
export function looksLikeAideddSheet(pages: readonly PdfPageText[]): boolean {
  if (pages.length === 0) return false;
  const items = toBoxes(pages[0].items);
  return (
    !!findLabel(items, 'NOM DU PERSONNAGE') &&
    !!findLabel(items, 'CLASSE & NIVEAU') &&
    !!findLabel(items, 'BONUS DE MAÎTRISE')
  );
}

export function parseAideddSheet2014(printedPages: readonly PdfPageText[]): ImportedCharacterDraft {
  if (!looksLikeAideddSheet(printedPages)) {
    throw new ImportError('notASheet', 'This PDF is not an AideDD character sheet');
  }
  // Every threshold below is in points at 100 %: a sheet printed at another scale is brought back first.
  const pages = normalizeSheetScale(printedPages);
  const w = new Collector();
  const p1 = toBoxes(pages[0].items);
  const p2 = pages[1] ? toBoxes(pages[1].items) : [];
  const p3 = pages[2] ? toBoxes(pages[2].items) : [];
  const fills1 = pages[0].fills;

  // --- Identity -----------------------------------------------------------
  const field = (items: Box[], label: string, name: string): string | null => {
    const value = valueAbove(items, findLabel(items, label));
    if (value === null || value === '') w.missing(name);
    return value === '' ? null : value;
  };
  const name = field(p1, 'NOM DU PERSONNAGE', 'name') ?? '';
  const classLine = field(p1, 'CLASSE & NIVEAU', 'classes');
  const background = field(p1, 'HISTORIQUE', 'background') ?? '';
  const raceLine = field(p1, 'RACE', 'species');
  const alignmentText = field(p1, 'ALIGNEMENT', 'alignment');
  const xpText = valueAbove(p1, findLabel(p1, "POINTS D'EXPÉRIENCE"));

  const species = (raceLine ?? '').replace(/\s*\((?:h|f|nb|m)\)\s*$/i, '').trim();
  let alignment: Alignment | null = null;
  if (alignmentText) {
    alignment = ALIGNMENT_BY_FRENCH_NAME[normalizeText(alignmentText)] ?? null;
    if (!alignment) w.add('alignmentUnknown', { value: alignmentText });
  }
  const xpValue = toInt(xpText);
  if (xpText && xpValue === null) w.add('xpUnreadable', { value: xpText });
  const xp = Math.max(0, xpValue ?? 0);

  const classes = parseClasses(classLine ?? '', w);
  const totalLevel = classes.reduce((n, c) => n + c.level, 0);

  // --- Ability scores ------------------------------------------------------
  const abilities = readAbilities(p1, w);

  // --- Combat --------------------------------------------------------------
  const pbShown = toInt(leftOf(p1, findLabel(p1, 'BONUS DE MAÎTRISE')));
  const pbRule = totalLevel >= 1 && totalLevel <= MAX_CHARACTER_LEVEL ? proficiencyBonus(totalLevel) : null;
  if (pbShown === null) w.missing('proficiencyBonus');
  else if (pbRule !== null && pbShown !== pbRule) w.add('proficiencyBonusMismatch', { shown: pbShown, computed: pbRule });
  const pb = pbShown ?? pbRule ?? 2;

  const acLabel = findLabel(p1, 'CA', sizeIs(5, 7));
  const armorClass = toInt(valueAbove(p1, acLabel, 25));
  if (armorClass === null) w.missing('armorClass');
  const initiativeTotal = toInt(valueAbove(p1, findLabel(p1, 'INITIATIVE'), 25));
  if (initiativeTotal === null) w.missing('initiative');
  const dexMod = abilityModifier(abilities.dexterity);
  const speedText = valueAbove(p1, findLabel(p1, 'VITESSE'), 25);
  let speedFt: number | null = null;
  if (speedText === null) w.missing('speed');
  else {
    speedFt = parseSpeed(speedText);
    if (speedFt === null) w.add('speedUnknown', { value: speedText });
  }
  const hpMaxShown = toInt(rightOf(p1, findLabel(p1, 'Maximum de points de vie')));
  const conMod = abilityModifier(abilities.constitution);
  let hpMax = hpMaxShown;
  if (hpMax === null) {
    w.missing('hpMax');
    hpMax = classes.length > 0 ? fixedHitPointMax(classes, conMod) : 1;
  }
  const hitDiceText = rightOf(p1, findLabel(p1, 'Total', sizeIs(5, 7)));
  if (hitDiceText === null) w.missing('hitDice');
  else {
    const dice = [...hitDiceText.matchAll(/(\d+)\s*d\s*\d+/gi)].reduce((n, m) => n + Number(m[1]), 0);
    if (classes.length > 0 && dice !== totalLevel) w.add('hitDiceMismatch', { sheet: dice, computed: totalLevel });
  }
  const inspirationLabel = findLabel(p1, 'INSPIRATION');
  const inspiration =
    !!inspirationLabel &&
    fills1.some(
      (f) =>
        Math.abs(f.y + f.height / 2 - inspirationLabel.y) < 25 &&
        f.x + f.width > inspirationLabel.x - 80 &&
        f.x < inspirationLabel.x + 60,
    );

  // --- Saves and skills ----------------------------------------------------
  const rows = readRows(p1, fills1);
  const savingThrows: NonNullable<NewCharacterInput['savingThrows']> = {};
  for (const ability of ABILITIES) {
    const row = rows.saves.get(ability);
    if (!row || row.total === null) {
      w.missing(`save.${ability}`);
      savingThrows[ability] = { proficient: row?.ticked ?? false };
      continue;
    }
    const mod = abilityModifier(abilities[ability]);
    const expected = mod + (row.ticked ? pb : 0);
    savingThrows[ability] = { proficient: row.ticked, override: row.total === expected ? null : row.total };
    if (row.total !== expected) w.add('saveOverride', { ability, total: row.total, computed: expected });
  }
  const skills: NonNullable<NewCharacterInput['skills']> = {};
  const skillTotal = {} as Record<SkillId, number>;
  let halfProficient = 0;
  for (const skill of SKILL_IDS) {
    const row = rows.skills.get(skill);
    if (!row || row.total === null) {
      w.missing(`skill.${skill}`);
      skills[skill] = { rank: row?.ticked ? 1 : 0, override: null };
      continue;
    }
    const mod = abilityModifier(abilities[SKILL_ABILITY[skill]]);
    const { rank, override } = deduceSkill(row.total - mod, row.ticked, pb);
    skills[skill] = { rank, override: override ? row.total : null };
    skillTotal[skill] = row.total;
    if (override && !row.ticked && row.total - mod === Math.floor(pb / 2)) halfProficient += 1;
    else if (override) w.add('skillOverride', { skill, total: row.total, computed: mod + pb * rank });
    else if (rank === 2) w.add('skillExpertise', { skill });
  }
  // Half the Proficiency Bonus (Jack of All Trades) has no rank: the totals are kept as they are.
  if (halfProficient > 0) w.add('skillHalfProficiency', { count: halfProficient });

  // Passive Perception: kept as a total only when the rules would give another value.
  const passiveShown = toInt(leftOf(p1, findLabel(p1, 'SAGESSE (PERCEPTION) PASSIVE')));
  if (passiveShown === null) w.missing('passivePerception');
  const perceptionBonus =
    skillTotal.perception ?? abilityModifier(abilities.wisdom) + pb * (skills.perception?.rank ?? 0);
  const passiveOverride = passiveShown !== null && passiveShown !== 10 + perceptionBonus ? passiveShown : null;

  // --- Attacks, coins, equipment, proficiencies, features ------------------
  const attacks = readAttacks(p1, w);
  const coins = readCoins(p1, w);
  const equipment = readEquipment(p1);
  const proficiencies = readProficiencies(p1);
  const features = readFeatures(p1);
  const personality = readPersonality(p1);

  // --- Page 2: appearance, history ----------------------------------------
  const page2 = readPage2(p2);

  // --- Page 3: spellcasting -----------------------------------------------
  const spellPage = readSpellPage(p3, classes, w);
  const spellClass = spellPage.spellClass;
  if (spellClass) {
    const entry = classes.find((c) => c.classId === spellClass);
    const ability = CLASS_SPELLCASTING[spellClass].ability;
    if (entry && ability) {
      const mod = abilityModifier(abilities[ability]);
      if (spellPage.saveDc !== null && spellPage.saveDc !== 8 + pb + mod) entry.spellSaveDcOverride = spellPage.saveDc;
      if (spellPage.attackBonus !== null && spellPage.attackBonus !== pb + mod) entry.spellAttackOverride = spellPage.attackBonus;
    }
  }
  const slotOverrides = slotOverridesFor(classes, spellPage.slots, w);

  const character: NewCharacterInput = {
    name,
    species,
    background,
    alignment,
    edition: '2014',
    abilities,
    classes,
    hpMax,
    xp,
    armorClassOverride: armorClass,
    speedFt: speedFt ?? 30,
    initiativeBonus: initiativeTotal === null ? 0 : initiativeTotal - dexMod,
    passivePerceptionOverride: passiveOverride,
    inspiration,
    savingThrows,
    skills,
    proficiencies,
    features,
    attacks,
    coins,
    slotOverrides,
    equipment,
    appearance: page2.appearance,
    personality,
    backstory: page2.backstory,
    notes: page2.notes,
  };
  return {
    source: AIDEDD_SHEET_2014_SOURCE_ID,
    character,
    spells: spellPage.spells,
    warnings: w.warnings,
  };
}

// ---------------------------------------------------------------------------
// Identity

/** Splits at `/`, `+`, `,`, `&` and `et` that are not inside parentheses. */
function splitClassLine(line: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  const words = line.split(/(\(|\)|[/+,&]|\bet\b)/);
  for (const token of words) {
    if (token === '(') depth += 1;
    else if (token === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && token !== '(' && token !== ')' && (/^[/+,&]$/.test(token) || token === 'et')) {
      parts.push(current);
      current = '';
    } else current += token;
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter((p) => p !== '');
}

/** `Magicien (évocation) 5`, `Magicien 5 (évocation)`, `Magicien 5 niveaux`. */
const CLASS_SEGMENT =
  /^([^(\d]+?)\s*(?:\(([^)]*)\))?\s*(\d{1,3})\s*(?:niveaux?|niv\.?|lvl|level)?\s*(?:\(([^)]*)\))?$/i;

/**
 * `Magicien (évocation) 5`, or several of them separated by `/`, `+`, `,`.
 * A segment that cannot be read is reported with its text (`classUnknown`),
 * and a level below 1 or above the maximum is reported rather than kept
 * silently (below 1 the class is left out: the rules tables have no level 0).
 */
function parseClasses(line: string, w: Collector): CharacterClassInput[] {
  const out: CharacterClassInput[] = [];
  for (const segment of splitClassLine(line)) {
    const m = CLASS_SEGMENT.exec(segment);
    const classId = m ? classFromName(m[1]) : null;
    if (!m || !classId) {
      w.add('classUnknown', { name: segment });
      continue;
    }
    const level = Number(m[3]);
    if (level < 1) {
      w.add('classLevelInvalid', { name: m[1].trim(), level });
      continue;
    }
    if (out.some((c) => c.classId === classId)) continue;
    if (level > MAX_CHARACTER_LEVEL) w.add('classLevelClamped', { name: m[1].trim(), level, max: MAX_CHARACTER_LEVEL });
    out.push({
      classId,
      subclass: (m[2] ?? m[4])?.trim() || null,
      level: Math.min(level, MAX_CHARACTER_LEVEL),
    });
  }
  return out;
}

/** `7,50 m`, `9 m`, `30 ft`, `30 pi`: feet. */
function parseSpeed(text: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(m|ft|pi|pieds?|feet)\b/i.exec(text);
  if (!m) return null;
  const value = Number(m[1].replace(',', '.'));
  return m[2].toLowerCase() === 'm' ? metersToFeet(value) : Math.round(value);
}

// ---------------------------------------------------------------------------
// Abilities: label (small caps), then the modifier (large), then the score (in an oval)

function readAbilities(items: Box[], w: Collector): AbilityScores {
  const labels = items
    .filter((b) => b.fontSize <= 5.2 && b.x < 110 && ABILITY_BY_FRENCH_NAME[labelKey(b.str)] !== undefined)
    .sort((a, b) => a.y - b.y);
  const scores = {} as AbilityScores;
  for (const ability of ABILITIES) scores[ability] = 10;
  const found = new Set<Ability>();
  labels.forEach((label, i) => {
    const ability = ABILITY_BY_FRENCH_NAME[labelKey(label.str)];
    const limit = labels[i + 1]?.y ?? label.y + 75;
    const numbers = items
      .filter((b) => b.y > label.y && b.y < limit && b.x < 110 && b.x2 > label.x - 6 && b.x < label.x2 + 6 && toInt(b.str) !== null)
      .sort((a, b) => b.fontSize - a.fontSize);
    const mod = numbers[0] ? toInt(numbers[0].str) : null;
    const score = numbers[1] ? toInt(numbers[1].str) : null;
    if (score === null || score < 1 || score > 30) return;
    scores[ability] = score;
    found.add(ability);
    if (mod !== null && mod !== abilityModifier(score)) {
      w.add('abilityModMismatch', { ability, shown: mod, computed: abilityModifier(score) });
    }
  });
  for (const ability of ABILITIES) if (!found.has(ability)) w.missing(`ability.${ability}`);
  return scores;
}

// ---------------------------------------------------------------------------
// Saves and skills: `+N Name (Car)` rows with a checkbox on the left

interface Row {
  total: number | null;
  ticked: boolean;
}

function readRows(items: Box[], fills: PdfPageText['fills']): { saves: Map<Ability, Row>; skills: Map<SkillId, Row> } {
  const saves = new Map<Ability, Row>();
  const skills = new Map<SkillId, Row>();
  for (const b of items) {
    if (b.fontSize < 6.2 || b.fontSize > 7 || b.x > 300 || b.x < 100) continue;
    const bare = b.str.trim();
    const hasParens = /\(.+\)\s*$/.test(bare);
    const key = labelKey(bare.replace(/\s*\(.*\)\s*$/, ''));
    const skill = hasParens ? SKILL_BY_FRENCH_NAME[key] : undefined;
    const ability = hasParens ? undefined : ABILITY_BY_FRENCH_NAME[key];
    if (!skill && !ability) continue;
    const valueBox = items
      .filter((o) => o !== b && Math.abs(o.y - b.y) <= 3 && o.x2 <= b.x + 1)
      .sort((p, q) => q.x2 - p.x2)[0];
    const total = toInt(valueBox?.str);
    const ticked =
      !!valueBox &&
      fills.some(
        (f) =>
          f.x + f.width <= valueBox.x + 2 &&
          f.x >= valueBox.x - 45 &&
          Math.abs(f.y + f.height / 2 - (b.y - b.fontSize * 0.35)) <= 6,
      );
    if (skill) skills.set(skill, { total, ticked });
    else if (ability) saves.set(ability, { total, ticked });
  }
  return { saves, skills };
}

/**
 * Proficiency of a skill from its total (the sheet prints the total and a
 * checkbox, never the rank). `diff` = total − ability modifier:
 * 0 → none, PB → proficiency, 2 × PB → Expertise. Anything else (Jack of All
 * Trades gives half of PB, magic items…) keeps the total as a manual total.
 */
export function deduceSkill(
  diff: number,
  ticked: boolean,
  pb: number,
): { rank: ProficiencyRank; override: boolean } {
  if (diff === 0) return ticked ? { rank: 1, override: true } : { rank: 0, override: false };
  if (diff === pb) return { rank: 1, override: false };
  if (diff === 2 * pb) return { rank: 2, override: false };
  return { rank: ticked ? 1 : 0, override: true };
}

// ---------------------------------------------------------------------------
// Attacks

function readAttacks(items: Box[], w: Collector): CharacterAttackInput[] {
  const nom = findLabel(items, 'NOM', sizeIs(5, 7));
  const att = findLabel(items, 'ATT', sizeIs(5, 7));
  const dmg = findLabel(items, 'DÉGÂTS/TYPE', sizeIs(5, 7));
  const end = findLabel(items, 'ATTAQUES ET INCANTATIONS');
  if (!nom || !att || !dmg) return [];
  const bottom = end ? end.y - 3 : nom.y + 200;
  const cells = items.filter((b) => b.y > nom.y + 4 && b.y < bottom && b.fontSize <= 6.2 && b.x >= nom.x - 12 && b.x < dmg.x + 75);
  const rows = lines(cells, 3).map((l) => l.y);
  const notesArea = items.filter((b) => b.y > nom.y + 4 && b.y < bottom && b.fontSize > 6.2 && b.x >= nom.x - 25 && b.x < dmg.x + 75);
  const notesText = lines(notesArea)
    .map((l) => l.text)
    .join(' ');

  const attacks: CharacterAttackInput[] = [];
  for (const y of rows) {
    const row = cells.filter((b) => Math.abs(b.y - y) <= 3);
    const nameText = row.filter((b) => b.x < att.x - 10).map((b) => b.str).join(' ').trim();
    if (nameText === '') continue;
    const bonus = toInt(row.filter((b) => b.x >= att.x - 10 && b.x < dmg.x - 8).map((b) => b.str).join('').trim());
    const dmgText = row.filter((b) => b.x >= dmg.x - 10).map((b) => b.str).join(' ').trim();
    const m = /^([\dd+\-−×* ]*\d)\s*(.*)$/i.exec(dmgText);
    if (bonus === null) w.add('attackNoBonus', { name: nameText });
    attacks.push({
      name: nameText,
      attackBonus: bonus,
      damage: m ? m[1].trim() : '',
      damageType: m ? m[2].trim() : dmgText,
      notes: '',
    });
  }
  // Under the table, each attack has a paragraph that starts with "Name." (range, properties).
  const starts = attacks
    .map((a) => ({ a, at: notesText.indexOf(`${a.name}.`) }))
    .filter((e) => e.at !== -1)
    .sort((p, q) => p.at - q.at);
  starts.forEach((e, i) => {
    const from = e.at + e.a.name.length + 1;
    e.a.notes = notesText.slice(from, starts[i + 1]?.at ?? notesText.length).trim();
  });
  return attacks;
}

// ---------------------------------------------------------------------------
// Coins, equipment, proficiencies, features, personality

function readCoins(items: Box[], w: Collector): NonNullable<NewCharacterInput['coins']> {
  const coins: NonNullable<NewCharacterInput['coins']> = {};
  for (const [label, coin] of COIN_LABELS) {
    const b = items.find((i) => i.str.trim() === label && i.x > 200 && i.x < 300 && i.fontSize <= 6.2);
    const text = b ? rightOf(items, b, 4) : null;
    const value = toInt(text);
    if (value !== null && value >= 0) coins[coin] = value;
    else if (text) w.add('coinUnreadable', { coin: label, value: text });
  }
  return coins;
}

function readEquipment(items: Box[]): string {
  const top = findLabel(items, 'ATTAQUES ET INCANTATIONS');
  const bottom = findLabel(items, 'ÉQUIPEMENT');
  if (!top || !bottom) return '';
  const body = items.filter((b) => inRegion(b, { x1: 290, x2: 420, y1: top.y + 3, y2: bottom.y - 3 }) && b.fontSize > 6.2);
  const out: string[] = [];
  for (const l of lines(body)) {
    if (/^Poids de l'équipement/i.test(l.text)) break;
    out.push(l.text);
  }
  return out.join(' ').trim();
}

function readProficiencies(items: Box[]): Partial<Record<ProficiencyKind, string[]>> {
  const bottom = findLabel(items, 'MAÎTRISES ET LANGUES');
  const labels = PROFICIENCY_LABELS.flatMap(([text, kind]) => {
    const b = items.find((i) => i.str.trim() === text && i.x < 100 && i.y > 560 && i.fontSize >= 6.2 && i.fontSize <= 7);
    return b ? [{ b, kind }] : [];
  }).sort((a, c) => a.b.y - c.b.y);
  const out: Partial<Record<ProficiencyKind, string[]>> = {};
  labels.forEach(({ b, kind }, i) => {
    const limit = labels[i + 1]?.b.y ?? (bottom ? bottom.y - 3 : b.y + 80);
    const body = items.filter((o) => o.x < 250 && o.y >= b.y - 1 && o.y < limit - 4 && o.fontSize >= 6.2 && o.fontSize <= 7);
    const text = lines(body)
      .map((l) => l.text)
      .join(' ')
      .replace(new RegExp(`^${b.str.trim()}\\s*`), '');
    out[kind] = text
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter((s) => s !== '');
  });
  return out;
}

function readFeatures(items: Box[]): CharacterFeatureInput[] {
  const top = findLabel(items, 'DÉFAUTS');
  const bottom = findLabel(items, 'CAPACITÉS ET TRAITS');
  if (!top || !bottom) return [];
  const body = items.filter((b) => inRegion(b, { x1: 410, y1: top.y + 6, y2: bottom.y - 3 }) && b.fontSize > 6.2);
  const features: CharacterFeatureInput[] = [];
  let lastY = -100;
  for (const l of lines(body)) {
    if (features.length > 0 && l.y - lastY < 10) {
      features[features.length - 1].name += ` ${l.text}`;
    } else if (l.text !== '') {
      features.push({ name: l.text, source: 'other' });
    }
    lastY = l.y;
  }
  return features;
}

/** The four boxes of the right column, each above its label. */
function readPersonality(items: Box[]): string {
  const sections: [string, string][] = [
    ['TRAITS DE PERSONNALITÉ', 'Traits de personnalité'],
    ['IDÉAUX', 'Idéaux'],
    ['LIENS', 'Liens'],
    ['DÉFAUTS', 'Défauts'],
  ];
  let previous = 120;
  const out: string[] = [];
  for (const [anchor, title] of sections) {
    const label = findLabel(items, anchor);
    if (!label) continue;
    const text = lines(items.filter((b) => inRegion(b, { x1: 410, y1: previous, y2: label.y - 3 }) && b.fontSize > 6.2))
      .map((l) => l.text)
      .join(' ')
      .trim();
    if (text !== '') out.push(`${title} : ${text}`);
    previous = label.y + 2;
  }
  return out.join('\n');
}

// ---------------------------------------------------------------------------
// Page 2

function readPage2(items: Box[]): { appearance: string; backstory: string; notes: string } {
  if (items.length === 0) return { appearance: '', backstory: '', notes: '' };
  const name = findLabel(items, 'NOM DU PERSONNAGE');
  const top = (name?.y ?? 104) + 3;
  const facts: [string, string][] = [
    ['ÂGE', 'Âge'],
    ['TAILLE', 'Taille'],
    ['POIDS', 'Poids'],
    ['YEUX', 'Yeux'],
    ['PEAU', 'Peau'],
    ['CHEVEUX', 'Cheveux'],
  ];
  const appearanceLines: string[] = [];
  for (const [label, title] of facts) {
    const b = findLabel(items, label, (x) => x.fontSize <= 5.6);
    const value = valueAbove(items, b, 14);
    if (value) appearanceLines.push(`${title} : ${value}`);
  }
  const boxText = (label: string, x1: number, x2: number, y1: number): { text: string; y: number } => {
    const b = findLabel(items, label);
    if (!b) return { text: '', y: y1 };
    const text = lines(items.filter((i) => inRegion(i, { x1, x2, y1, y2: b.y - 3 }) && i.fontSize > 6.2))
      .map((l) => l.text)
      .join('\n')
      .trim();
    return { text, y: b.y };
  };
  const appearanceBox = boxText('APPARENCE DU PERSONNAGE', 0, 300, top);
  if (appearanceBox.text) appearanceLines.push(appearanceBox.text);
  const story = boxText('HISTOIRE DU PERSONNAGE', 0, 300, appearanceBox.y + 3);
  const allies = boxText('ALLIÉS ET ORGANISATIONS', 300, 700, top);
  const extra = boxText('CAPACITÉS SUPPLÉMENTAIRES', 300, 700, allies.y + 3);
  const treasure = boxText('TRÉSOR', 300, 700, extra.y + 3);
  const notes = [
    allies.text && `Alliés et organisations : ${allies.text}`,
    extra.text && `Capacités supplémentaires : ${extra.text}`,
    treasure.text && `Trésor : ${treasure.text}`,
  ]
    .filter((s): s is string => !!s)
    .join('\n');
  return { appearance: appearanceLines.join('\n'), backstory: story.text, notes };
}

// ---------------------------------------------------------------------------
// Page 3: spellcasting

interface SpellPage {
  /** Class of the "Classe d'incantation" line, when it is one of the character's. */
  spellClass: SrdClassId | null;
  saveDc: number | null;
  attackBonus: number | null;
  /** Slots by level 1–9, as printed (0 when nothing is printed). */
  slots: number[];
  spells: ImportedSpell[];
}

function readSpellPage(items: Box[], classes: CharacterClassInput[], w: Collector): SpellPage {
  const empty: SpellPage = { spellClass: null, saveDc: null, attackBonus: null, slots: Array(9).fill(0), spells: [] };
  if (items.length === 0) return empty;

  const classLabel = findLabel(items, "CLASSE D'INCANTATION");
  const classText = valueAbove(items, classLabel, 35);
  let spellClass: SrdClassId | null = null;
  if (classText) {
    const id = classFromName(classText.replace(/\s*\(.*\)\s*$/, ''));
    if (id && classes.some((c) => c.classId === id)) spellClass = id;
    else w.add('spellClassUnknown', { name: classText });
  }
  const saveDc = toInt(valueAbove(items, findLabel(items, 'DD DE SAUVEGARDE DES'), 30));
  const attackBonus = toInt(valueAbove(items, findLabel(items, "BONUS D'ATTAQUE"), 30));

  // Level markers: big single digits in three columns, the slot count to the right of the marker.
  const digits = items
    .filter((b) => b.y > 125 && b.fontSize >= 10 && /^\d$/.test(b.str.trim()))
    .sort((a, b) => a.x - b.x);
  const clusters: Box[][] = [];
  for (const d of digits) {
    const last = clusters[clusters.length - 1];
    if (last && d.x - last[last.length - 1].x < 80) last.push(d);
    else clusters.push([d]);
  }
  const columns = clusters.map((cluster) => {
    const rowsY = lines(cluster, 3).map((l) => l.y);
    const markers = rowsY.map((y) => {
      const row = cluster.filter((b) => Math.abs(b.y - y) <= 3).sort((a, b) => a.x - b.x);
      return { level: Number(row[0].str), y, x: row[0].x, count: row[1] ? Number(row[1].str) : 0 };
    });
    return { x: Math.min(...cluster.map((b) => b.x)), markers };
  });
  const slots: number[] = Array(9).fill(0);
  for (const col of columns) for (const m of col.markers) if (m.level >= 1 && m.level <= 9) slots[m.level - 1] = m.count;

  const defaultStatus = (level: number): CharacterSpellStatus =>
    level === 0 || (spellClass !== null && KNOWN_CASTERS.includes(spellClass)) ? 'known' : 'prepared';
  const spells: ImportedSpell[] = [];
  const seen = new Map<string, ImportedSpell>();
  let duplicates = 0;
  const nameBoxes = items
    .filter((b) => b.y > 125 && b.fontSize >= 6.9 && b.fontSize <= 7.6 && !/^\d$/.test(b.str.trim()))
    .sort((a, b) => a.y - b.y);
  for (const b of nameBoxes) {
    const text = b.str.trim();
    if (text === '' || /^\.+$/.test(text)) continue;
    const col = [...columns].reverse().find((c) => c.x <= b.x + 12);
    const marker = col ? [...col.markers].reverse().find((m) => m.y <= b.y + 1) : undefined;
    if (!marker) {
      w.add('spellNoLevel', { name: text });
      continue;
    }
    const key = `${marker.level}:${normalizeText(text)}`;
    const previous = seen.get(key);
    if (previous) {
      // Listed twice (domain spell): it is always prepared.
      previous.status = 'always_prepared';
      duplicates += 1;
      continue;
    }
    const spell: ImportedSpell = { name: text, level: marker.level, status: defaultStatus(marker.level), sourceClass: spellClass };
    seen.set(key, spell);
    spells.push(spell);
  }
  if (duplicates > 0) w.add('spellDuplicate', { count: duplicates });
  // By level, then in sheet order (the stable sort keeps the top-to-bottom order of each level).
  spells.sort((a, b) => a.level - b.level);
  return { spellClass, saveDc, attackBonus, slots, spells };
}

/**
 * Slot maximums that the 2014 tables would not give: the printed count wins. A Warlock sheet prints its Pact Magic slots in the
 * row of their level: they become the Pact Magic override.
 */
function slotOverridesFor(
  classes: CharacterClassInput[],
  printed: number[],
  w: Collector,
): NonNullable<NewCharacterInput['slotOverrides']> {
  const total = classes.reduce((n, c) => n + c.level, 0);
  if (total > MAX_CHARACTER_LEVEL) return { slots: Array(9).fill(null), pact: null };
  const computed = maxSpellSlots(
    classes.map((c) => ({ classId: c.classId, level: c.level })),
    '2014',
  );
  const onlyPact = classes.length > 0 && classes.every((c) => ['pact', 'none'].includes(spellcastingOf(c.classId).progression));
  if (onlyPact && computed.pact) {
    const level = printed.findIndex((n) => n > 0) + 1;
    const count = level > 0 ? printed[level - 1] : 0;
    if (level >= 1 && level <= 5 && (count !== computed.pact.max || level !== computed.pact.slotLevel)) {
      w.add('slotOverride', { level, sheet: count, computed: computed.pact.max });
      return { slots: Array(9).fill(null), pact: { max: count, slotLevel: level as 1 | 2 | 3 | 4 | 5 } };
    }
    return { slots: Array(9).fill(null), pact: null };
  }
  const slots = printed.map((n, i) => {
    const expected = (computed.slots as SlotCounts)[i];
    if (n === expected) return null;
    w.add('slotOverride', { level: i + 1, sheet: n, computed: expected });
    return n;
  });
  return { slots, pact: null };
}
