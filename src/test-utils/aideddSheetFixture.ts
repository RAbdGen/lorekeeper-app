import type { PdfFill, PdfPageText, PdfTextItem } from '../features/import/pdfText';

/**
 * A synthetic AideDD sheet: an invented character laid out like the real
 * form (labels under their values, three columns on page 3). Nothing here
 * comes from a real sheet: the character, the numbers and the texts are made
 * up for the tests; only the structure (labels, relative positions, sizes)
 * mirrors the form.
 *
 * Character: "Aldric Voss", Magicien (école d'évocation) 5, Humain, loyal bon.
 */

type Entry = [str: string, x: number, y: number, size: number];

function items(entries: Entry[]): PdfTextItem[] {
  return entries.map(([str, x, y, fontSize]) => ({ str, x, y, fontSize, width: Math.round(str.length * fontSize * 0.5 * 100) / 100 }));
}

/** Blue filled box left of a row whose baseline is `y` (size 9.75 pt, like the printed checkboxes). */
function tick(y: number): PdfFill {
  return { x: 110.25, y: y - 8.5, width: 9.75, height: 9.75, rgb: [0, 117, 255] };
}

export interface SheetOptions {
  /** Replace or add entries of page 1. */
  page1?: Entry[];
  /** Drop page-1 entries whose text equals one of these. */
  drop?: string[];
}

export function buildSheetPages(options: SheetOptions = {}): PdfPageText[] {
  const dropped = new Set(options.drop ?? []);
  const keep = (list: Entry[]) => list.filter((e) => !dropped.has(e[0]));
  const page1: Entry[] = keep([
    ['Feuille de personnage » Dungeons & Dragons - D&D 5', 252, 23, 8],
    // Identity: value above label
    ["Magicien (évocation) 5", 273, 77, 6.6],
    ['CLASSE & NIVEAU', 275, 84, 5.4],
    ['Érudit', 398, 77, 6.6],
    ['HISTORIQUE', 399, 84, 5.4],
    ['NOM DU JOUEUR', 478, 84, 5.4],
    ['Aldric Voss', 72, 89, 12],
    ['Humain (h)', 273, 98, 6.6],
    ['RACE', 275, 105, 5.4],
    ['Loyal bon', 398, 98, 6.6],
    ['ALIGNEMENT', 399, 105, 5.4],
    ['250', 476, 98, 6.6],
    ["POINTS D'EXPÉRIENCE", 478, 105, 5.4],
    ['NOM DU PERSONNAGE', 93, 112, 5.4],
    ['INSPIRATION', 163, 152, 6],
    // Personality: boxes above their labels
    ["Je lis tout, même les étiquettes.", 430, 155, 6.6],
    ['TRAITS DE PERSONNALITÉ', 461, 206, 6],
    ["Le savoir avant tout.", 430, 227, 6.6],
    ['IDÉAUX', 490, 261, 6],
    ["Je dois à ma maîtresse une dette.", 430, 282, 6.6],
    ['LIENS', 492, 316, 6],
    ["Je ne sais pas me taire.", 430, 337, 6.6],
    ['DÉFAUTS', 487, 370, 6],
    // Combat
    ['FORCE', 56, 166, 4.8],
    ['12', 260, 167, 10.8],
    ['+2', 318, 167, 10.8],
    ['9 m', 367, 167, 10.8],
    ['CA', 261, 182, 6],
    ['INITIATIVE', 309, 182, 6],
    ['VITESSE', 370, 182, 6],
    ['+3', 115, 184, 9],
    ['BONUS DE MAÎTRISE', 151, 184, 6],
    ['-1', 58, 188, 18],
    ['Maximum de points de vie', 244, 209, 6],
    ['28', 363, 209, 10],
    ['8', 63, 212, 10.8],
    // Saves (value at x 127, name at x 145)
    ['-1', 128, 216, 7.2],
    ['Force', 145, 216, 6.6],
    ['+2', 127, 229, 7.2],
    ['Dextérité', 145, 229, 6.6],
    ['DEXTÉRITÉ', 51, 233, 4.8],
    ['+2', 127, 242, 7.2],
    ['Constitution', 145, 242, 6.6],
    ['+7', 127, 254, 7.2],
    ['Intelligence', 145, 254, 6.6],
    ['+2', 55, 255, 18],
    ['+4', 127, 267, 7.2],
    ['Sagesse', 145, 267, 6.6],
    ['14', 60, 278, 10.8],
    ['+0', 127, 280, 7.2],
    ['Charisme', 145, 280, 6.6],
    ['JETS DE SAUVEGARDE', 130, 296, 6],
    ['CONSTITUTION', 46, 299, 4.8],
    // Hit dice
    ['Total', 248, 320, 6],
    ['5d6', 279, 320, 10],
    // Skills
    ['+2', 55, 322, 18],
    ['+2', 125, 322, 7.2],
    ['Acrobaties (Dex)', 145, 322, 6.6],
    ['+1', 127, 335, 7.2],
    ['Dressage (Sag)', 145, 335, 6.6],
    ['+7', 127, 347, 7.2],
    ['Arcanes (Int)', 145, 347, 6.6],
    ['-1', 127, 360, 7.2],
    ['Athlétisme (For)', 145, 360, 6.6],
    ['+0', 127, 373, 7.2],
    ['Tromperie (Cha)', 145, 373, 6.6],
    ['+7', 127, 386, 7.2],
    ['Histoire (Int)', 145, 386, 6.6],
    ['+0', 127, 398, 7.2],
    ['Intimidation (Cha)', 145, 398, 6.6],
    ['+4', 127, 412, 7.2],
    ['Intuition (Sag)', 145, 412, 6.6],
    ['INTELLIGENCE', 47, 366, 4.8],
    ['+10', 125, 425, 7.2],
    ['Investigation (Int)', 145, 425, 6.6],
    ['+1', 127, 437, 7.2],
    ['Médecine (Sag)', 145, 437, 6.6],
    ['+6', 127, 450, 7.2],
    ['Nature (Int)', 145, 450, 6.6],
    ['+1', 127, 463, 7.2],
    ['Perception (Sag)', 145, 463, 6.6],
    ['+0', 127, 476, 7.2],
    ['Persuasion (Cha)', 145, 476, 6.6],
    ['+0', 127, 488, 7.2],
    ['Représentation (Cha)', 145, 488, 6.6],
    ['+4', 127, 501, 7.2],
    ['Religion (Int)', 145, 501, 6.6],
    ['+2', 127, 514, 7.2],
    ['Escamotage (Dex)', 145, 514, 6.6],
    ['+2', 127, 527, 7.2],
    ['Discrétion (Dex)', 145, 527, 6.6],
    ['+1', 127, 540, 7.2],
    ['Survie (Sag)', 145, 540, 6.6],
    ['COMPÉTENCES', 141, 555, 6],
    // Ability scores, the rest
    ['14', 60, 345, 10.8],
    ['+4', 55, 389, 18],
    ['SAGESSE', 53, 432, 4.8],
    ['18', 60, 412, 10.8],
    ['+1', 55, 455, 18],
    ['12', 60, 479, 10.8],
    ['CHARISME', 52, 499, 4.8],
    ['+0', 55, 522, 18],
    ['10', 60, 545, 10.8],
    // Passive Perception
    ['13', 44, 593, 9],
    ['SAGESSE (PERCEPTION) PASSIVE', 97, 593, 6],
    // Attacks table
    ['NOM', 262, 376, 6],
    ['ATT', 309, 376, 6],
    ['DÉGÂTS/TYPE', 338, 376, 6],
    ['Bâton', 264, 387, 6],
    ['+2', 314, 387, 6],
    ['1d6 contondant', 346, 387, 6],
    ['Dague', 266, 405, 6],
    ['+4', 314, 405, 6],
    ['1d4+2 perforant', 346, 405, 6],
    ['Bâton', 244, 456, 6.6],
    ['.', 268, 456, 6.6],
    ['Corps à corps', 272, 456, 6.6],
    [': +2 (1d6 contondant ;', 322, 456, 6.6],
    ['polyvalente)', 244, 464, 6.6],
    ['Dague', 244, 479, 6.6],
    ['.', 264, 479, 6.6],
    ['Corps à corps', 268, 479, 6.6],
    [': +4 (1d4+2 perforant ; finesse,', 318, 479, 6.6],
    ['légère, lancer (portée 6 m/18 m))', 244, 486, 6.6],
    ['ATTAQUES ET INCANTATIONS', 274, 567, 6],
    // Equipment and coins
    ['Bâton, dague, grimoire,', 295, 592, 6.6],
    ['sacoche de composantes,', 295, 599, 6.6],
    ['rations (5)', 295, 607, 6.6],
    ['PC', 236, 599, 6],
    ['12', 260, 600, 7.2],
    ['PA', 236, 626, 6],
    ['0', 264, 628, 7.2],
    ['PE', 236, 653, 6],
    ['0', 264, 655, 7.2],
    ['PO', 236, 681, 6],
    ['45', 262, 683, 7.2],
    ['PP', 236, 709, 6],
    ['1', 264, 710, 7.2],
    ["Poids de l'équipement", 295, 659, 6.6],
    ['5 kg - Coût', 365, 659, 6.6],
    ['Poids des pièces', 295, 682, 6.6],
    // Proficiencies
    ['Armes', 41, 619, 6.6],
    ['dagues, bâtons, arbalètes légères,', 62, 619, 6.6],
    ['fléchettes', 41, 626, 6.6],
    ['Armures', 41, 641, 6.6],
    ['aucune', 68, 641, 6.6],
    ['Outils', 41, 656, 6.6],
    ['Langues', 41, 671, 6.6],
    ['commun, elfique', 68, 671, 6.6],
    ['MAÎTRISES ET LANGUES', 92, 730, 6],
    ['ÉQUIPEMENT', 303, 739, 6],
    // Features: lines 15 pt apart, wrapped lines 7 pt
    ['Incantation (Int)', 426, 401, 6.6],
    ['Restauration arcanique (récupère des emplacements de', 426, 416, 6.6],
    ['sort sur un repos court)', 426, 423, 6.6],
    ['Sculpture de sorts', 426, 438, 6.6],
    ['CAPACITÉS ET TRAITS', 467, 740, 6],
  ]);
  const page2: Entry[] = [
    ['38', 273, 68, 6.6],
    ['ÂGE', 275, 75, 5.4],
    ['1,75 m (M)', 367, 68, 6.6],
    ['TAILLE', 368, 75, 5.4],
    ['Aldric Voss', 66, 83, 12],
    ['YEUX', 275, 97, 5.4],
    ['NOM DU PERSONNAGE', 88, 104, 5.4],
    ['APPARENCE DU PERSONNAGE', 77, 320, 6],
    ['ALLIÉS ET ORGANISATIONS', 360, 320, 6],
    ['Cheveux gris.', 41, 150, 6.6],
    ['Né dans une bibliothèque.', 41, 351, 6.6],
    ['Il a tout lu deux fois.', 41, 359, 6.6],
    ['La guilde des copistes.', 353, 150, 6.6],
    ['CAPACITÉS SUPPLÉMENTAIRES', 353, 516, 6],
    ['TRÉSOR', 388, 717, 6],
    ['HISTOIRE DU PERSONNAGE', 82, 718, 6],
  ];
  const page3: Entry[] = [
    ['16', 407, 80, 12],
    ['+7', 505, 80, 12],
    ['Magicien (Int)', 69, 86, 12],
    ['SORTS À PRÉPARER', 286, 99, 6],
    ['DD DE SAUVEGARDE DES', 375, 99, 6],
    ["BONUS D'ATTAQUE", 483, 99, 6],
    ['CHAQUE JOUR', 294, 106, 6],
    ['SORTS', 403, 106, 6],
    ['AVEC UN SORT', 488, 106, 6],
    ["CLASSE D'INCANTATION", 90, 109, 5.4],
    ["(CARACTÉRISTIQUE D'INCANTATION)", 90, 116, 5.4],
    // column 1: levels 0, 1, 2
    ['0', 48, 146, 10.8],
    ['SORTS MINEURS', 135, 146, 6],
    ['prestidigitation', 44, 172, 7.2],
    ['rayon de givre', 44, 186, 7.2],
    ['...', 44, 200, 7.2],
    ['1', 48, 310, 10.8],
    ['4', 83, 310, 10.8],
    ['projectile magique', 55, 333, 7.2],
    ['bouclier', 55, 347, 7.2],
    ['...', 55, 361, 7.2],
    ['2', 48, 531, 10.8],
    ['3', 83, 531, 10.8],
    ['pas brumeux', 55, 554, 7.2],
    // column 2: levels 3, 4, 5
    ['3', 232, 144, 10.8],
    ['3', 266, 144, 10.8],
    ['boule de feu', 239, 167, 7.2],
    ['boule de feu', 239, 181, 7.2],
    ['sort inconnu du srd', 239, 195, 7.2],
    ['4', 232, 365, 10.8],
    ['5', 232, 586, 10.8],
    // column 3: levels 6 to 9
    ['6', 415, 144, 10.8],
    ['7', 415, 308, 10.8],
    ['8', 415, 445, 10.8],
    ['9', 415, 581, 10.8],
    ['https://www.aidedd.org/dnd-builder/sheetPrint.php?cb', 24, 776, 8],
    ['3/3', 577, 776, 8],
  ];
  const fills1: PdfFill[] = [
    tick(254), // Int save
    tick(267), // Wis save
    tick(347), // Arcana
    tick(386), // History
    tick(412), // Insight
    tick(425), // Investigation (expertise: +10)
  ];
  const base = { width: 612, height: 792 };
  return [
    { ...base, page: 1, items: items([...page1, ...(options.page1 ?? [])]), fills: fills1 },
    { ...base, page: 2, items: items(page2), fills: [] },
    { ...base, page: 3, items: items(page3), fills: [] },
  ];
}

/** The same pages as text drawn on synthetic PDF pages, for end-to-end tests. */
export function sheetAsSyntheticPages(pages: PdfPageText[]) {
  return pages.map((p) => ({
    texts: p.items.map((i) => ({ str: i.str, x: i.x, y: i.y, size: i.fontSize })),
    fills: p.fills.map((f) => ({ ...f })),
  }));
}

/** The pages as printed at another scale (every coordinate and size multiplied), e.g. 0.9 for "90 %". */
export function scalePages(pages: PdfPageText[], scale: number): PdfPageText[] {
  return pages.map((p) => ({
    ...p,
    width: p.width * scale,
    height: p.height * scale,
    items: p.items.map((i) => ({ ...i, x: i.x * scale, y: i.y * scale, fontSize: i.fontSize * scale, width: i.width * scale })),
    fills: p.fills.map((f) => ({ ...f, x: f.x * scale, y: f.y * scale, width: f.width * scale, height: f.height * scale })),
  }));
}
