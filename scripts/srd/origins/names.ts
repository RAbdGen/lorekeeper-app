import type { Ability } from '../../../src/rules/abilities.ts';
import type { SrdClassId } from '../../../src/rules/classes.ts';
import type { SkillId } from '../../../src/rules/skills.ts';

/**
 * Names that tie the English and French PDFs together. The French SRD 5.2.1
 * lists species, traits and feats in French alphabetical order, so the order
 * of the sections cannot match them: each French name is looked up here, and
 * the build fails when a section of the PDF has no entry (or an entry has no
 * section). Reviewed by hand against the PDFs.
 */

export const slug = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const ABILITY_EN: Record<string, Ability> = {
  strength: 'strength',
  dexterity: 'dexterity',
  constitution: 'constitution',
  intelligence: 'intelligence',
  wisdom: 'wisdom',
  charisma: 'charisma',
};
export const ABILITY_FR: Record<string, Ability> = {
  force: 'strength',
  dextérité: 'dexterity',
  constitution: 'constitution',
  intelligence: 'intelligence',
  sagesse: 'wisdom',
  charisme: 'charisma',
};

export const SKILL_EN: Record<string, SkillId> = {
  acrobatics: 'acrobatics',
  'animal handling': 'animal-handling',
  arcana: 'arcana',
  athletics: 'athletics',
  deception: 'deception',
  history: 'history',
  insight: 'insight',
  intimidation: 'intimidation',
  investigation: 'investigation',
  medicine: 'medicine',
  nature: 'nature',
  perception: 'perception',
  performance: 'performance',
  persuasion: 'persuasion',
  religion: 'religion',
  'sleight of hand': 'sleight-of-hand',
  stealth: 'stealth',
  survival: 'survival',
};
export const SKILL_FR: Record<string, SkillId> = {
  acrobaties: 'acrobatics',
  arcanes: 'arcana',
  athlétisme: 'athletics',
  discrétion: 'stealth',
  dressage: 'animal-handling',
  escamotage: 'sleight-of-hand',
  histoire: 'history',
  intimidation: 'intimidation',
  intuition: 'insight',
  investigation: 'investigation',
  médecine: 'medicine',
  nature: 'nature',
  perception: 'perception',
  persuasion: 'persuasion',
  religion: 'religion',
  représentation: 'performance',
  survie: 'survival',
  tromperie: 'deception',
};

/** French class names as used in the headings of the SRD 5.2.1 and 5.1. */
export const CLASS_FR: Record<string, SrdClassId> = {
  barbare: 'barbarian',
  barde: 'bard',
  clerc: 'cleric',
  druide: 'druid',
  ensorceleur: 'sorcerer',
  guerrier: 'fighter',
  magicien: 'wizard',
  moine: 'monk',
  occultiste: 'warlock',
  paladin: 'paladin',
  rôdeur: 'ranger',
  roublard: 'rogue',
};
export const CLASS_EN: Record<string, SrdClassId> = {
  barbarian: 'barbarian',
  bard: 'bard',
  cleric: 'cleric',
  druid: 'druid',
  fighter: 'fighter',
  monk: 'monk',
  paladin: 'paladin',
  ranger: 'ranger',
  rogue: 'rogue',
  sorcerer: 'sorcerer',
  warlock: 'warlock',
  wizard: 'wizard',
};

export const DAMAGE_FR: Record<string, string> = {
  acide: 'acid',
  feu: 'fire',
  froid: 'cold',
  foudre: 'lightning',
  poison: 'poison',
};
export const DAMAGE_EN = ['acid', 'cold', 'fire', 'lightning', 'poison'];

/** Dragon colours of the draconic ancestry tables (SRD 5.2.1 and 5.1): French name of each English one. */
export const DRAGON_FR: Record<string, string> = {
  Black: 'Noir',
  Blue: 'Bleu',
  Brass: 'Airain',
  Bronze: 'Bronze',
  Copper: 'Cuivre',
  Gold: 'Or',
  Green: 'Vert',
  Red: 'Rouge',
  Silver: 'Argent',
  White: 'Blanc',
};

// ---------------------------------------------------------------------------
// Species (SRD 5.2.1)
// ---------------------------------------------------------------------------

export interface SpeciesName {
  id: string;
  en: string;
  fr: string;
}

export const SPECIES_52: SpeciesName[] = [
  { id: 'dragonborn', en: 'Dragonborn', fr: 'Drakéide' },
  { id: 'dwarf', en: 'Dwarf', fr: 'Nain' },
  { id: 'elf', en: 'Elf', fr: 'Elfe' },
  { id: 'gnome', en: 'Gnome', fr: 'Gnome' },
  { id: 'goliath', en: 'Goliath', fr: 'Goliath' },
  { id: 'halfling', en: 'Halfling', fr: 'Halfelin' },
  { id: 'human', en: 'Human', fr: 'Humain' },
  { id: 'orc', en: 'Orc', fr: 'Orc' },
  { id: 'tiefling', en: 'Tiefling', fr: 'Tieffelin' },
];

/** English trait name -> French trait name, per species (2024). */
export const TRAITS_52: Record<string, Record<string, string>> = {
  dragonborn: {
    'Draconic Ancestry': 'Ascendance draconique',
    'Breath Weapon': 'Souffle',
    'Damage Resistance': 'Résistance aux dégâts',
    Darkvision: 'Vision dans le noir',
    'Draconic Flight': 'Vol draconique',
  },
  dwarf: {
    Darkvision: 'Vision dans le noir',
    'Dwarven Resilience': 'Résistance naine',
    'Dwarven Toughness': 'Ténacité naine',
    Stonecunning: 'Connaissance de la pierre',
  },
  elf: {
    Darkvision: 'Vision dans le noir',
    'Elven Lineage': 'Lignage elfique',
    'Fey Ancestry': 'Ascendance féerique',
    'Keen Senses': 'Sens aiguisés',
    Trance: 'Transe',
  },
  gnome: {
    Darkvision: 'Vision dans le noir',
    'Gnomish Cunning': 'Ruse gnome',
    'Gnomish Lineage': 'Lignage gnome',
  },
  goliath: {
    'Giant Ancestry': 'Ascendance gigante',
    'Large Form': 'Forme de géant',
    'Powerful Build': 'Forte carrure',
  },
  halfling: {
    Brave: 'Brave',
    'Halfling Nimbleness': 'Agilité halfeline',
    Luck: 'Chance',
    'Naturally Stealthy': 'Discrétion naturelle',
  },
  human: {
    Resourceful: 'Ingénieux',
    Skillful: 'Compétent',
    Versatile: 'Polyvalent',
  },
  orc: {
    'Adrenaline Rush': 'Poussée d’adrénaline',
    Darkvision: 'Vision dans le noir',
    'Relentless Endurance': 'Acharnement',
  },
  tiefling: {
    Darkvision: 'Vision dans le noir',
    'Fiendish Legacy': 'Héritage fiélon',
    'Otherworldly Presence': 'Présence d’outre-monde',
  },
};

/** A choice listed inside a species. `fr` is the French label as printed (lower case for the giants). */
export interface OptionName {
  id: string;
  en: string;
  fr: string;
}

export interface SpeciesOptionsDef {
  /** English name of the trait that introduces the choice. */
  trait: string;
  kind: 'lineage' | 'legacy' | 'ancestry';
  /** Where the options are read from. */
  source: 'wide-table' | 'run-in' | 'dragon-table';
  options: OptionName[];
}

export const OPTIONS_52: Record<string, SpeciesOptionsDef> = {
  dragonborn: {
    trait: 'Draconic Ancestry',
    kind: 'ancestry',
    source: 'dragon-table',
    options: Object.entries(DRAGON_FR).map(([en, fr]) => ({ id: slug(`${en} dragon`), en, fr })),
  },
  elf: {
    trait: 'Elven Lineage',
    kind: 'lineage',
    source: 'wide-table',
    options: [
      { id: 'drow', en: 'Drow', fr: 'Drow' },
      { id: 'high-elf', en: 'High Elf', fr: 'Haut-elfe' },
      { id: 'wood-elf', en: 'Wood Elf', fr: 'Elfe sylvestre' },
    ],
  },
  gnome: {
    trait: 'Gnomish Lineage',
    kind: 'lineage',
    source: 'run-in',
    options: [
      { id: 'forest-gnome', en: 'Forest Gnome', fr: 'Gnome des forêts' },
      { id: 'rock-gnome', en: 'Rock Gnome', fr: 'Gnome des roches' },
    ],
  },
  goliath: {
    trait: 'Giant Ancestry',
    kind: 'ancestry',
    source: 'run-in',
    // The run-in headings are "Cloud’s Jaunt (Cloud Giant)": the name of the choice is the giant, in brackets.
    options: [
      { id: 'cloud-giant', en: 'Cloud Giant', fr: 'géants des nuages' },
      { id: 'fire-giant', en: 'Fire Giant', fr: 'géants du feu' },
      { id: 'frost-giant', en: 'Frost Giant', fr: 'géants du givre' },
      { id: 'hill-giant', en: 'Hill Giant', fr: 'géants des collines' },
      { id: 'stone-giant', en: 'Stone Giant', fr: 'géants des pierres' },
      { id: 'storm-giant', en: 'Storm Giant', fr: 'géants des tempêtes' },
    ],
  },
  tiefling: {
    trait: 'Fiendish Legacy',
    kind: 'legacy',
    source: 'wide-table',
    options: [
      { id: 'abyssal', en: 'Abyssal', fr: 'Abyssal' },
      { id: 'chthonic', en: 'Chthonic', fr: 'Chtonien' },
      { id: 'infernal', en: 'Infernal', fr: 'Infernal' },
    ],
  },
};

/** Spells granted by a species option or a species, as (English spell name, character level). Checked against both texts. */
export const OPTION_SPELLS_52: Record<string, [string, number][]> = {
  'elf/drow': [['Dancing Lights', 1], ['Faerie Fire', 3], ['Darkness', 5]],
  'elf/high-elf': [['Prestidigitation', 1], ['Detect Magic', 3], ['Misty Step', 5]],
  'elf/wood-elf': [['Druidcraft', 1], ['Longstrider', 3], ['Pass without Trace', 5]],
  'gnome/forest-gnome': [['Minor Illusion', 1], ['Speak with Animals', 1]],
  'gnome/rock-gnome': [['Mending', 1], ['Prestidigitation', 1]],
  'tiefling/abyssal': [['Poison Spray', 1], ['Ray of Sickness', 3], ['Hold Person', 5]],
  'tiefling/chthonic': [['Chill Touch', 1], ['False Life', 3], ['Ray of Enfeeblement', 5]],
  'tiefling/infernal': [['Fire Bolt', 1], ['Hellish Rebuke', 3], ['Darkness', 5]],
};
export const SPECIES_SPELLS_52: Record<string, [string, number][]> = {
  tiefling: [['Thaumaturgy', 1]],
};

// ---------------------------------------------------------------------------
// Races (SRD 5.1)
// ---------------------------------------------------------------------------

export interface RaceName extends SpeciesName {
  /** Subrace of the SRD 5.1 (one per race at most). */
  sub?: OptionName;
}

/** In the order of the English PDF. */
export const RACES_51: RaceName[] = [
  { id: 'dwarf', en: 'Dwarf', fr: 'Nain', sub: { id: 'hill-dwarf', en: 'Hill Dwarf', fr: 'Nain des collines' } },
  { id: 'elf', en: 'Elf', fr: 'Elfe', sub: { id: 'high-elf', en: 'High Elf', fr: 'Haut-elfe' } },
  { id: 'halfling', en: 'Halfling', fr: 'Halfelin', sub: { id: 'lightfoot', en: 'Lightfoot', fr: 'Pied-léger' } },
  { id: 'human', en: 'Human', fr: 'Humain' },
  { id: 'dragonborn', en: 'Dragonborn', fr: 'Drakéide' },
  { id: 'gnome', en: 'Gnome', fr: 'Gnome', sub: { id: 'rock-gnome', en: 'Rock Gnome', fr: 'Gnome des roches' } },
  { id: 'half-elf', en: 'Half-Elf', fr: 'Demi-elfe' },
  { id: 'half-orc', en: 'Half-Orc', fr: 'Demi-orc' },
  { id: 'tiefling', en: 'Tiefling', fr: 'Tieffelin' },
];

/** English trait name -> accepted French names (SRD 5.1), shared by all races. The first one is the correct spelling. */
export const TRAITS_51: Record<string, string[]> = {
  'Ability Score Increase': ['Augmentation de caractéristique'],
  Age: ['Âge'],
  Alignment: ['Alignement'],
  Size: ['Catégorie de taille'],
  Speed: ['Vitesse'],
  Languages: ['Langues'],
  Darkvision: ['Vision dans le noir', 'Vision ans le noir'],
  'Dwarven Resilience': ['Résistance naine'],
  'Dwarven Combat Training': ['Entraînement martial nain'],
  'Tool Proficiency': ['Maîtrise d’outils'],
  Stonecunning: ['Connaissance de la pierre'],
  'Dwarven Toughness': ['Ténacité naine'],
  'Keen Senses': ['Sens aiguisés'],
  'Fey Ancestry': ['Ascendance féerique'],
  Trance: ['Transe'],
  'Elf Weapon Training': ['Entraînement martial elfique'],
  Cantrip: ['Sort mineur'],
  'Extra Language': ['Langue supplémentaire'],
  Lucky: ['Chanceux'],
  Brave: ['Brave'],
  'Halfling Nimbleness': ['Agilité halfeline'],
  'Naturally Stealthy': ['Discrétion naturelle'],
  'Draconic Ancestry': ['Ascendance draconique'],
  'Breath Weapon': ['Souffle'],
  'Damage Resistance': ['Résistance aux dégâts'],
  'Gnome Cunning': ['Ruse gnome'],
  'Artificer’s Lore': ['Connaissances en ingénierie'],
  Tinker: ['Bricoleur'],
  'Skill Versatility': ['Polyvalence'],
  Menacing: ['Menaçant'],
  'Relentless Endurance': ['Acharnement'],
  'Savage Attacks': ['Sauvagerie'],
  'Hellish Resistance': ['Résistance infernale'],
  'Infernal Legacy': ['Ascendance infernale'],
};

/** Spells of the SRD 5.1 races: (English name, character level). Checked against both texts. */
export const RACE_SPELLS_51: Record<string, [string, number][]> = {
  tiefling: [['Thaumaturgy', 1], ['Hellish Rebuke', 3], ['Darkness', 5]],
};

/** Level-4 headings of the PDFs that are the title of a table (or the continuation of the feature around it), not a section. */
export const CAPTION_HEADINGS = new Set(
  [
    // English SRD 5.1
    'Draconic Ancestry',
    'Arctic',
    'Coast',
    'Desert',
    'Forest',
    'Grassland',
    'Mountain',
    'Swamp',
    'Oath of Devotion Spells',
    'Fiend Expanded Spells',
    // French SRD 5.1
    'Ascendance draconique',
    'Arctique',
    'Littoral',
    'Désert',
    'Forêt',
    'Plaine',
    'Montagne',
    'Marais',
    'Sorts du Serment de Dévotion',
    'Sorts étendus du Fiélon',
  ].map((s) => s.toLowerCase()),
);

// ---------------------------------------------------------------------------
// Backgrounds and feats
// ---------------------------------------------------------------------------

export const BACKGROUNDS_52: SpeciesName[] = [
  { id: 'acolyte', en: 'Acolyte', fr: 'Acolyte' },
  { id: 'criminal', en: 'Criminal', fr: 'Criminel' },
  { id: 'sage', en: 'Sage', fr: 'Sage' },
  { id: 'soldier', en: 'Soldier', fr: 'Soldat' },
];

export const ORIGIN_FEATS_52: SpeciesName[] = [
  { id: 'alert', en: 'Alert', fr: 'Vigilant' },
  { id: 'magic-initiate', en: 'Magic Initiate', fr: 'Initié à la magie' },
  { id: 'savage-attacker', en: 'Savage Attacker', fr: 'Sauvagerie martiale' },
  { id: 'skilled', en: 'Skilled', fr: 'Doué' },
];

export const MAGIC_INITIATE_VARIANTS: Record<string, { en: string; fr: string }> = {
  cleric: { en: 'Cleric', fr: 'Clerc' },
  druid: { en: 'Druid', fr: 'Druide' },
  wizard: { en: 'Wizard', fr: 'Magicien' },
};

// ---------------------------------------------------------------------------
// Subclasses
// ---------------------------------------------------------------------------

export interface SubclassName {
  classId: SrdClassId;
  en: string;
  fr: string;
}

/** SRD 5.2.1: the name is the part of the heading after "Barbarian Subclass: ". */
export const SUBCLASSES_52: SubclassName[] = [
  { classId: 'barbarian', en: 'Path of the Berserker', fr: 'Voie du Berserker' },
  { classId: 'bard', en: 'College of Lore', fr: 'Collège du Savoir' },
  { classId: 'cleric', en: 'Life Domain', fr: 'Domaine de la Vie' },
  { classId: 'druid', en: 'Circle of the Land', fr: 'Cercle de la Terre' },
  { classId: 'fighter', en: 'Champion', fr: 'Champion' },
  { classId: 'monk', en: 'Warrior of the Open Hand', fr: 'Credo de la Paume' },
  { classId: 'paladin', en: 'Oath of Devotion', fr: 'Serment de Dévotion' },
  { classId: 'ranger', en: 'Hunter', fr: 'Chasseur' },
  { classId: 'rogue', en: 'Thief', fr: 'Voleur' },
  { classId: 'sorcerer', en: 'Draconic Sorcery', fr: 'Sorcellerie draconique' },
  { classId: 'warlock', en: 'Fiend Patron', fr: 'Protecteur Fiélon' },
  { classId: 'wizard', en: 'Evoker', fr: 'Évocateur' },
];

export interface Subclass51Name extends SubclassName {
  /** The class feature that grants it ("Primal Path"), as titled in each language. */
  categoryEn: string;
  categoryFr: string;
}

export const SUBCLASSES_51: Subclass51Name[] = [
  { classId: 'barbarian', en: 'Path of the Berserker', fr: 'Voie du berserker', categoryEn: 'Primal Path', categoryFr: 'Voie primitive' },
  { classId: 'bard', en: 'College of Lore', fr: 'Collège du Savoir', categoryEn: 'Bard College', categoryFr: 'Collège bardique' },
  { classId: 'cleric', en: 'Life Domain', fr: 'Domaine de la Vie', categoryEn: 'Divine Domain', categoryFr: 'Domaine divin' },
  { classId: 'druid', en: 'Circle of the Land', fr: 'Cercle de la Terre', categoryEn: 'Druid Circle', categoryFr: 'Cercle druidique' },
  { classId: 'fighter', en: 'Champion', fr: 'Champion', categoryEn: 'Martial Archetype', categoryFr: 'Archétype martial' },
  { classId: 'monk', en: 'Way of the Open Hand', fr: 'Voie de la Paume', categoryEn: 'Monastic Tradition', categoryFr: 'Tradition monastique' },
  { classId: 'paladin', en: 'Oath of Devotion', fr: 'Serment de Dévotion', categoryEn: 'Sacred Oath', categoryFr: 'Serment sacré' },
  { classId: 'ranger', en: 'Hunter', fr: 'Chasseur', categoryEn: 'Ranger Archetype', categoryFr: 'Archétype de rôdeur' },
  { classId: 'rogue', en: 'Thief', fr: 'Voleur', categoryEn: 'Roguish Archetype', categoryFr: 'Archétype de roublard' },
  { classId: 'sorcerer', en: 'Draconic Bloodline', fr: 'Lignée draconique', categoryEn: 'Sorcerous Origin', categoryFr: 'Origine magique' },
  { classId: 'warlock', en: 'The Fiend', fr: 'Le Fiélon', categoryEn: 'Otherworldly Patron', categoryFr: 'Protecteur d’outre-monde' },
  { classId: 'wizard', en: 'School of Evocation', fr: 'École de l’Évocation', categoryEn: 'Arcane Tradition', categoryFr: 'Tradition arcanique' },
];

/**
 * Class levels at which the SRD gives a subclass feature (the "Subclass feature" rows of each class table).
 * Used only as a check on the levels read from the text.
 */
export const SUBCLASS_LEVELS_52: Record<SrdClassId, number[]> = {
  barbarian: [3, 6, 10, 14],
  bard: [3, 6, 14],
  cleric: [3, 6, 17],
  druid: [3, 6, 10, 14],
  fighter: [3, 7, 10, 15, 18],
  monk: [3, 6, 11, 17],
  paladin: [3, 7, 15, 20],
  ranger: [3, 7, 11, 15],
  rogue: [3, 9, 13, 17],
  sorcerer: [3, 6, 14, 18],
  warlock: [3, 6, 10, 14],
  wizard: [3, 6, 10, 14],
};
export const SUBCLASS_LEVELS_51: Record<SrdClassId, number[]> = {
  barbarian: [3, 6, 10, 14],
  bard: [3, 6, 14],
  cleric: [1, 2, 6, 8, 17],
  druid: [2, 3, 6, 10, 14],
  fighter: [3, 7, 10, 15, 18],
  monk: [3, 6, 11, 17],
  paladin: [3, 7, 15, 20],
  ranger: [3, 7, 11, 15],
  rogue: [3, 9, 13, 17],
  sorcerer: [1, 6, 14, 18],
  warlock: [1, 6, 10, 14],
  wizard: [2, 6, 10, 14],
};
