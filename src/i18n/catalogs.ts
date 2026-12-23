/**
 * Translation catalogs. Domain labels are keyed by the language-neutral codes
 * of `src/db` and `src/rules`; `Record<Code, …>` makes a missing code a
 * typecheck error.
 *
 * French terms are the official ones of the French SRD 5.2.1 ("Document de
 * Référence du Système 5.2.1"), checked against the official PDF:
 * https://media.dndbeyond.com/compendium-images/srd/5.2/FR_SRD_CC_v5.2.1.pdf
 *  - classes: class index and "Classes";
 *  - schools: table "Écoles de magie" (Conjuration is "Invocation" in French);
 *  - alignments: "Les neuf alignements", masculine form, as in the glossary
 *    abbreviations (LB, NB, CB, LN, N, CN, LM, NM, CM);
 *  - abilities: table "Jets de sauvegarde typiques" and glossary abbreviations
 *    (For, Dex, Con, Int, Sag, Cha);
 *  - "sort mineur" (cantrip) and "Niveau N" for spell levels.
 */
import type { Alignment } from '../db/characters';
import type { Locale, SpellSchool } from '../db/spells';
import type { Ability } from '../rules/abilities';
import type { SrdClassId } from '../rules/classes';
import { enBackup, frBackup, type BackupCatalog } from './backupCatalogs';
import { enCharacters, frCharacters, type CharacterCatalog } from './characterCatalogs';
import { enCreation, frCreation, type CreationCatalog } from './creationCatalogs';
import { enCustomClass, frCustomClass, type CustomClassCatalogText } from './customClassCatalogs';
import { enImport, frImport, type ImportCatalog } from './importCatalogs';
import { enOrigins, frOrigins, type OriginCatalogText } from './originCatalogs';
import { enPlay, frPlay, type PlayCatalogText } from './playCatalogs';
import { enTheme, frTheme, type ThemeCatalogText } from './themeCatalogs';
import { enUpdates, frUpdates, type UpdateCatalogText } from './updateCatalogs';
import { enWiki, frWiki, type WikiCatalogText } from './wikiCatalogs';

export interface Catalog
  extends BackupCatalog,
    CharacterCatalog,
    CreationCatalog,
    CustomClassCatalogText,
    ImportCatalog,
    OriginCatalogText,
    PlayCatalogText,
    ThemeCatalogText,
    UpdateCatalogText,
    WikiCatalogText {
  app: { name: string };
  tabs: { characters: string; grimoire: string; wiki: string; settings: string };
  grimoire: {
    title: string;
    searchPlaceholder: string;
    searchLabel: string;
    clearSearch: string;
    levelFilterLabel: string;
    all: string;
    levelCantrip: string;
    filterSchool: string;
    filterClass: string;
    ritual: string;
    concentration: string;
    ritualMark: string;
    concentrationMark: string;
    resetFilters: string;
    resultOne: string;
    /** `{{count}}` is the number of spells. */
    resultMany: string;
    resultNone: string;
    emptyTitle: string;
    emptyBody: string;
    /** Empty-state link to the other edition; `{{edition}}` is "2024" or "2014". */
    otherEditionOne: string;
    /** `{{count}}` is the number of spells, `{{edition}}` the other edition. */
    otherEditionMany: string;
    loading: string;
    loadError: string;
    retry: string;
    close: string;
    /** Slot of the AideDD import button (not shown yet). */
    importSpell: string;
    /** Accessibility label of the edition selector. */
    editionLabel: string;
    edition: { '2024': string; '2014': string; both: string };
    createSpell: string;
  };
  badge: { edition2024: string; edition2014: string; imported: string; custom: string };
  spell: {
    /** Whole phrase per school: French elides ("d’évocation", "de divination"). */
    cantripOf: Record<SpellSchool, string>;
    /** `{{school}}` and `{{level}}`. */
    levelOf: string;
    castingTime: string;
    range: string;
    components: string;
    duration: string;
    classes: string;
    ritual: string;
    concentration: string;
    componentVerbal: string;
    componentSomatic: string;
    componentMaterial: string;
    statMod: string;
    statSave: string;
    higherLevels: string;
    cantripUpgrade: string;
    languageName: Record<Locale, string>;
    /** `{{language}}` is the language of the text shown. */
    fallbackNote: string;
    sourceSrd: string;
    sourceSrd51: string;
    /** Link to the same spell in the other edition, named by the edition it leads to. */
    viewEdition: { '2024': string; '2014': string };
    notFoundTitle: string;
    notFoundBody: string;
    back: string;
    /** Copies the spell into one of the user's own, to be edited. */
    copy: string;
    edit: string;
    delete: string;
    /** `{{name}}`. */
    deleteTitle: string;
    deleteBody: string;
    deleteUsed: string;
    deleteError: string;
    cancel: string;
  };
  /** The form of the user's own spells; the other labels of its fields are those of `spell`. */
  spellForm: {
    newTitle: string;
    editTitle: string;
    copyTitle: string;
    name: string;
    level: string;
    school: string;
    classesHint: string;
    castingTimePlaceholder: string;
    rangePlaceholder: string;
    verbal: string;
    somatic: string;
    material: string;
    materialText: string;
    durationPlaceholder: string;
    description: string;
    required: string;
    errorSummary: string;
    saveError: string;
    save: string;
    saving: string;
    cancel: string;
  };
  settings: {
    title: string;
    languageSection: string;
    aboutSection: string;
    srdTitle: string;
    srd51Title: string;
    openLicense: string;
    openSource: string;
    openSource51: string;
    /** CC BY: the changes made to the material. */
    changesNotice: string;
    notAffiliated: string;
    appVersion: string;
    schemaLoading: string;
    schemaError: string;
    /** `{{version}}` is the SQLite schema version. */
    schemaVersion: string;
  };
  language: {
    label: string;
    system: string;
    fr: string;
    en: string;
  };
  school: Record<SpellSchool, string>;
  class: Record<SrdClassId, string>;
  alignment: Record<Alignment, string>;
  ability: Record<Ability, { name: string; abbr: string }>;
  spellLevel: {
    cantrip: string;
    /** `{{level}}` is 1 to 9. */
    level: string;
  };
}

export const en: Catalog = {
  app: { name: 'Lorekeeper' },
  tabs: { characters: 'Characters', grimoire: 'Grimoire', wiki: 'Wiki', settings: 'Settings' },
  ...enCharacters,
  ...enCreation,
  ...enImport,
  ...enOrigins,
  ...enBackup,
  ...enCustomClass,
  ...enPlay,
  ...enTheme,
  ...enUpdates,
  ...enWiki,
  grimoire: {
    title: 'Grimoire',
    searchPlaceholder: 'Search a spell',
    searchLabel: 'Search spells by name',
    clearSearch: 'Clear search',
    levelFilterLabel: 'Spell level',
    all: 'All',
    levelCantrip: 'Cantrip',
    filterSchool: 'School',
    filterClass: 'Class',
    ritual: 'Ritual',
    concentration: 'Concentration',
    ritualMark: 'R',
    concentrationMark: 'C',
    resetFilters: 'Reset filters',
    resultOne: '1 spell',
    resultMany: '{{count}} spells',
    resultNone: 'No spell',
    emptyTitle: 'No spell found',
    emptyBody: 'Check the spelling or loosen a filter.',
    otherEditionOne: '1 result in {{edition}}',
    otherEditionMany: '{{count}} results in {{edition}}',
    loading: 'Opening the grimoire…',
    loadError: 'The spells could not be loaded.',
    retry: 'Try again',
    close: 'Close',
    importSpell: 'Import a spell',
    editionLabel: 'Rules edition',
    edition: { '2024': '2024', '2014': '2014', both: 'Both' },
    createSpell: 'Create a spell',
  },
  badge: { edition2024: '2024', edition2014: '2014', imported: 'Imported', custom: 'Custom' },
  spell: {
    cantripOf: {
      abjuration: 'Abjuration cantrip',
      conjuration: 'Conjuration cantrip',
      divination: 'Divination cantrip',
      enchantment: 'Enchantment cantrip',
      evocation: 'Evocation cantrip',
      illusion: 'Illusion cantrip',
      necromancy: 'Necromancy cantrip',
      transmutation: 'Transmutation cantrip',
    },
    levelOf: 'Level {{level}} {{school}}',
    castingTime: 'Casting time',
    range: 'Range',
    components: 'Components',
    duration: 'Duration',
    classes: 'Classes',
    ritual: 'Ritual',
    concentration: 'Concentration',
    componentVerbal: 'V',
    componentSomatic: 'S',
    componentMaterial: 'M',
    statMod: 'mod',
    statSave: 'save',
    higherLevels: 'Higher levels',
    cantripUpgrade: 'Cantrip upgrade',
    languageName: { fr: 'French', en: 'English' },
    fallbackNote: 'Not translated yet: showing the {{language}} text.',
    sourceSrd: 'SRD 5.2.1, CC BY 4.0',
    sourceSrd51: 'SRD 5.1, CC BY 4.0',
    viewEdition: { '2024': 'View the 2024 version', '2014': 'View the 2014 version' },
    notFoundTitle: 'Spell not found',
    notFoundBody: 'This spell no longer exists in your grimoire.',
    back: 'Back to the grimoire',
    copy: 'Copy and edit',
    edit: 'Edit',
    delete: 'Delete',
    deleteTitle: 'Delete “{{name}}”?',
    deleteBody: 'This cannot be undone.',
    deleteUsed: 'A character has this spell. Remove it from the sheet first.',
    deleteError: 'The spell could not be deleted.',
    cancel: 'Cancel',
  },
  spellForm: {
    newTitle: 'New spell',
    editTitle: 'Edit the spell',
    copyTitle: 'Copy of a spell',
    name: 'Name',
    level: 'Level',
    school: 'School',
    classesHint: 'Without a class, the spell is not offered in the class lists.',
    castingTimePlaceholder: 'Action',
    rangePlaceholder: '60 feet',
    verbal: 'Verbal',
    somatic: 'Somatic',
    material: 'Material',
    materialText: 'Material component',
    durationPlaceholder: 'Instantaneous',
    description: 'Description',
    required: 'Required',
    errorSummary: 'Fill in the required fields.',
    saveError: 'The spell could not be saved.',
    save: 'Save',
    saving: 'Saving…',
    cancel: 'Cancel',
  },
  settings: {
    title: 'Settings',
    languageSection: 'Language',
    aboutSection: 'About and licences',
    srdTitle: 'System Reference Document 5.2.1',
    srd51Title: 'System Reference Document 5.1',
    openLicense: 'Read the licence (CC BY 4.0)',
    openSource: 'Open the SRD 5.2.1',
    openSource51: 'Open the SRD 5.1',
    changesNotice:
      'The spell texts come from the official SRD PDFs. They were extracted and laid out for display (line-end hyphens, paragraphs, tables and lists); the wording is unchanged.',
    notAffiliated: 'Lorekeeper is an independent app. It is not affiliated with or endorsed by Wizards of the Coast.',
    appVersion: 'Lorekeeper {{version}}',
    schemaLoading: 'Schema: …',
    schemaError: 'Schema: error',
    schemaVersion: 'Schema v{{version}}',
  },
  language: { label: 'Language', system: 'System', fr: 'FR', en: 'EN' },
  school: {
    abjuration: 'Abjuration',
    conjuration: 'Conjuration',
    divination: 'Divination',
    enchantment: 'Enchantment',
    evocation: 'Evocation',
    illusion: 'Illusion',
    necromancy: 'Necromancy',
    transmutation: 'Transmutation',
  },
  class: {
    barbarian: 'Barbarian',
    bard: 'Bard',
    cleric: 'Cleric',
    druid: 'Druid',
    fighter: 'Fighter',
    monk: 'Monk',
    paladin: 'Paladin',
    ranger: 'Ranger',
    rogue: 'Rogue',
    sorcerer: 'Sorcerer',
    warlock: 'Warlock',
    wizard: 'Wizard',
  },
  alignment: {
    'lawful-good': 'Lawful Good',
    'neutral-good': 'Neutral Good',
    'chaotic-good': 'Chaotic Good',
    'lawful-neutral': 'Lawful Neutral',
    neutral: 'Neutral',
    'chaotic-neutral': 'Chaotic Neutral',
    'lawful-evil': 'Lawful Evil',
    'neutral-evil': 'Neutral Evil',
    'chaotic-evil': 'Chaotic Evil',
  },
  ability: {
    strength: { name: 'Strength', abbr: 'STR' },
    dexterity: { name: 'Dexterity', abbr: 'DEX' },
    constitution: { name: 'Constitution', abbr: 'CON' },
    intelligence: { name: 'Intelligence', abbr: 'INT' },
    wisdom: { name: 'Wisdom', abbr: 'WIS' },
    charisma: { name: 'Charisma', abbr: 'CHA' },
  },
  spellLevel: { cantrip: 'Cantrip', level: 'Level {{level}}' },
};

export const fr: Catalog = {
  app: { name: 'Lorekeeper' },
  tabs: { characters: 'Personnages', grimoire: 'Grimoire', wiki: 'Wiki', settings: 'Réglages' },
  ...frCharacters,
  ...frCreation,
  ...frImport,
  ...frOrigins,
  ...frBackup,
  ...frCustomClass,
  ...frPlay,
  ...frTheme,
  ...frUpdates,
  ...frWiki,
  grimoire: {
    title: 'Grimoire',
    searchPlaceholder: 'Chercher un sort',
    searchLabel: 'Chercher un sort par son nom',
    clearSearch: 'Effacer la recherche',
    levelFilterLabel: 'Niveau du sort',
    all: 'Tous',
    levelCantrip: 'Mineur',
    filterSchool: 'École',
    filterClass: 'Classe',
    ritual: 'Rituel',
    concentration: 'Concentration',
    ritualMark: 'R',
    concentrationMark: 'C',
    resetFilters: 'Réinitialiser les filtres',
    resultOne: '1 sort',
    resultMany: '{{count}} sorts',
    resultNone: 'Aucun sort',
    emptyTitle: 'Aucun sort trouvé',
    emptyBody: 'Vérifiez l’orthographe ou assouplissez un filtre.',
    otherEditionOne: '1 résultat en {{edition}}',
    otherEditionMany: '{{count}} résultats en {{edition}}',
    loading: 'Ouverture du grimoire…',
    loadError: 'Impossible de charger les sorts.',
    retry: 'Réessayer',
    close: 'Fermer',
    importSpell: 'Importer un sort',
    editionLabel: 'Édition des règles',
    edition: { '2024': '2024', '2014': '2014', both: 'Les deux' },
    createSpell: 'Créer un sort',
  },
  badge: { edition2024: '2024', edition2014: '2014', imported: 'Importé', custom: 'Perso' },
  spell: {
    cantripOf: {
      abjuration: 'Sort mineur d’abjuration',
      conjuration: 'Sort mineur d’invocation',
      divination: 'Sort mineur de divination',
      enchantment: 'Sort mineur d’enchantement',
      evocation: 'Sort mineur d’évocation',
      illusion: 'Sort mineur d’illusion',
      necromancy: 'Sort mineur de nécromancie',
      transmutation: 'Sort mineur de transmutation',
    },
    levelOf: '{{school}} de niveau {{level}}',
    castingTime: 'Incantation',
    range: 'Portée',
    components: 'Composantes',
    duration: 'Durée',
    classes: 'Classes',
    ritual: 'Rituel',
    concentration: 'Concentration',
    componentVerbal: 'V',
    componentSomatic: 'S',
    componentMaterial: 'M',
    statMod: 'mod',
    statSave: 'JS',
    higherLevels: 'Niveaux supérieurs',
    cantripUpgrade: 'Amélioration du sort mineur',
    languageName: { fr: 'français', en: 'anglais' },
    fallbackNote: 'Pas encore traduit : texte affiché en {{language}}.',
    sourceSrd: 'SRD 5.2.1, CC BY 4.0',
    sourceSrd51: 'SRD 5.1, CC BY 4.0',
    viewEdition: { '2024': 'Voir la version 2024', '2014': 'Voir la version 2014' },
    notFoundTitle: 'Sort introuvable',
    notFoundBody: 'Ce sort n’existe plus dans votre grimoire.',
    back: 'Retour au grimoire',
    copy: 'Copier et modifier',
    edit: 'Modifier',
    delete: 'Supprimer',
    deleteTitle: 'Supprimer « {{name}} » ?',
    deleteBody: 'Cette action est définitive.',
    deleteUsed: 'Un personnage a ce sort. Retirez-le d’abord de sa fiche.',
    deleteError: 'Impossible de supprimer le sort.',
    cancel: 'Annuler',
  },
  spellForm: {
    newTitle: 'Nouveau sort',
    editTitle: 'Modifier le sort',
    copyTitle: 'Copie d’un sort',
    name: 'Nom',
    level: 'Niveau',
    school: 'École',
    classesHint: 'Sans classe, le sort n’est pas proposé dans les listes de classe.',
    castingTimePlaceholder: 'Action',
    rangePlaceholder: '18 m',
    verbal: 'Verbale',
    somatic: 'Somatique',
    material: 'Matérielle',
    materialText: 'Composante matérielle',
    durationPlaceholder: 'Instantanée',
    description: 'Description',
    required: 'Obligatoire',
    errorSummary: 'Remplissez les champs obligatoires.',
    saveError: 'Impossible d’enregistrer le sort.',
    save: 'Enregistrer',
    saving: 'Enregistrement…',
    cancel: 'Annuler',
  },
  settings: {
    title: 'Réglages',
    languageSection: 'Langue',
    aboutSection: 'À propos et licences',
    srdTitle: 'System Reference Document 5.2.1',
    srd51Title: 'Document de Référence du Système 5.1',
    openLicense: 'Lire la licence (CC BY 4.0)',
    openSource: 'Ouvrir le SRD 5.2.1',
    openSource51: 'Ouvrir le SRD 5.1',
    changesNotice:
      'Les textes des sorts proviennent des PDF officiels des SRD. Ils ont été extraits et mis en page pour l’affichage (coupures de mots, paragraphes, tableaux et listes) ; le texte lui-même n’est pas modifié.',
    notAffiliated: 'Lorekeeper est une application indépendante, non affiliée à Wizards of the Coast et non approuvée par elle.',
    appVersion: 'Lorekeeper {{version}}',
    schemaLoading: 'Schéma : …',
    schemaError: 'Schéma : erreur',
    schemaVersion: 'Schéma v{{version}}',
  },
  language: { label: 'Langue', system: 'Système', fr: 'FR', en: 'EN' },
  school: {
    abjuration: 'Abjuration',
    conjuration: 'Invocation',
    divination: 'Divination',
    enchantment: 'Enchantement',
    evocation: 'Évocation',
    illusion: 'Illusion',
    necromancy: 'Nécromancie',
    transmutation: 'Transmutation',
  },
  class: {
    barbarian: 'Barbare',
    bard: 'Barde',
    cleric: 'Clerc',
    druid: 'Druide',
    fighter: 'Guerrier',
    monk: 'Moine',
    paladin: 'Paladin',
    ranger: 'Rôdeur',
    rogue: 'Roublard',
    sorcerer: 'Ensorceleur',
    warlock: 'Occultiste',
    wizard: 'Magicien',
  },
  alignment: {
    'lawful-good': 'Loyal Bon',
    'neutral-good': 'Neutre Bon',
    'chaotic-good': 'Chaotique Bon',
    'lawful-neutral': 'Loyal Neutre',
    neutral: 'Neutre',
    'chaotic-neutral': 'Chaotique Neutre',
    'lawful-evil': 'Loyal Mauvais',
    'neutral-evil': 'Neutre Mauvais',
    'chaotic-evil': 'Chaotique Mauvais',
  },
  ability: {
    strength: { name: 'Force', abbr: 'FOR' },
    dexterity: { name: 'Dextérité', abbr: 'DEX' },
    constitution: { name: 'Constitution', abbr: 'CON' },
    intelligence: { name: 'Intelligence', abbr: 'INT' },
    wisdom: { name: 'Sagesse', abbr: 'SAG' },
    charisma: { name: 'Charisme', abbr: 'CHA' },
  },
  spellLevel: { cantrip: 'Sort mineur', level: 'Niveau {{level}}' },
};

export const catalogs = { fr, en } as const;
