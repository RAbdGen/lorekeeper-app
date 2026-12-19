/**
 * The names of the Equipment chapter, English and French as printed. Both
 * PDFs are sorted in their own language, so the French name of an item is
 * looked up here, never guessed; the build then checks that the two rows
 * agree on every figure (dice, price, weight at 1 lb = 0.5 kg, properties).
 *
 * An id is the slug of the English name (see `slug`): lower case, apostrophes
 * dropped, anything else that is not a letter or a digit becomes a hyphen.
 * The starting equipment of the classes (`scripts/srd/classes/names.ts`)
 * uses the same slugs.
 */

export const slug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export type Name = { en: string; fr: string };

export const COINS: (Name & { id: 'cp' | 'sp' | 'ep' | 'gp' | 'pp'; abbreviation: Name; valueCp: number; printedValue: string })[] = [
  { id: 'cp', en: 'Copper Piece', fr: 'Pièce de cuivre', abbreviation: { en: 'CP', fr: 'pc' }, valueCp: 1, printedValue: '1/100' },
  { id: 'sp', en: 'Silver Piece', fr: 'Pièce d’argent', abbreviation: { en: 'SP', fr: 'pa' }, valueCp: 10, printedValue: '1/10' },
  { id: 'ep', en: 'Electrum Piece', fr: 'Pièce d’électrum', abbreviation: { en: 'EP', fr: 'pe' }, valueCp: 50, printedValue: '1/2' },
  { id: 'gp', en: 'Gold Piece', fr: 'Pièce d’or', abbreviation: { en: 'GP', fr: 'po' }, valueCp: 100, printedValue: '1' },
  { id: 'pp', en: 'Platinum Piece', fr: 'Pièce de platine', abbreviation: { en: 'PP', fr: 'pp' }, valueCp: 1000, printedValue: '10' },
];

/** Titles of the groups of the Weapons table. */
export const WEAPON_GROUPS: { category: 'simple' | 'martial'; kind: 'melee' | 'ranged'; en: string; fr: string }[] = [
  { category: 'simple', kind: 'melee', en: 'Simple Melee Weapons', fr: 'Armes courantes de corps à corps' },
  { category: 'simple', kind: 'ranged', en: 'Simple Ranged Weapons', fr: 'Armes courantes à distance' },
  { category: 'martial', kind: 'melee', en: 'Martial Melee Weapons', fr: 'Armes de guerre de corps à corps' },
  { category: 'martial', kind: 'ranged', en: 'Martial Ranged Weapons', fr: 'Armes de guerre à distance' },
];

export const DAMAGE_TYPES: { id: 'bludgeoning' | 'piercing' | 'slashing'; en: string; fr: string[] }[] = [
  { id: 'bludgeoning', en: 'Bludgeoning', fr: ['contondant', 'contondants'] },
  { id: 'piercing', en: 'Piercing', fr: ['perforant', 'perforants'] },
  { id: 'slashing', en: 'Slashing', fr: ['tranchant', 'tranchants'] },
];

/** Properties of the Weapons table. `range` is explained in the same section but is not a property of a weapon. */
export const PROPERTIES: (Name & { id: string; listed: boolean })[] = [
  { id: 'ammunition', en: 'Ammunition', fr: 'Munitions', listed: true },
  { id: 'finesse', en: 'Finesse', fr: 'Finesse', listed: true },
  { id: 'heavy', en: 'Heavy', fr: 'Lourde', listed: true },
  { id: 'light', en: 'Light', fr: 'Légère', listed: true },
  { id: 'loading', en: 'Loading', fr: 'Chargement', listed: true },
  { id: 'range', en: 'Range', fr: 'Portée', listed: false },
  { id: 'reach', en: 'Reach', fr: 'Allonge', listed: true },
  { id: 'thrown', en: 'Thrown', fr: 'Lancer', listed: true },
  { id: 'two-handed', en: 'Two-Handed', fr: 'Deux mains', listed: true },
  { id: 'versatile', en: 'Versatile', fr: 'Polyvalente', listed: true },
];

export const MASTERIES: (Name & { id: string })[] = [
  { id: 'cleave', en: 'Cleave', fr: 'Enchaînement' },
  { id: 'graze', en: 'Graze', fr: 'Écorchure' },
  { id: 'nick', en: 'Nick', fr: 'Coup double' },
  { id: 'push', en: 'Push', fr: 'Poussée' },
  { id: 'sap', en: 'Sap', fr: 'Sape' },
  { id: 'slow', en: 'Slow', fr: 'Ralentissement' },
  { id: 'topple', en: 'Topple', fr: 'Renversement' },
  { id: 'vex', en: 'Vex', fr: 'Ouverture' },
];

/** Section titles of the chapter. */
export const SECTIONS = {
  coins: { en: 'Coins', fr: 'Pièces de monnaie' },
  weapons: { en: 'Weapons', fr: 'Armes' },
  armor: { en: 'Armor', fr: 'Armures' },
  tools: { en: 'Tools', fr: 'Outils' },
  gear: { en: 'Adventuring Gear', fr: 'Matériel d’aventurier' },
} satisfies Record<string, Name>;

/** Weapons: the English name gives the id. */
export const WEAPONS: Name[] = [
  { en: 'Club', fr: 'Gourdin' },
  { en: 'Dagger', fr: 'Dague' },
  { en: 'Greatclub', fr: 'Massue' },
  { en: 'Handaxe', fr: 'Hachette' },
  { en: 'Javelin', fr: 'Javeline' },
  { en: 'Light Hammer', fr: 'Marteau léger' },
  { en: 'Mace', fr: 'Masse d’armes' },
  { en: 'Quarterstaff', fr: 'Bâton de combat' },
  { en: 'Sickle', fr: 'Serpe' },
  { en: 'Spear', fr: 'Lance' },
  { en: 'Dart', fr: 'Fléchette' },
  { en: 'Light Crossbow', fr: 'Arbalète légère' },
  { en: 'Shortbow', fr: 'Arc court' },
  { en: 'Sling', fr: 'Fronde' },
  { en: 'Battleaxe', fr: 'Hache d’armes' },
  { en: 'Flail', fr: 'Fléau d’armes' },
  { en: 'Glaive', fr: 'Coutille' },
  { en: 'Greataxe', fr: 'Hache à deux mains' },
  { en: 'Greatsword', fr: 'Épée à deux mains' },
  { en: 'Halberd', fr: 'Hallebarde' },
  { en: 'Lance', fr: 'Lance d’arçon' },
  { en: 'Longsword', fr: 'Épée longue' },
  { en: 'Maul', fr: 'Maillet d’armes' },
  { en: 'Morningstar', fr: 'Morgenstern' },
  { en: 'Pike', fr: 'Pique' },
  { en: 'Rapier', fr: 'Rapière' },
  { en: 'Scimitar', fr: 'Cimeterre' },
  { en: 'Shortsword', fr: 'Épée courte' },
  { en: 'Trident', fr: 'Trident' },
  { en: 'Warhammer', fr: 'Marteau de guerre' },
  { en: 'War Pick', fr: 'Pic de guerre' },
  { en: 'Whip', fr: 'Fouet' },
  { en: 'Blowgun', fr: 'Sarbacane' },
  { en: 'Hand Crossbow', fr: 'Arbalète de poing' },
  { en: 'Heavy Crossbow', fr: 'Arbalète lourde' },
  { en: 'Longbow', fr: 'Arc long' },
  { en: 'Musket', fr: 'Mousquet' },
  { en: 'Pistol', fr: 'Pistolet' },
];

/** What a weapon may fire: English and French as printed in the Properties column, and the id of the ammunition (see `GEAR`). */
export const AMMUNITION_WORDS: { id: string; en: string; fr: string }[] = [
  { id: 'arrows', en: 'Arrow', fr: 'flèches' },
  { id: 'bolts', en: 'Bolt', fr: 'carreaux' },
  { id: 'bullets-sling', en: 'Bullet', fr: 'billes' },
  { id: 'bullets-firearm', en: 'Bullet', fr: 'balles' },
  { id: 'needles', en: 'Needle', fr: 'dards' },
];

export const ARMOR_CATEGORIES: { id: 'light' | 'medium' | 'heavy' | 'shield'; en: string; fr: string }[] = [
  { id: 'light', en: 'Light Armor', fr: 'Armures légères' },
  { id: 'medium', en: 'Medium Armor', fr: 'Armures intermédiaires' },
  { id: 'heavy', en: 'Heavy Armor', fr: 'Armures lourdes' },
  { id: 'shield', en: 'Shield', fr: 'Bouclier' },
];

export const ARMORS: Name[] = [
  { en: 'Padded Armor', fr: 'Armure matelassée' },
  { en: 'Leather Armor', fr: 'Armure de cuir' },
  { en: 'Studded Leather Armor', fr: 'Armure de cuir clouté' },
  { en: 'Hide Armor', fr: 'Armure de peaux' },
  { en: 'Chain Shirt', fr: 'Chemise de mailles' },
  { en: 'Scale Mail', fr: 'Armure d’écailles' },
  { en: 'Breastplate', fr: 'Cuirasse' },
  { en: 'Half Plate Armor', fr: 'Demi-plate' },
  { en: 'Ring Mail', fr: 'Broigne' },
  { en: 'Chain Mail', fr: 'Cotte de mailles' },
  { en: 'Splint Armor', fr: 'Clibanion' },
  { en: 'Plate Armor', fr: 'Harnois' },
  { en: 'Shield', fr: 'Bouclier' },
];

export const ABILITY_WORDS: { id: 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma'; en: string; fr: string }[] = [
  { id: 'strength', en: 'Strength', fr: 'Force' },
  { id: 'dexterity', en: 'Dexterity', fr: 'Dextérité' },
  { id: 'constitution', en: 'Constitution', fr: 'Constitution' },
  { id: 'intelligence', en: 'Intelligence', fr: 'Intelligence' },
  { id: 'wisdom', en: 'Wisdom', fr: 'Sagesse' },
  { id: 'charisma', en: 'Charisma', fr: 'Charisme' },
];

export interface VariantName extends Name {
  /** What the printed name adds in parentheses, when it does. */
  note?: Name;
}

export const TOOLS: (Name & { family: 'artisans-tools' | 'other'; variants?: VariantName[] })[] = [
  { en: 'Alchemist’s Supplies', fr: 'Matériel d’alchimiste', family: 'artisans-tools' },
  { en: 'Brewer’s Supplies', fr: 'Matériel de brasseur', family: 'artisans-tools' },
  { en: 'Calligrapher’s Supplies', fr: 'Matériel de calligraphe', family: 'artisans-tools' },
  { en: 'Carpenter’s Tools', fr: 'Outils de charpentier', family: 'artisans-tools' },
  { en: 'Cartographer’s Tools', fr: 'Outils de cartographe', family: 'artisans-tools' },
  { en: 'Cobbler’s Tools', fr: 'Outils de cordonnier', family: 'artisans-tools' },
  { en: 'Cook’s Utensils', fr: 'Ustensiles de cuisinier', family: 'artisans-tools' },
  { en: 'Glassblower’s Tools', fr: 'Outils de souffleur de verre', family: 'artisans-tools' },
  { en: 'Jeweler’s Tools', fr: 'Outils de joaillier', family: 'artisans-tools' },
  { en: 'Leatherworker’s Tools', fr: 'Outils de tanneur', family: 'artisans-tools' },
  { en: 'Mason’s Tools', fr: 'Outils de maçon', family: 'artisans-tools' },
  { en: 'Painter’s Supplies', fr: 'Matériel de peintre', family: 'artisans-tools' },
  { en: 'Potter’s Tools', fr: 'Outils de potier', family: 'artisans-tools' },
  { en: 'Smith’s Tools', fr: 'Outils de forgeron', family: 'artisans-tools' },
  { en: 'Tinker’s Tools', fr: 'Outils de bricoleur', family: 'artisans-tools' },
  { en: 'Weaver’s Tools', fr: 'Outils de tisserand', family: 'artisans-tools' },
  { en: 'Woodcarver’s Tools', fr: 'Outils de menuisier', family: 'artisans-tools' },
  { en: 'Disguise Kit', fr: 'Accessoires de déguisement', family: 'other' },
  { en: 'Forgery Kit', fr: 'Matériel de contrefaçon', family: 'other' },
  {
    en: 'Gaming Set',
    fr: 'Boîte de jeux',
    family: 'other',
    variants: [
      { en: 'Dice', fr: 'Dés' },
      { en: 'Dragonchess', fr: 'Échecs draconiques' },
      { en: 'Playing cards', fr: 'Cartes à jouer' },
      { en: 'Three-dragon ante', fr: 'Jeu des dragons' },
    ],
  },
  { en: 'Herbalism Kit', fr: 'Matériel d’herboriste', family: 'other' },
  {
    en: 'Musical Instrument',
    fr: 'Instrument de musique',
    family: 'other',
    variants: [
      { en: 'Bagpipes', fr: 'Cornemuse' },
      { en: 'Drum', fr: 'Tambour' },
      { en: 'Dulcimer', fr: 'Tympanon' },
      { en: 'Flute', fr: 'Flûte' },
      { en: 'Horn', fr: 'Cor' },
      { en: 'Lute', fr: 'Luth' },
      { en: 'Lyre', fr: 'Lyre' },
      { en: 'Pan flute', fr: 'Flûte de pan' },
      { en: 'Shawm', fr: 'Chalemie' },
      { en: 'Viol', fr: 'Viole' },
    ],
  },
  { en: 'Navigator’s Tools', fr: 'Instruments de navigateur', family: 'other' },
  { en: 'Poisoner’s Kit', fr: 'Matériel d’empoisonneur', family: 'other' },
  { en: 'Thieves’ Tools', fr: 'Outils de voleur', family: 'other' },
];

/** Labels of the lines of a tool. */
export const TOOL_LABELS = {
  ability: { en: 'Ability:', fr: 'Caractéristique :' },
  weight: { en: 'Weight:', fr: 'Poids :' },
  utilize: { en: 'Utilize:', fr: 'Utilisation :' },
  craft: { en: 'Craft:', fr: 'Artisanat :' },
  variants: { en: 'Variants:', fr: 'Variantes :' },
};

export interface GearName extends Name {
  /** Name under which the French table prints the item, when it differs from `fr` ("Outre (pleine)"). */
  tableFr?: string;
  /** The item is magic (Potions, Spell Scrolls): listed in the gear table, flagged in the data. */
  magic?: true;
  /** Other ways the packs and the descriptions name it (plural, reversed order), lower case. */
  forms?: { en?: string[]; fr?: string[] };
  variants?: VariantName[];
}

/** Adventuring Gear, in the order of the English table. */
export const GEAR: GearName[] = [
  { en: 'Acid', fr: 'Acide' },
  { en: 'Alchemist’s Fire', fr: 'Feu grégeois' },
  {
    en: 'Ammunition',
    fr: 'Munitions',
    variants: [
      { en: 'Arrows', fr: 'Flèches' },
      { en: 'Bolts', fr: 'Carreaux' },
      { en: 'Bullets, Firearm', fr: 'Balles d’arme à feu' },
      { en: 'Bullets, Sling', fr: 'Billes de fronde' },
      { en: 'Needles', fr: 'Dards' },
    ],
  },
  { en: 'Antitoxin', fr: 'Antidote' },
  {
    en: 'Arcane Focus',
    fr: 'Focaliseur arcanique',
    variants: [
      { en: 'Crystal', fr: 'Cristal' },
      { en: 'Orb', fr: 'Orbe' },
      { en: 'Rod', fr: 'Sceptre' },
      { en: 'Staff', fr: 'Bâton', note: { en: 'also a Quarterstaff', fr: 'également bâton de combat' } },
      { en: 'Wand', fr: 'Baguette' },
    ],
  },
  { en: 'Backpack', fr: 'Sac à dos' },
  { en: 'Ball Bearings', fr: 'Billes' },
  { en: 'Barrel', fr: 'Tonneau' },
  { en: 'Basket', fr: 'Panier' },
  { en: 'Bedroll', fr: 'Sac de couchage' },
  { en: 'Bell', fr: 'Cloche' },
  { en: 'Blanket', fr: 'Couverture' },
  { en: 'Block and Tackle', fr: 'Palan' },
  { en: 'Book', fr: 'Livre' },
  { en: 'Bottle, Glass', fr: 'Bouteille, verre' },
  { en: 'Bucket', fr: 'Seau' },
  { en: 'Burglar’s Pack', fr: 'Paquetage de cambrioleur' },
  { en: 'Caltrops', fr: 'Chausse-trappes' },
  { en: 'Candle', fr: 'Bougie', forms: { en: ['candles'], fr: ['bougies'] } },
  { en: 'Case, Crossbow Bolt', fr: 'Étui pour carreaux d’arbalète' },
  { en: 'Case, Map or Scroll', fr: 'Étui à cartes ou à parchemins', forms: { en: ['map or scroll case', 'map or scroll cases'], fr: ['étui à cartes et à parchemins', 'étuis à cartes et à parchemins'] } },
  { en: 'Chain', fr: 'Chaîne' },
  { en: 'Chest', fr: 'Coffre' },
  { en: 'Climber’s Kit', fr: 'Matériel d’escalade' },
  { en: 'Clothes, Fine', fr: 'Beaux habits', forms: { en: ['fine clothes'] } },
  { en: 'Clothes, Traveler’s', fr: 'Tenue de voyage', forms: { en: ['traveler’s clothes'] } },
  { en: 'Component Pouch', fr: 'Sacoche à composantes' },
  { en: 'Costume', fr: 'Costume', forms: { en: ['costumes'], fr: ['costumes'] } },
  { en: 'Crowbar', fr: 'Pied-de-biche' },
  { en: 'Diplomat’s Pack', fr: 'Paquetage de diplomate' },
  {
    en: 'Druidic Focus',
    fr: 'Focaliseur druidique',
    variants: [
      { en: 'Sprig of mistletoe', fr: 'Branche de houx' },
      { en: 'Wooden staff', fr: 'Bâton en bois', note: { en: 'also a Quarterstaff', fr: 'également bâton de combat' } },
      { en: 'Yew wand', fr: 'Baguette d’if' },
    ],
  },
  { en: 'Dungeoneer’s Pack', fr: 'Paquetage d’exploration souterraine' },
  { en: 'Entertainer’s Pack', fr: 'Paquetage d’artiste' },
  { en: 'Explorer’s Pack', fr: 'Paquetage d’explorateur' },
  { en: 'Flask', fr: 'Flasque' },
  { en: 'Grappling Hook', fr: 'Grappin' },
  { en: 'Healer’s Kit', fr: 'Trousse de soins' },
  {
    en: 'Holy Symbol',
    fr: 'Symbole sacré',
    variants: [
      { en: 'Amulet', fr: 'Amulette', note: { en: 'worn or held', fr: 'portée ou tenue' } },
      { en: 'Emblem', fr: 'Emblème', note: { en: 'borne on fabric or a Shield', fr: 'cousu sur une étoffe ou fixé un bouclier' } },
      { en: 'Reliquary', fr: 'Reliquaire', note: { en: 'held', fr: 'tenu' } },
    ],
  },
  { en: 'Holy Water', fr: 'Eau bénite' },
  { en: 'Hunting Trap', fr: 'Piège à mâchoires' },
  { en: 'Ink', fr: 'Encre' },
  { en: 'Ink Pen', fr: 'Porte-plume', forms: { en: ['ink pens'], fr: ['porte-plume'] } },
  { en: 'Jug', fr: 'Cruche' },
  { en: 'Ladder', fr: 'Échelle' },
  { en: 'Lamp', fr: 'Lampe' },
  { en: 'Lantern, Bullseye', fr: 'Lanterne sourde', forms: { en: ['bullseye lantern'] } },
  { en: 'Lantern, Hooded', fr: 'Lanterne à capote', forms: { en: ['hooded lantern'] } },
  { en: 'Lock', fr: 'Cadenas' },
  { en: 'Magnifying Glass', fr: 'Loupe' },
  { en: 'Manacles', fr: 'Menottes' },
  { en: 'Map', fr: 'Carte' },
  { en: 'Mirror', fr: 'Miroir' },
  { en: 'Net', fr: 'Filet' },
  { en: 'Oil', fr: 'Huile' },
  { en: 'Paper', fr: 'Papier' },
  { en: 'Parchment', fr: 'Parchemin' },
  { en: 'Perfume', fr: 'Parfum' },
  { en: 'Poison, Basic', fr: 'Poison standard' },
  { en: 'Pole', fr: 'Perche' },
  { en: 'Pot, Iron', fr: 'Pot en fer' },
  { en: 'Potion of Healing', fr: 'Potion de guérison', magic: true },
  { en: 'Pouch', fr: 'Sacoche', forms: { en: ['pouches'], fr: ['bourse', 'bourses'] } },
  { en: 'Priest’s Pack', fr: 'Paquetage d’ecclésiastique' },
  { en: 'Quiver', fr: 'Carquois' },
  { en: 'Ram, Portable', fr: 'Bélier portable' },
  { en: 'Rations', fr: 'Rations' },
  { en: 'Robe', fr: 'Robe' },
  { en: 'Rope', fr: 'Corde' },
  { en: 'Sack', fr: 'Sac' },
  { en: 'Scholar’s Pack', fr: 'Paquetage d’érudit' },
  { en: 'Shovel', fr: 'Pelle' },
  { en: 'Signal Whistle', fr: 'Sifflet' },
  { en: 'Spell Scroll (Cantrip)', fr: 'Parchemin de sort (sort mineur)', magic: true },
  { en: 'Spell Scroll (Level 1)', fr: 'Parchemin de sort (1er niveau)', magic: true },
  { en: 'Spikes, Iron', fr: 'Pointes en fer' },
  { en: 'Spyglass', fr: 'Longue-vue' },
  { en: 'String', fr: 'Ficelle' },
  { en: 'Tent', fr: 'Tente' },
  { en: 'Tinderbox', fr: 'Boîte à amadou' },
  { en: 'Torch', fr: 'Torche', forms: { en: ['torches'], fr: ['torches'] } },
  { en: 'Vial', fr: 'Fiole' },
  { en: 'Waterskin', fr: 'Outre', tableFr: 'Outre (pleine)' },
];

/** The packs, with the units their lists count in. */
export const PACKS = ['burglars-pack', 'diplomats-pack', 'dungeoneers-pack', 'entertainers-pack', 'explorers-pack', 'priests-pack', 'scholars-pack'];

export const PACK_UNITS: { id: 'flask' | 'day' | 'sheet'; en: string; fr: string }[] = [
  { id: 'flask', en: 'flasks of ', fr: 'flasques d’' },
  { id: 'day', en: 'days of ', fr: 'jours de ' },
  { id: 'sheet', en: 'sheets of ', fr: 'feuilles de ' },
];

/** Storage of the ammunition: the word the table prints and the item it names. */
export const AMMUNITION_STORAGE: { id: string; en: string; fr: string }[] = [
  { id: 'quiver', en: 'Quiver', fr: 'Carquois' },
  { id: 'case-crossbow-bolt', en: 'Case', fr: 'Étui' },
  { id: 'pouch', en: 'Pouch', fr: 'Sacoche' },
];
