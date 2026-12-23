import type { ClassColumn, OptionKind } from '../../../src/data/classes.ts';
import type { SrdClassId } from '../../../src/rules/classes.ts';

/**
 * Names that tie the English and French PDFs together, for the classes and
 * feats (see `../origins/names.ts` for the principle): a French name is looked
 * up, never guessed, and the build fails when a heading of a PDF has no entry
 * or an entry has no heading. Reviewed by hand against both PDFs.
 */

export interface ClassName {
  id: SrdClassId;
  en: string;
  fr: string;
  /** French name with its article, as in "Aptitudes du Barbare". */
  frOf: string;
  /** French "Sous-classe de Barbare". */
  frDe: string;
}

export const CLASSES: ClassName[] = [
  { id: 'barbarian', en: 'Barbarian', fr: 'Barbare', frOf: 'du Barbare', frDe: 'de Barbare' },
  { id: 'bard', en: 'Bard', fr: 'Barde', frOf: 'du Barde', frDe: 'de Barde' },
  { id: 'cleric', en: 'Cleric', fr: 'Clerc', frOf: 'du Clerc', frDe: 'de Clerc' },
  { id: 'druid', en: 'Druid', fr: 'Druide', frOf: 'du Druide', frDe: 'de Druide' },
  { id: 'fighter', en: 'Fighter', fr: 'Guerrier', frOf: 'du Guerrier', frDe: 'de Guerrier' },
  { id: 'monk', en: 'Monk', fr: 'Moine', frOf: 'du Moine', frDe: 'de Moine' },
  { id: 'paladin', en: 'Paladin', fr: 'Paladin', frOf: 'du Paladin', frDe: 'de Paladin' },
  { id: 'ranger', en: 'Ranger', fr: 'Rôdeur', frOf: 'du Rôdeur', frDe: 'de Rôdeur' },
  { id: 'rogue', en: 'Rogue', fr: 'Roublard', frOf: 'du Roublard', frDe: 'de Roublard' },
  { id: 'sorcerer', en: 'Sorcerer', fr: 'Ensorceleur', frOf: 'de l’Ensorceleur', frDe: 'd’Ensorceleur' },
  { id: 'warlock', en: 'Warlock', fr: 'Occultiste', frOf: 'de l’Occultiste', frDe: 'd’Occultiste' },
  { id: 'wizard', en: 'Wizard', fr: 'Magicien', frOf: 'du Magicien', frDe: 'de Magicien' },
];

/** Features every class has, next to its own ("Barbarian Subclass" is built from the class name). */
export const COMMON_FEATURES: [string, string][] = [
  ['Ability Score Improvement', 'Amélioration de caractéristique'],
  ['Epic Boon', 'Faveur épique'],
];

/** English feature name -> French one, per class, in the order of the English text. A name may come twice. */
export const FEATURES: Record<SrdClassId, [string, string][]> = {
  barbarian: [
    ['Rage', 'Rage'],
    ['Unarmored Defense', 'Défense sans armure'],
    ['Weapon Mastery', 'Bottes d’arme'],
    ['Danger Sense', 'Sens du danger'],
    ['Reckless Attack', 'Témérité'],
    ['Primal Knowledge', 'Savoir primal'],
    ['Extra Attack', 'Attaque supplémentaire'],
    ['Fast Movement', 'Déplacement rapide'],
    ['Feral Instinct', 'Instinct sauvage'],
    ['Instinctive Pounce', 'Bond instinctif'],
    ['Brutal Strike', 'Coup brutal'],
    ['Relentless Rage', 'Rage implacable'],
    ['Improved Brutal Strike', 'Coup brutal amélioré'],
    ['Persistent Rage', 'Rage persistante'],
    ['Improved Brutal Strike', 'Coup brutal amélioré'],
    ['Indomitable Might', 'Puissance indomptable'],
    ['Primal Champion', 'Champion primitif'],
  ],
  bard: [
    ['Bardic Inspiration', 'Inspiration bardique'],
    ['Spellcasting', 'Sorts'],
    ['Expertise', 'Expertise'],
    ['Jack of All Trades', 'Touche-à-tout'],
    ['Font of Inspiration', 'Source d’inspiration'],
    ['Countercharm', 'Contre-charme'],
    ['Magical Secrets', 'Secrets magiques'],
    ['Superior Inspiration', 'Inspiration supérieure'],
    ['Words of Creation', 'Verbe de la création'],
  ],
  cleric: [
    ['Spellcasting', 'Sorts'],
    ['Divine Order', 'Ordre divin'],
    ['Channel Divinity', 'Conduit divin'],
    ['Sear Undead', 'Calcination de Mort-vivant'],
    ['Blessed Strikes', 'Impacts bénis'],
    ['Divine Intervention', 'Intervention divine'],
    ['Improved Blessed Strikes', 'Impacts bénis améliorés'],
    ['Greater Divine Intervention', 'Intervention divine suprême'],
  ],
  druid: [
    ['Spellcasting', 'Sorts'],
    ['Druidic', 'Druidique'],
    ['Primal Order', 'Ordre primitif'],
    ['Wild Shape', 'Forme sauvage'],
    ['Wild Companion', 'Compagnon sauvage'],
    ['Wild Resurgence', 'Regain sauvage'],
    ['Elemental Fury', 'Fureur élémentaire'],
    ['Improved Elemental Fury', 'Fureur élémentaire améliorée'],
    ['Beast Spells', 'Incantation animale'],
    ['Archdruid', 'Archidruide'],
  ],
  fighter: [
    ['Fighting Style', 'Style de combat'],
    ['Second Wind', 'Second souffle'],
    ['Weapon Mastery', 'Bottes d’arme'],
    ['Action Surge', 'Fougue'],
    ['Tactical Mind', 'Sens tactique'],
    ['Extra Attack', 'Attaque supplémentaire'],
    ['Tactical Shift', 'Décalage tactique'],
    ['Indomitable', 'Inflexible'],
    ['Tactical Master', 'Botte tactique'],
    ['Two Extra Attacks', 'Double attaque supplémentaire'],
    ['Studied Attacks', 'Attaques avisées'],
    ['Three Extra Attacks', 'Triple attaque supplémentaire'],
  ],
  monk: [
    ['Martial Arts', 'Arts martiaux'],
    ['Unarmored Defense', 'Défense sans armure'],
    ['Monk’s Focus', 'Credo du Moine'],
    ['Unarmored Movement', 'Déplacement sans armure'],
    ['Uncanny Metabolism', 'Métabolisme surnaturel'],
    ['Deflect Attacks', 'Déviation d’assaut'],
    ['Slow Fall', 'Chute ralentie'],
    ['Extra Attack', 'Attaque supplémentaire'],
    ['Stunning Strike', 'Frappe étourdissante'],
    ['Empowered Strikes', 'Frappes renforcées'],
    ['Evasion', 'Esquive totale'],
    ['Acrobatic Movement', 'Mouvement acrobatique'],
    ['Heightened Focus', 'Credo accru'],
    ['Self-Restoration', 'Autosubsistance'],
    ['Deflect Energy', 'Parade énergétique'],
    ['Disciplined Survivor', 'Survivant discipliné'],
    ['Perfect Focus', 'Credo parachevé'],
    ['Superior Defense', 'Défense supérieure'],
    ['Body and Mind', 'Esprit et corps'],
  ],
  paladin: [
    ['Lay On Hands', 'Imposition des mains'],
    ['Spellcasting', 'Sorts'],
    ['Weapon Mastery', 'Bottes d’arme'],
    ['Fighting Style', 'Style de combat'],
    ['Paladin’s Smite', 'Châtiment de paladin'],
    ['Channel Divinity', 'Conduit divin'],
    ['Extra Attack', 'Attaque supplémentaire'],
    ['Faithful Steed', 'Fidèle destrier'],
    ['Aura of Protection', 'Aura de protection'],
    ['Abjure Foes', 'Abjuration d’ennemis'],
    ['Aura of Courage', 'Aura de courage'],
    ['Radiant Strikes', 'Frappes radiantes'],
    ['Restoring Touch', 'Toucher réparateur'],
    ['Aura Expansion', 'Aura étendue'],
  ],
  ranger: [
    ['Spellcasting', 'Sorts'],
    ['Favored Enemy', 'Ennemi juré'],
    ['Weapon Mastery', 'Bottes d’arme'],
    ['Deft Explorer', 'Fin explorateur'],
    ['Fighting Style', 'Style de combat'],
    ['Extra Attack', 'Attaque supplémentaire'],
    ['Roving', 'Arpenteur'],
    ['Expertise', 'Expertise'],
    ['Tireless', 'Infatigable'],
    ['Relentless Hunter', 'Chasseur implacable'],
    ['Nature’s Veil', 'Voile de la nature'],
    ['Precise Hunter', 'Chasseur précis'],
    ['Feral Senses', 'Sens sauvages'],
    ['Foe Slayer', 'Tueur implacable'],
  ],
  rogue: [
    ['Expertise', 'Expertise'],
    ['Sneak Attack', 'Attaque sournoise'],
    ['Thieves’ Cant', 'Argot des voleurs'],
    ['Weapon Mastery', 'Bottes d’arme'],
    ['Cunning Action', 'Ruse'],
    ['Steady Aim', 'Visée appliquée'],
    ['Cunning Strike', 'Frappe malicieuse'],
    ['Uncanny Dodge', 'Esquive instinctive'],
    ['Evasion', 'Esquive totale'],
    ['Reliable Talent', 'Savoir-faire'],
    ['Improved Cunning Strike', 'Frappe malicieuse améliorée'],
    ['Devious Strikes', 'Coups vicieux'],
    ['Slippery Mind', 'Esprit fuyant'],
    ['Elusive', 'Insaisissable'],
    ['Stroke of Luck', 'Coup de chance'],
  ],
  sorcerer: [
    ['Spellcasting', 'Sorts'],
    ['Innate Sorcery', 'Sorcellerie innée'],
    ['Font of Magic', 'Réserve arcanique'],
    ['Metamagic', 'Métamagie'],
    ['Sorcerous Restoration', 'Restauration ensorcelée'],
    ['Sorcery Incarnate', 'Sorcellerie incarnée'],
    ['Arcane Apotheosis', 'Apothéose arcanique'],
  ],
  warlock: [
    ['Eldritch Invocations', 'Manifestations occultes'],
    ['Pact Magic', 'Magie de pacte'],
    ['Magical Cunning', 'Rouerie magique'],
    ['Contact Patron', 'Communication avec le protecteur'],
    ['Mystic Arcanum', 'Arcanum mystique'],
    ['Eldritch Master', 'Maître de l’occulte'],
  ],
  wizard: [
    ['Spellcasting', 'Sorts'],
    ['Ritual Adept', 'Savoir rituel'],
    ['Arcane Recovery', 'Restauration magique'],
    ['Scholar', 'Érudition'],
    ['Memorize Spell', 'Mémorisation de sort'],
    ['Spell Mastery', 'Maîtrise des sorts'],
    ['Signature Spells', 'Sorts de prédilection'],
  ],
};

/**
 * Names that the features table and the text of the same PDF do not print alike (errors of the source). The text wins.
 * Table name -> heading.
 */
export const TABLE_ALIASES: { lang: 'en' | 'fr'; classId: SrdClassId; level: number; table: string; heading: string }[] = [
  { lang: 'fr', classId: 'barbarian', level: 7, table: 'Bond agressif', heading: 'Bond instinctif' },
];

/** Columns of the features table that are the class's own, left to right (cantrips, prepared spells and slots come after). */
export const COLUMNS: Record<SrdClassId, { id: string; en: string; fr: string; kind: ClassColumn['kind'] }[]> = {
  barbarian: [
    { id: 'rages', en: 'Rages', fr: 'Rages', kind: 'count' },
    { id: 'rage-damage', en: 'Rage Damage', fr: 'Dégâts de Rage', kind: 'bonus' },
    { id: 'weapon-mastery', en: 'Weapon Mastery', fr: 'Bottes d’arme', kind: 'count' },
  ],
  bard: [{ id: 'bardic-die', en: 'Bardic Die', fr: 'Dé bardique', kind: 'die' }],
  cleric: [{ id: 'channel-divinity', en: 'Channel Divinity', fr: 'Conduit divin', kind: 'count' }],
  druid: [{ id: 'wild-shape', en: 'Wild Shape', fr: 'Forme sauvage', kind: 'count' }],
  fighter: [
    { id: 'second-wind', en: 'Second Wind', fr: 'Second souffle', kind: 'count' },
    { id: 'weapon-mastery', en: 'Weapon Mastery', fr: 'Bottes d’arme', kind: 'count' },
  ],
  monk: [
    { id: 'martial-arts', en: 'Martial Arts', fr: 'Arts martiaux', kind: 'dice' },
    { id: 'focus-points', en: 'Focus Points', fr: 'Points de Credo', kind: 'count' },
    { id: 'unarmored-movement', en: 'Unarmored Movement', fr: 'Déplacement sans armure', kind: 'feet' },
  ],
  paladin: [{ id: 'channel-divinity', en: 'Channel Divinity', fr: 'Conduit divin', kind: 'count' }],
  ranger: [{ id: 'favored-enemy', en: 'Favored Enemy', fr: 'Ennemi juré', kind: 'count' }],
  rogue: [{ id: 'sneak-attack', en: 'Sneak Attack', fr: 'Attaque sournoise', kind: 'dice' }],
  sorcerer: [{ id: 'sorcery-points', en: 'Sorcery Points', fr: 'Points de Sorcellerie', kind: 'count' }],
  warlock: [{ id: 'eldritch-invocations', en: 'Eldritch Invocations', fr: 'Manifestations occultes', kind: 'count' }],
  wizard: [],
};

/** Run-in paragraphs of a feature that are options, English -> French (the order of the languages may differ). */
export const FEATURE_OPTIONS: Record<string, { kind: OptionKind; list: [string, string][] }> = {
  'barbarian/brutal-strike': { kind: 'effect', list: [['Forceful Blow', 'Coup appuyé'], ['Hamstring Blow', 'Coup au jarret']] },
  'barbarian/improved-brutal-strike': { kind: 'effect', list: [['Staggering Blow', 'Coup stupéfiant'], ['Sundering Blow', 'Coup déchirant']] },
  'cleric/divine-order': { kind: 'choice', list: [['Protector', 'Protecteur'], ['Thaumaturge', 'Thaumaturge']] },
  'cleric/channel-divinity': { kind: 'effect', list: [['Divine Spark', 'Étincelle divine'], ['Turn Undead', 'Renvoi des morts-vivants']] },
  'cleric/blessed-strikes': { kind: 'choice', list: [['Divine Strike', 'Impact divin'], ['Potent Spellcasting', 'Incantation puissante']] },
  'cleric/improved-blessed-strikes': { kind: 'upgrade', list: [['Divine Strike', 'Impact divin'], ['Potent Spellcasting', 'Incantation puissante']] },
  'druid/primal-order': { kind: 'choice', list: [['Magician', 'Mage'], ['Warden', 'Gardien']] },
  'druid/elemental-fury': { kind: 'choice', list: [['Potent Spellcasting', 'Incantation puissante'], ['Primal Strike', 'Attaques primitives']] },
  'druid/improved-elemental-fury': { kind: 'upgrade', list: [['Potent Spellcasting', 'Incantation puissante'], ['Primal Strike', 'Attaques primitives']] },
  'monk/monks-focus': { kind: 'effect', list: [['Flurry of Blows', 'Déluge de coups'], ['Patient Defense', 'Patience défensive'], ['Step of the Wind', 'Porté par le vent']] },
  'monk/heightened-focus': { kind: 'upgrade', list: [['Flurry of Blows', 'Déluge de coups'], ['Patient Defense', 'Patience défensive'], ['Step of the Wind', 'Porté par le vent']] },
  'paladin/fighting-style': { kind: 'alternative', list: [['Blessed Warrior', 'Combattant béni']] },
  'paladin/channel-divinity': { kind: 'effect', list: [['Divine Sense', 'Perception divine']] },
  'ranger/fighting-style': { kind: 'alternative', list: [['Druidic Warrior', 'Combattant druidique']] },
  'rogue/cunning-strike': { kind: 'effect', list: [['Poison', 'Poison'], ['Trip', 'Croc-en-jambe'], ['Withdraw', 'Repli']] },
  'rogue/devious-strikes': { kind: 'effect', list: [['Daze', 'Hébéter'], ['Knock Out', 'Assommer'], ['Obscure', 'Aveugler']] },
  'sorcerer/font-of-magic': {
    kind: 'effect',
    list: [
      ['Converting Spell Slots to Sorcery Points', 'Conversion d’emplacements de sort en points de Sorcellerie'],
      ['Creating Spell Slots', 'Création d’emplacements de sort'],
    ],
  },
};

/** Sections of options after the features. */
export const OPTION_LISTS: { classId: SrdClassId; featureId: string; en: string; fr: string; options: [string, string][] }[] = [
  {
    classId: 'sorcerer',
    featureId: 'metamagic',
    en: 'Metamagic Options',
    fr: 'Options de Métamagie',
    options: [
      ['Careful Spell', 'Sort prévenant'],
      ['Distant Spell', 'Sort ample'],
      ['Empowered Spell', 'Sort renforcé'],
      ['Extended Spell', 'Sort étendu'],
      ['Heightened Spell', 'Sort intensifié'],
      ['Quickened Spell', 'Sort accéléré'],
      ['Seeking Spell', 'Sort chercheur'],
      ['Subtle Spell', 'Sort subtil'],
      ['Transmuted Spell', 'Sort transmuté'],
      ['Twinned Spell', 'Sort jumeau'],
    ],
  },
  {
    classId: 'warlock',
    featureId: 'eldritch-invocations',
    en: 'Eldritch Invocation Options',
    fr: 'Options de Manifestation occulte',
    options: [
      ['Agonizing Blast', 'Décharge déchirante'],
      ['Armor of Shadows', 'Armure d’ombres'],
      ['Ascendant Step', 'Pas aérien'],
      ['Devil’s Sight', 'Vision du diable'],
      ['Devouring Blade', 'Lame dévorante'],
      ['Eldritch Mind', 'Esprit occulte'],
      ['Eldritch Smite', 'Frappe occulte'],
      ['Eldritch Spear', 'Lance occulte'],
      ['Fiendish Vigor', 'Vigueur fiélonne'],
      ['Gaze of Two Minds', 'Perception transférée'],
      ['Gift of the Depths', 'Présent des profondeurs'],
      ['Gift of the Protectors', 'Présent des sauveurs'],
      ['Investment of the Chain Master', 'Engagement du maître des chaînes'],
      ['Lessons of the First Ones', 'Enseignement des Premiers-Nés'],
      ['Lifedrinker', 'Buveuse de vie'],
      ['Mask of Many Faces', 'Mille visages'],
      ['Master of Myriad Forms', 'Maître des formes'],
      ['Misty Visions', 'Visions embrumées'],
      ['One with Shadows', 'Maître des ombres'],
      ['Otherworldly Leap', 'Saut d’outre-monde'],
      ['Pact of the Blade', 'Pacte de la lame'],
      ['Pact of the Chain', 'Pacte de la chaîne'],
      ['Pact of the Tome', 'Pacte du grimoire'],
      ['Repelling Blast', 'Décharge répulsive'],
      ['Thirsting Blade', 'Lame assoiffée'],
      ['Visions of Distant Realms', 'Royaumes lointains'],
      ['Whispers of the Grave', 'Murmures de la tombe'],
      ['Witch Sight', 'Vision sorcière'],
    ],
  },
];

/** Sidebars of the chapter. Their title is printed in small caps the PDF gives garbled: only its letters are compared. */
export const SIDEBARS: { classId: SrdClassId; en: string; fr: string }[] = [
  { classId: 'paladin', en: 'Breaking Your Oath', fr: 'Rompre votre serment' },
  { classId: 'wizard', en: 'Expanding and Replacing a Spellbook', fr: 'Étoffer et remplacer son grimoire' },
];

/** Starting equipment: id, English names (singular, plural) and French names, as printed. */
export const ITEMS: { id: string; en: string[]; fr: string[]; choice?: 'musical-instrument' | 'tool-proficiency' }[] = [
  { id: 'arcane-focus', en: ['Arcane Focus'], fr: ['focaliseur arcanique'] },
  { id: 'arrow', en: ['Arrows'], fr: ['flèches'] },
  { id: 'book', en: ['Book'], fr: ['livre'] },
  { id: 'burglars-pack', en: ['Burglar’s Pack'], fr: ['paquetage de cambrioleur'] },
  { id: 'chain-mail', en: ['Chain Mail'], fr: ['cotte de mailles'] },
  { id: 'chain-shirt', en: ['Chain Shirt'], fr: ['chemise de mailles'] },
  { id: 'dagger', en: ['Daggers'], fr: ['dagues'] },
  { id: 'druidic-focus', en: ['Druidic Focus'], fr: ['focaliseur druidique'] },
  { id: 'dungeoneers-pack', en: ['Dungeoneer’s Pack'], fr: ['paquetage d’exploration souterraine'] },
  { id: 'entertainers-pack', en: ['Entertainer’s Pack'], fr: ['paquetage d’artiste'] },
  { id: 'explorers-pack', en: ['Explorer’s Pack'], fr: ['paquetage d’explorateur'] },
  { id: 'flail', en: ['Flail'], fr: ['fléau d’armes'] },
  { id: 'greataxe', en: ['Greataxe'], fr: ['hache à deux mains'] },
  { id: 'greatsword', en: ['Greatsword'], fr: ['épée à deux mains'] },
  { id: 'handaxe', en: ['Handaxes'], fr: ['hachettes'] },
  { id: 'herbalism-kit', en: ['Herbalism Kit'], fr: ['matériel d’herboriste'] },
  { id: 'holy-symbol', en: ['Holy Symbol'], fr: ['symbole sacré'] },
  { id: 'javelin', en: ['Javelins'], fr: ['javelines'] },
  { id: 'leather-armor', en: ['Leather Armor'], fr: ['armure de cuir'] },
  { id: 'longbow', en: ['Longbow'], fr: ['arc long'] },
  { id: 'longsword', en: ['Longsword'], fr: ['épée longue'] },
  { id: 'mace', en: ['Mace'], fr: ['masse d’armes'] },
  { id: 'musical-instrument', en: ['Musical Instrument of your choice'], fr: ['instrument de musique de votre choix'], choice: 'musical-instrument' },
  { id: 'priests-pack', en: ['Priest’s Pack'], fr: ['paquetage d’ecclésiastique'] },
  { id: 'quiver', en: ['Quiver'], fr: ['carquois'] },
  { id: 'robe', en: ['Robe'], fr: ['robe'] },
  { id: 'scholars-pack', en: ['Scholar’s Pack'], fr: ['paquetage d’érudit'] },
  { id: 'scimitar', en: ['Scimitar'], fr: ['cimeterre'] },
  { id: 'shield', en: ['Shield'], fr: ['bouclier'] },
  { id: 'shortbow', en: ['Shortbow'], fr: ['arc court'] },
  { id: 'shortsword', en: ['Shortsword'], fr: ['épée courte'] },
  { id: 'sickle', en: ['Sickle'], fr: ['serpe'] },
  { id: 'spear', en: ['Spear'], fr: ['lance'] },
  { id: 'spellbook', en: ['Spellbook'], fr: ['grimoire'] },
  { id: 'studded-leather-armor', en: ['Studded Leather Armor'], fr: ['armure de cuir clouté'] },
  { id: 'thieves-tools', en: ['Thieves’ Tools'], fr: ['outils de voleur'] },
  {
    id: 'tool-proficiency',
    en: ['Artisan’s Tools or Musical Instrument chosen for the tool proficiency above'],
    fr: ['outils d’artisan ou instrument de musique choisis pour la maîtrise d’outils ci-dessus'],
    choice: 'tool-proficiency',
  },
];

/** Details in parentheses of the starting equipment. */
export const ITEM_DETAILS: [string, string][] = [
  ['Quarterstaff', 'bâton de combat'],
  ['crystal', 'cristal'],
  ['occult lore', 'savoir occulte'],
  ['orb', 'orbe'],
  ['sprig of mistletoe', 'branche de gui'],
];

/** Feats in the order of the English PDF. */
export const FEATS: { en: string; fr: string; category: 'origin' | 'general' | 'fighting-style' | 'epic-boon' }[] = [
  { en: 'Alert', fr: 'Vigilant', category: 'origin' },
  { en: 'Magic Initiate', fr: 'Initié à la magie', category: 'origin' },
  { en: 'Savage Attacker', fr: 'Sauvagerie martiale', category: 'origin' },
  { en: 'Skilled', fr: 'Doué', category: 'origin' },
  { en: 'Ability Score Improvement', fr: 'Amélioration de caractéristique', category: 'general' },
  { en: 'Grappler', fr: 'Empoigneur', category: 'general' },
  { en: 'Archery', fr: 'Archerie', category: 'fighting-style' },
  { en: 'Defense', fr: 'Défense', category: 'fighting-style' },
  { en: 'Great Weapon Fighting', fr: 'Armes à deux mains', category: 'fighting-style' },
  { en: 'Two-Weapon Fighting', fr: 'Combat à deux armes', category: 'fighting-style' },
  { en: 'Boon of Combat Prowess', fr: 'Faveur de prouesse martiale', category: 'epic-boon' },
  { en: 'Boon of Dimensional Travel', fr: 'Faveur de déplacement dimensionnel', category: 'epic-boon' },
  { en: 'Boon of Fate', fr: 'Faveur du destin', category: 'epic-boon' },
  { en: 'Boon of Irresistible Offense', fr: 'Faveur d’attaque irrésistible', category: 'epic-boon' },
  { en: 'Boon of Spell Recall', fr: 'Faveur de mémoire magique', category: 'epic-boon' },
  { en: 'Boon of the Night Spirit', fr: 'Faveur de l’esprit nocturne', category: 'epic-boon' },
  { en: 'Boon of Truesight', fr: 'Faveur de Vision lucide', category: 'epic-boon' },
];

/** Section title and category line of the feats. */
export const FEAT_CATEGORIES = {
  origin: { en: ['Origin Feats', 'Origin Feat'], fr: ['Dons d’origines', 'Don d’origines'] },
  general: { en: ['General Feats', 'General Feat'], fr: ['Dons généraux', 'Don général'] },
  'fighting-style': { en: ['Fighting Style Feats', 'Fighting Style Feat'], fr: ['Dons de Style de combat', 'Don de Style de combat'] },
  'epic-boon': { en: ['Epic Boon Feats', 'Epic Boon Feat'], fr: ['Dons de faveur épique', 'Don de faveur épique'] },
} as const;

/**
 * Spells whose description names the class although the spell list of the class lacks them, in both PDFs (an error of
 * the source: `srd-spells.json` follows the descriptions). Reported, not corrected.
 */
export const MISSING_FROM_SPELL_LIST: { en: string; classes: SrdClassId[] }[] = [
  { en: 'Mind Spike', classes: ['sorcerer'] },
  { en: 'Phantasmal Force', classes: ['bard', 'sorcerer', 'wizard'] },
];
