import { Joiner, type ParseNotes } from '../parseChapter.ts';
import type { PdfLine } from '../pdfLayout.ts';
import { bodyFullWidth, buildNodes, isHeadingRed, layout51, layout52, type DocLayout } from '../origins/flow.ts';
import { escapeRe, withoutLead } from '../origins/docs.ts';
import type { Vocabulary } from '../textUtils.ts';

/** Cuts the Beast stat blocks out of the lines of one PDF. The values are read by `values.ts`. */

export type Lang = 'en' | 'fr';
export type Edition = '2024' | '2014';

export type FieldKey =
  | 'ac'
  | 'hp'
  | 'speed'
  | 'saves'
  | 'skills'
  | 'vulnerabilities'
  | 'resistances'
  | 'immunities'
  | 'conditionImmunities'
  | 'senses'
  | 'languages'
  | 'cr';

export type SectionKey = 'traits' | 'actions' | 'bonusActions' | 'reactions';

export interface RawEntry {
  name: string;
  text: string;
}

export interface RawBeast {
  name: string;
  /** "Large Beast, Unaligned" */
  type: string;
  page: number;
  fields: Partial<Record<FieldKey, string>>;
  /** Text of the ability score table, without its headers. */
  scores: string;
  sections: Record<SectionKey, RawEntry[]>;
}

interface BlockConfig {
  layout: DocLayout;
  labels: [string, FieldKey][];
  titles: Record<string, SectionKey>;
}

const CONFIGS: Record<Edition, Record<Lang, BlockConfig>> = {
  '2024': {
    en: {
      layout: layout52('en'),
      labels: [
        ['AC', 'ac'],
        ['HP', 'hp'],
        ['Speed', 'speed'],
        ['Skills', 'skills'],
        ['Vulnerabilities', 'vulnerabilities'],
        ['Resistances', 'resistances'],
        ['Immunities', 'immunities'],
        ['Senses', 'senses'],
        ['Languages', 'languages'],
        ['CR', 'cr'],
      ],
      titles: { Traits: 'traits', Actions: 'actions', 'Bonus Actions': 'bonusActions', Reactions: 'reactions' },
    },
    fr: {
      layout: layout52('fr'),
      labels: [
        ['CA', 'ac'],
        ['Pv', 'hp'],
        ['Vitesse', 'speed'],
        ['Compétences', 'skills'],
        ['Vulnérabilités', 'vulnerabilities'],
        ['Résistances', 'resistances'],
        ['Immunités', 'immunities'],
        ['Sens', 'senses'],
        ['Langues', 'languages'],
        ['FP', 'cr'],
      ],
      titles: { Traits: 'traits', Actions: 'actions', 'Actions Bonus': 'bonusActions', Réactions: 'reactions' },
    },
  },
  '2014': {
    en: {
      layout: layout51('en'),
      labels: [
        ['Armor Class', 'ac'],
        ['Hit Points', 'hp'],
        ['Speed', 'speed'],
        ['Saving Throws', 'saves'],
        ['Skills', 'skills'],
        ['Damage Vulnerabilities', 'vulnerabilities'],
        ['Damage Resistances', 'resistances'],
        ['Damage Immunities', 'immunities'],
        ['Condition Immunities', 'conditionImmunities'],
        ['Senses', 'senses'],
        ['Languages', 'languages'],
        ['Challenge', 'cr'],
      ],
      titles: { Actions: 'actions', Reactions: 'reactions' },
    },
    fr: {
      layout: layout51('fr'),
      labels: [
        ['Classe d’armure', 'ac'],
        ['Points de vie', 'hp'],
        ['Vitesse', 'speed'],
        ['Jets de sauvegarde', 'saves'],
        ['Compétences', 'skills'],
        ['Vulnérabilités aux dégâts', 'vulnerabilities'],
        ['Résistances aux dégâts', 'resistances'],
        ['Immunités aux dégâts', 'immunities'],
        ['Immunités (états)', 'conditionImmunities'],
        ['Sens', 'senses'],
        ['Langues', 'languages'],
        ['Facteur de puissance', 'cr'],
      ],
      titles: { Actions: 'actions', Réactions: 'reactions' },
    },
  },
};

/** The type line under a creature's name, Beasts and swarms of Beasts only. */
export const BEAST_TYPE =
  /^(?:(?:Tiny|Small|Medium|Large|Huge|Gargantuan) (?:swarm of Tiny )?beasts?\b|Bête (?:\(Dinosaure\) )?de taille |Nuée de taille \S+ de Bêtes )/i;

const isRed = (l: PdfLine): boolean => isHeadingRed(l.font.color);
/** Start of the bestiary: the spells and the magic items before it have stat blocks too, which are not creatures. */
const isBestiary = (l: PdfLine): boolean => isRed(l) && l.font.size >= 27 && /^(Monsters|Monstres)\b/.test(l.text);

export function readBeasts(
  lines: readonly PdfLine[],
  edition: Edition,
  lang: Lang,
  vocab: Vocabulary,
  notes: ParseNotes,
  fail: (message: string) => void,
): RawBeast[] {
  const config = CONFIGS[edition][lang];
  const where = `SRD ${edition} ${lang}`;
  const fullWidth = bodyFullWidth(lines, config.layout);
  const start = lines.findIndex(isBestiary);
  if (start < 0) fail(`${where}: bestiary chapter not found`);

  /** A heading that is not a section title of the block, or the title of a sidebar (SRD 5.1 "Variant: ..."). */
  const endsBlock = (l: PdfLine) =>
    !(l.text in config.titles) && ((isRed(l) && l.font.size >= 18) || (edition === '2014' && config.layout.isCaption(l)));

  const beasts: RawBeast[] = [];
  for (let i = Math.max(1, start); i < lines.length; i += 1) {
    if (!lines[i].italic || !BEAST_TYPE.test(lines[i].text)) continue;
    const heading = lines[i - 1];
    if (!isRed(heading)) {
      fail(`${where} p.${heading.page}: no name above "${lines[i].text}"`);
      continue;
    }
    let end = i + 1;
    while (end < lines.length && !endsBlock(lines[end])) end += 1;
    const block = readBlock(
      lines.slice(i + 1, end),
      config,
      vocab,
      notes,
      fullWidth,
      (m) => fail(`${where} ${heading.text}: ${m}`),
      edition === '2014' ? (opening) => notes.warnings.push(`${where} ${heading.text}: description cut at "${opening}"`) : null,
    );
    beasts.push({ name: heading.text, type: lines[i].text, page: lines[i].page, ...block });
    i = end - 1;
  }
  return beasts;
}

/**
 * SRD 5.1 prints the description of the creature under its stat block, in the same type: it would end up in the last
 * entry. It is set apart by a blank line, or starts a column after a finished sentence; a second paragraph of the entry
 * itself is indented. Returns where it starts, and reports each cut for review.
 */
export function loreStart(lines: readonly PdfLine[], colLeft: DocLayout['colLeft']): number {
  let last = lines.length - 1;
  while (last > 0 && !lines[last].items[0].boldLead?.endsWith('.')) last -= 1;
  for (let i = last + 1; i < lines.length; i += 1) {
    const line = lines[i];
    const prev = lines[i - 1];
    if (line.left - colLeft[line.column] >= 8 || /^\s{2,}/.test(line.items[0].text)) continue;
    const sameColumn = line.page === prev.page && line.column === prev.column;
    if (sameColumn ? line.top - prev.top > 30 : /[.!?»”)]$/.test(prev.text)) return i;
  }
  return lines.length;
}

/**
 * A run-in heading is sometimes bold without its dot, or only up to its recharge ("Gore" then "."): the dot is what
 * `buildNodes` looks for.
 */
export function completeLead(line: PdfLine): PdfLine {
  const [first, ...rest] = line.items;
  const lead = first.boldLead;
  if (!first.italic || lead === null || /[.:]/.test(lead)) return line;
  const full = /^[^.:]{2,60}\./.exec(line.text)?.[0];
  if (!full?.startsWith(lead)) return line;
  return { ...line, items: [{ ...first, boldLead: full }, ...rest] };
}

const SCORES_51 = /^(\d{1,2} \([+−–-]?\d+\) ?)+$/;

function readBlock(
  lines: readonly PdfLine[],
  config: BlockConfig,
  vocab: Vocabulary,
  notes: ParseNotes,
  fullWidth: number,
  fail: (message: string) => void,
  /** SRD 5.1 only: told where the description of the creature was cut off. */
  lore: ((opening: string) => void) | null,
): Pick<RawBeast, 'fields' | 'scores' | 'sections'> {
  const joiner = new Joiner(vocab, notes, () => config.layout.name);
  const parts: Partial<Record<FieldKey, string[]>> = {};
  const scores: string[] = [];
  const body: Record<SectionKey, PdfLine[]> = { traits: [], actions: [], bonusActions: [], reactions: [] };
  let section: SectionKey | null = null;
  let field: FieldKey | null = null;

  for (const line of lines.map(completeLead)) {
    if (line.font.size >= 16 && line.text in config.titles) {
      section = config.titles[line.text];
      continue;
    }
    if (section !== null) {
      body[section].push(line);
      continue;
    }
    // The ability table: small capitals and "MOD SAVE" headers (5.2.1), a header row and a row of numbers (5.1).
    if (line.font.size <= 10 && !line.bold) continue;
    if (/SC700/.test(line.font.family) || SCORES_51.test(line.text)) {
      scores.push(line.text);
      continue;
    }
    if (/^(STR|FOR) ?DEX/.test(line.text)) continue;
    // The English SRD 5.1 loses a space here and there ("DamageResistances").
    const label = line.bold
      ? config.labels.map(([name, key]) => ({ key, found: new RegExp(`^${escapeRe(name).replace(/ /g, ' ?')}(?= |$)`).exec(line.text) })).find((l) => l.found)
      : undefined;
    if (label?.found) {
      field = label.key;
      parts[field] = [line.text.slice(label.found[0].length).trim()];
    } else if (parts.cr && line.bold) {
      // SRD 5.1 has no "Traits" title: the first run-in heading after the challenge rating starts them.
      section = 'traits';
      body.traits.push(line);
    } else if (field && !line.bold) parts[field]?.push(line.text);
    else fail(`unknown line in the header: "${line.text}"`);
  }

  if (lore) {
    // The description follows the last entry of the block, whichever section it is in.
    const key = (Object.keys(body) as SectionKey[]).reverse().find((k) => body[k].length > 0);
    if (key) {
      const cut = loreStart(body[key], config.layout.colLeft);
      if (cut < body[key].length) lore(body[key][cut].text);
      body[key] = body[key].slice(0, cut);
    }
  }

  const sections = {} as Record<SectionKey, RawEntry[]>;
  for (const key of Object.keys(body) as SectionKey[]) {
    const entries: RawEntry[] = [];
    for (const node of buildNodes(body[key], { layout: config.layout, vocab, notes, fullWidth })) {
      if (node.kind !== 'p') fail(`unexpected ${node.kind} in ${key}`);
      else if (node.lead !== null) entries.push({ name: node.lead, text: withoutLead(node) });
      else if (entries.length > 0) entries[entries.length - 1].text += `\n${node.text}`;
      else fail(`${key} starts without a name: "${node.text.slice(0, 40)}"`);
    }
    sections[key] = entries;
  }

  const fields: Partial<Record<FieldKey, string>> = {};
  for (const [key, value] of Object.entries(parts)) fields[key as FieldKey] = joiner.join(value.filter((v) => v !== ''));
  return { fields, scores: scores.join(' '), sections };
}
