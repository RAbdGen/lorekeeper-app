import type { LocalizedText } from '../../../src/data/origins.ts';
import type { SrdClassId } from '../../../src/rules/classes.ts';

/**
 * What ties the English and French SRD 5.1 together. Features are printed in
 * the same order in both PDFs and need no table; options are alphabetical in
 * each language and are matched by name, reviewed by hand. The build fails on
 * a heading without an entry and on an entry without a heading.
 */

/** English then French name. */
export type Pair = readonly [string, string];

export interface ColumnDef {
  id: string;
  kind: 'count' | 'bonus' | 'die' | 'dice' | 'feet';
  name: LocalizedText;
}

const column = (id: string, kind: ColumnDef['kind'], en: string, fr: string): ColumnDef => ({ id, kind, name: { en, fr } });

const SPELLS_KNOWN = column('spells-known', 'count', 'Spells Known', 'Sorts connus');

export interface ClassDef {
  id: SrdClassId;
  en: string;
  /** Chapter title of the French PDF. */
  fr: string;
  /** Title of the features table ("Le barbare"). */
  frTable: string;
  /** Columns of the features table printed before the features, then after them. */
  lead: string[];
  trail: string[];
  /** Which table prints the number of cantrips, after the columns above: it is not the same in both PDFs. */
  cantrips: Record<'en' | 'fr', 'features' | 'spells'> | null;
  /** Cells of the second table (one row per level, no level column): `slots` stands for the slot counts. */
  spellTable: string[] | null;
  columns: ColumnDef[];
}

const def = (d: Pick<ClassDef, 'id' | 'en' | 'fr' | 'frTable'> & Partial<ClassDef>): ClassDef => ({ lead: [], trail: [], cantrips: null, spellTable: null, columns: [], ...d });

const FEATURES = { en: 'features', fr: 'features' } as const;
const SPELLS = { en: 'spells', fr: 'spells' } as const;

export const CLASSES: ClassDef[] = [
  def({
    id: 'barbarian', en: 'Barbarian', fr: 'Barbare', frTable: 'Le barbare',
    trail: ['rages', 'rage-damage'],
    columns: [column('rages', 'count', 'Rages', 'Rages'), column('rage-damage', 'bonus', 'Rage Damage', 'Dégâts de rage')],
  }),
  def({ id: 'bard', en: 'Bard', fr: 'Barde', frTable: 'Le barde', cantrips: { en: 'features', fr: 'spells' }, spellTable: ['spells-known', 'slots'], columns: [SPELLS_KNOWN] }),
  def({ id: 'cleric', en: 'Cleric', fr: 'Clerc', frTable: 'Le clerc', cantrips: SPELLS, spellTable: ['slots'] }),
  def({ id: 'druid', en: 'Druid', fr: 'Druide', frTable: 'Le druide', cantrips: SPELLS, spellTable: ['slots'] }),
  def({ id: 'fighter', en: 'Fighter', fr: 'Guerrier', frTable: 'Le guerrier' }),
  def({
    id: 'monk', en: 'Monk', fr: 'Moine', frTable: 'Le moine',
    lead: ['martial-arts', 'ki-points', 'unarmored-movement'],
    columns: [
      column('martial-arts', 'dice', 'Martial Arts', 'Arts martiaux'),
      column('ki-points', 'count', 'Ki Points', 'Points de ki'),
      column('unarmored-movement', 'feet', 'Unarmored Movement', 'Déplacement sans armure'),
    ],
  }),
  def({ id: 'paladin', en: 'Paladin', fr: 'Paladin', frTable: 'Le paladin', spellTable: ['slots'] }),
  def({ id: 'ranger', en: 'Ranger', fr: 'Rôdeur', frTable: 'Le rôdeur', spellTable: ['spells-known', 'slots'], columns: [SPELLS_KNOWN] }),
  def({ id: 'rogue', en: 'Rogue', fr: 'Roublard', frTable: 'Le roublard', lead: ['sneak-attack'], columns: [column('sneak-attack', 'dice', 'Sneak Attack', 'Attaque sournoise')] }),
  def({
    id: 'sorcerer', en: 'Sorcerer', fr: 'Ensorceleur', frTable: 'L’ensorceleur',
    lead: ['sorcery-points'], cantrips: { en: 'features', fr: 'spells' }, spellTable: ['spells-known', 'slots'],
    columns: [column('sorcery-points', 'count', 'Sorcery Points', 'Points de sorcellerie'), SPELLS_KNOWN],
  }),
  def({
    id: 'warlock', en: 'Warlock', fr: 'Occultiste', frTable: 'L’occultiste',
    cantrips: { en: 'spells', fr: 'features' },
    spellTable: ['spells-known', 'pact-slots', 'pact-level', 'invocations-known'],
    columns: [SPELLS_KNOWN, column('invocations-known', 'count', 'Invocations Known', 'Manifestations connues')],
  }),
  def({ id: 'wizard', en: 'Wizard', fr: 'Magicien', frTable: 'Le magicien', cantrips: FEATURES, spellTable: ['slots'] }),
];

/**
 * What the features tables print where it differs from the heading of the
 * feature: table name -> headings, note added to the table cell.
 */
export const TABLE_ALIASES: Record<'en' | 'fr', Record<string, { headings: string[]; improvement?: true }>> = {
  en: {
    'Relentless': { headings: ['Relentless Rage'] },
    'Signature Spell': { headings: ['Signature Spells'] },
    'Wild Shape improvement': { headings: ['Wild Shape'], improvement: true },
    'Divine Intervention improvement': { headings: ['Divine Intervention'], improvement: true },
    'Unarmored Movement improvement': { headings: ['Unarmored Movement'], improvement: true },
    'Aura improvements': { headings: ['Aura of Protection', 'Aura of Courage'], improvement: true },
    'Favored Enemy and Natural Explorer improvements': { headings: ['Favored Enemy', 'Natural Explorer'], improvement: true },
    'Favored Enemy improvement': { headings: ['Favored Enemy'], improvement: true },
    'Natural Explorer improvement': { headings: ['Natural Explorer'], improvement: true },
  },
  fr: {
    'Forme sauvage améliorée': { headings: ['Forme sauvage'], improvement: true },
    'Intervention divine supérieure': { headings: ['Intervention divine'], improvement: true },
    'Ki': { headings: ['Le ki'] },
    'Déplacement sans armure amélioré': { headings: ['Déplacement sans armure'], improvement: true },
    'Auras améliorées': { headings: ['Aura de protection', 'Aura de courage'], improvement: true },
    'Amélioration d’Ennemi juré et d’Explorateur-né': { headings: ['Ennemi juré', 'Explorateur-né'], improvement: true },
    'Amélioration d’Ennemi juré': { headings: ['Ennemi juré'], improvement: true },
    'Amélioration d’Explorateur-né': { headings: ['Explorateur-né'], improvement: true },
  },
};

/**
 * French names shown instead of the printed one, by "class/feature": the French 5.1 PDF already uses the 2024 name,
 * while the French 2014 books and sheets say "Restauration arcanique".
 */
export const FRENCH_NAMES: Record<string, { printed: string; shown: string }> = {
  'wizard/arcane-recovery': { printed: 'Restauration magique', shown: 'Restauration arcanique' },
};

/** A table cell that stands for "a feature of your subclass". */
export const SUBCLASS_CELLS: Record<SrdClassId, { en: string; fr: string }> = {
  barbarian: { en: 'Path feature', fr: 'Aptitude de voie' },
  bard: { en: 'Bard College feature', fr: 'Aptitude de collège bardique' },
  cleric: { en: 'Divine Domain feature', fr: 'Aptitude de domaine divin' },
  druid: { en: 'Druid Circle feature', fr: 'Aptitude de cercle druidique' },
  fighter: { en: 'Martial Archetype feature', fr: 'Aptitude d’archétype martial' },
  monk: { en: 'Monastic Tradition feature', fr: 'Aptitude de tradition monastique' },
  paladin: { en: 'Sacred Oath feature', fr: 'Aptitude de serment sacré' },
  ranger: { en: 'Ranger Archetype feature', fr: 'Aptitude d’archétype de rôdeur' },
  rogue: { en: 'Roguish Archetype feature', fr: 'Aptitude d’archétype de roublard' },
  sorcerer: { en: 'Sorcerous Origin feature', fr: 'Aptitude d’origine magique' },
  warlock: { en: 'Otherworldly Patron feature', fr: 'Aptitude de protecteur d’outre-monde' },
  wizard: { en: 'Arcane Tradition feature', fr: 'Aptitude de Tradition arcanique' },
};

/** Features whose level-4 headings are the options to pick from. */
export const FEATURE_OPTIONS: Record<string, Pair[]> = {
  'fighter/fighting-style': [
    ['Archery', 'Archerie'],
    ['Defense', 'Défense'],
    ['Dueling', 'Duel'],
    ['Great Weapon Fighting', 'Armes à deux mains'],
    ['Protection', 'Protection'],
    ['Two-Weapon Fighting', 'Combat à deux armes'],
  ],
  'paladin/fighting-style': [
    ['Defense', 'Défense'],
    ['Dueling', 'Duel'],
    ['Great Weapon Fighting', 'Armes à deux mains'],
    ['Protection', 'Protection'],
  ],
  'ranger/fighting-style': [
    ['Archery', 'Archerie'],
    ['Defense', 'Défense'],
    ['Dueling', 'Duel'],
    ['Two-Weapon Fighting', 'Combat à deux armes'],
  ],
  'warlock/pact-boon': [
    ['Pact of the Chain', 'Pacte de la chaîne'],
    ['Pact of the Blade', 'Pacte de la lame'],
    ['Pact of the Tome', 'Pacte du grimoire'],
  ],
};

export const METAMAGIC: Pair[] = [
  ['Careful Spell', 'Sort prévenant'],
  ['Distant Spell', 'Sort ample'],
  ['Empowered Spell', 'Sort renforcé'],
  ['Extended Spell', 'Sort étendu'],
  ['Heightened Spell', 'Sort intensifié'],
  ['Quickened Spell', 'Sort accéléré'],
  ['Subtle Spell', 'Sort subtil'],
  ['Twinned Spell', 'Sort jumeau'],
];

export const INVOCATIONS: Pair[] = [
  ['Agonizing Blast', 'Décharge déchirante'],
  ['Armor of Shadows', 'Armure d’ombres'],
  ['Ascendant Step', 'Pas aérien'],
  ['Beast Speech', 'Langage animal'],
  ['Beguiling Influence', 'Présence captivante'],
  ['Bewitching Whispers', 'Murmures impérieux'],
  ['Book of Ancient Secrets', 'Livre des secrets anciens'],
  ['Chains of Carceri', 'Chaînes des Carcères'],
  ['Devil’s Sight', 'Vision du diable'],
  ['Dreadful Word', 'Mot d’effroi'],
  ['Eldritch Sight', 'Vision occulte'],
  ['Eldritch Spear', 'Lance occulte'],
  ['Eyes of the Rune Keeper', 'Œil du gardien des runes'],
  ['Fiendish Vigor', 'Vigueur fiélonne'],
  ['Gaze of Two Minds', 'Perception transférée'],
  ['Lifedrinker', 'Buveuse de vie'],
  ['Mask of Many Faces', 'Mille visages'],
  ['Master of Myriad Forms', 'Maître des formes'],
  ['Minions of Chaos', 'Sbires du chaos'],
  ['Mire the Mind', 'Avachissement'],
  ['Misty Visions', 'Visions embrumées'],
  ['One with Shadows', 'Maître des ombres'],
  ['Otherworldly Leap', 'Saut d’outre-monde'],
  ['Repelling Blast', 'Décharge répulsive'],
  ['Sculptor of Flesh', 'Sculpteur de chair'],
  ['Sign of Ill Omen', 'Sombre présage'],
  ['Thief of Five Fates', 'Voleur des cinq destinées'],
  ['Thirsting Blade', 'Lame assoiffée'],
  ['Visions of Distant Realms', 'Royaumes lointains'],
  ['Voice of the Chain Master', 'Voix du maître des chaînes'],
  ['Whispers of the Grave', 'Murmures de la tombe'],
  ['Witch Sight', 'Vision sorcière'],
];

/**
 * Where the geometry of the page misleads the reader, checked on the printed page. Each one must be met exactly
 * once: two table headers wrapped inside a cell, and a paragraph whose first-line indent is that of the list
 * item above it.
 */
export const TEXT_FIXES: { lang: 'en' | 'fr'; from: string; to: string; page: number }[] = [
  { lang: 'fr', from: '| Niveau | FP | max. | Limites | Exemple', to: '| Niveau | FP max. | Limites | Exemple', page: 21 },
  { lang: 'fr', from: '| Niveau d’emplacement | Coût en de sorcellerie | points', to: '| Niveau d’emplacement | Coût en points de sorcellerie', page: 27 },
  { lang: 'en', from: 'passed through the area. You choose additional', to: 'passed through the area.\nYou choose additional', page: 36 },
];

export const NONE = { en: 'None', fr: 'aucun' } as const;
