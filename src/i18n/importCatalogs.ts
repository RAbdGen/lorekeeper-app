/**
 * Import screens: the "Import" button, the review screen and its messages.
 * Merged into `Catalog` (catalogs.ts). Rules terms (skills, abilities,
 * classes…) are reused from the other catalogs.
 */
import type { ImportErrorCode, ImportWarningCode } from '../features/import/types';

export interface ImportCatalog {
  import: {
    button: string;
    buttonLabel: string;
    title: string;
    reviewTitle: string;
    editTitle: string;
    loading: string;
    loadingHint: string;
    pickAnother: string;
    /** Opened with no file waiting. */
    pick: string;
    noFile: string;
    back: string;
    error: Record<ImportErrorCode | 'tooLarge' | 'readFailed' | 'pickFailed', string>;
    intro: string;
    section: { identity: string; abilities: string; combat: string; warnings: string; spells: string };
    /** `{{level}}`. */
    level: string;
    spellcasting: string;
    noClass: string;
    warningCount: string;
    /** `{{count}}` hidden warnings. */
    showAll: string;
    showLess: string;
    noWarnings: string;
    /** Labels of the sheet fields named by a "not found" warning. */
    field: {
      name: string;
      classes: string;
      background: string;
      species: string;
      alignment: string;
      proficiencyBonus: string;
      armorClass: string;
      initiative: string;
      speed: string;
      hpMax: string;
      hitDice: string;
      passivePerception: string;
      /** `{{name}}`. */
      ability: string;
      /** `{{name}}`. */
      save: string;
      /** `{{name}}`. */
      skill: string;
    };
    /** One message per warning code; params are named after the warning's. */
    warning: Record<ImportWarningCode, string>;
    spells: {
      /** `{{count}}`. */
      toAdd: string;
      none: string;
      found: string;
      foundHint: string;
      toChoose: string;
      toChooseHint: string;
      notFound: string;
      notFoundHint: string;
      looseMatch: string;
      skip: string;
      keepNote: string;
      chooseTitle: string;
      skipOption: string;
      change: string;
      /** `{{name}}`, `{{choice}}`. */
      choiceLabel: string;
      noteHeading: string;
    };
    action: { edit: string; save: string; saving: string };
    saveFailed: string;
    saveIncomplete: string;
  };
}

export const enImport: ImportCatalog = {
  import: {
    button: 'Import',
    buttonLabel: 'Import a character from a PDF sheet',
    title: 'Import a character',
    reviewTitle: 'Review the import',
    editTitle: 'Edit before saving',
    loading: 'Reading the sheet…',
    loadingHint: 'Everything happens on this phone.',
    pickAnother: 'Choose another file',
    pick: 'Choose a file',
    noFile: 'No file to import. Choose the PDF sheet of your character.',
    back: 'Back',
    error: {
      unreadable: 'This file is not a readable PDF.',
      encrypted: 'This PDF is password-protected. Export it again without protection.',
      unsupported:
        'This PDF has no readable text (a scan, or a format this reader does not support). Print the sheet from your browser with “Save as PDF”.',
      notASheet: 'This PDF is not a “Character sheet” from the AideDD builder (2014 rules).',
      badScale:
        'This sheet was printed at a scale this reader cannot handle. Print it at 100 % (no “Fit to page”, no custom scale) and import it again.',
      parseFailed:
        'This sheet could not be interpreted (unexpected error). Print it again from the AideDD builder, or create the character by hand.',
      tooLarge: 'This file is too large ({{mb}} MB).',
      readFailed: 'The file could not be read.',
      pickFailed: 'The file picker could not be opened.',
    },
    intro: 'This is what was read from the sheet. Nothing is saved until you confirm.',
    section: {
      identity: 'Identity',
      abilities: 'Ability scores',
      combat: 'Combat',
      warnings: 'To check',
      spells: 'Spells',
    },
    level: 'Level {{level}}',
    spellcasting: 'Spellcasting',
    noClass: 'No class found',
    warningCount: '{{count}} to check',
    showAll: 'Show {{count}} more',
    showLess: 'Show less',
    noWarnings: 'Nothing to report.',
    field: {
      name: 'name',
      classes: 'class and level',
      background: 'background',
      species: 'race',
      alignment: 'alignment',
      proficiencyBonus: 'proficiency bonus',
      armorClass: 'armor class',
      initiative: 'initiative',
      speed: 'speed',
      hpMax: 'maximum hit points',
      hitDice: 'hit dice',
      passivePerception: 'passive Perception',
      ability: 'ability score: {{name}}',
      save: 'saving throw: {{name}}',
      skill: 'skill: {{name}}',
    },
    warning: {
      fieldMissing: 'Not found on the sheet: {{field}}.',
      abilityModMismatch: '{{ability}}: the printed modifier ({{shown}}) does not match the score. The score is kept.',
      proficiencyBonusMismatch: 'Printed proficiency bonus: +{{shown}}; for this level: +{{computed}}.',
      skillExpertise: '{{skill}}: Expertise deduced from the total.',
      skillOverride: '{{skill}}: total {{total}} kept as printed (the rules give {{computed}}).',
      skillHalfProficiency:
        '{{count}} skills at half the proficiency bonus (Jack of All Trades): totals kept as printed.',
      saveOverride: '{{ability}} saving throw: total {{total}} kept as printed (the rules give {{computed}}).',
      hitDiceMismatch: 'Hit dice: {{sheet}} on the sheet, {{computed}} levels.',
      classUnknown: 'Class not recognised: “{{name}}”.',
      classLevelInvalid: 'Class {{name}} ignored: level {{level}} is not valid.',
      classLevelClamped: 'Class {{name}}: level {{level}} lowered to the maximum ({{max}}).',
      xpUnreadable: 'Experience points not read: “{{value}}”.',
      coinUnreadable: 'Coins {{coin}} not read: “{{value}}”.',
      alignmentUnknown: 'Alignment not recognised: {{value}}.',
      speedUnknown: 'Speed not recognised: {{value}}.',
      slotOverride: 'Level {{level}} slots: {{sheet}} on the sheet (the rules give {{computed}}), the sheet value is kept.',
      spellNoLevel: 'Spell with no level found: {{name}}.',
      spellDuplicate: '{{count}} spells are printed twice (domain spells): kept once, always prepared.',
      spellClassUnknown: 'Spellcasting class not recognised: {{name}}.',
      attackNoBonus: 'Attack with no bonus: {{name}}.',
    },
    spells: {
      toAdd: '{{count}} to add',
      none: 'No spell on this sheet.',
      found: 'Recognised',
      foundHint: 'These spells will be added to the character.',
      toChoose: 'To choose',
      toChooseHint: 'Several spells match, or the name differs slightly: pick the right one.',
      notFound: 'Not found',
      notFoundHint: 'Not in the grimoire. Skip them, or keep their name in the notes.',
      looseMatch: 'Similar name',
      skip: 'Skip',
      keepNote: 'Keep as a note',
      chooseTitle: 'Choose the spell',
      skipOption: 'Skip this spell',
      change: 'Change',
      choiceLabel: '{{name}}: {{choice}}',
      noteHeading: 'Spells not recognised at import:',
    },
    action: { edit: 'Edit before saving', save: 'Save', saving: 'Saving…' },
    saveFailed: 'The character could not be saved.',
    saveIncomplete: 'The imported sheet is incomplete: finish it in the form.',
  },
};

export const frImport: ImportCatalog = {
  import: {
    button: 'Importer',
    buttonLabel: 'Importer un personnage depuis une fiche PDF',
    title: 'Importer un personnage',
    reviewTitle: 'Vérifier l’import',
    editTitle: 'Modifier avant d’enregistrer',
    loading: 'Lecture de la fiche…',
    loadingHint: 'Tout se passe sur ce téléphone.',
    pickAnother: 'Choisir un autre fichier',
    pick: 'Choisir un fichier',
    noFile: 'Aucun fichier à importer. Choisissez la fiche PDF de votre personnage.',
    back: 'Retour',
    error: {
      unreadable: 'Ce fichier n’est pas un PDF lisible.',
      encrypted: 'Ce PDF est protégé par un mot de passe. Exportez-le à nouveau sans protection.',
      unsupported:
        'Ce PDF ne contient pas de texte lisible (scan, ou format non pris en charge). Imprimez la fiche depuis le navigateur avec « Enregistrer au format PDF ».',
      notASheet: 'Ce PDF n’est pas une « Feuille de personnage » du builder AideDD (règles 2014).',
      badScale:
        'Cette fiche a été imprimée à une échelle que la lecture ne gère pas. Imprimez-la à 100 % (sans « Ajuster à la page » ni échelle personnalisée), puis importez-la à nouveau.',
      parseFailed:
        'Cette fiche n’a pas pu être interprétée (erreur inattendue). Imprimez-la à nouveau depuis le builder AideDD, ou créez le personnage à la main.',
      tooLarge: 'Ce fichier est trop volumineux ({{mb}} Mo).',
      readFailed: 'Impossible de lire le fichier.',
      pickFailed: 'Impossible d’ouvrir le sélecteur de fichiers.',
    },
    intro: 'Voici ce qui a été lu dans la fiche. Rien n’est enregistré tant que vous n’avez pas validé.',
    section: {
      identity: 'Identité',
      abilities: 'Caractéristiques',
      combat: 'Combat',
      warnings: 'À vérifier',
      spells: 'Sorts',
    },
    level: 'Niveau {{level}}',
    spellcasting: 'Incantation',
    noClass: 'Aucune classe trouvée',
    warningCount: '{{count}} à vérifier',
    showAll: 'Afficher {{count}} de plus',
    showLess: 'Afficher moins',
    noWarnings: 'Rien à signaler.',
    field: {
      name: 'nom',
      classes: 'classe et niveau',
      background: 'historique',
      species: 'race',
      alignment: 'alignement',
      proficiencyBonus: 'bonus de maîtrise',
      armorClass: 'classe d’armure',
      initiative: 'initiative',
      speed: 'vitesse',
      hpMax: 'points de vie maximum',
      hitDice: 'dés de vie',
      passivePerception: 'Perception passive',
      ability: 'caractéristique : {{name}}',
      save: 'jet de sauvegarde : {{name}}',
      skill: 'compétence : {{name}}',
    },
    warning: {
      fieldMissing: 'Non trouvé sur la fiche : {{field}}.',
      abilityModMismatch: '{{ability}} : le modificateur imprimé ({{shown}}) ne correspond pas au score. Le score est conservé.',
      proficiencyBonusMismatch: 'Bonus de maîtrise imprimé : +{{shown}} ; pour ce niveau : +{{computed}}.',
      skillExpertise: '{{skill}} : expertise déduite du total.',
      skillOverride: '{{skill}} : total {{total}} conservé tel quel (le calcul donnerait {{computed}}).',
      skillHalfProficiency:
        '{{count}} compétences à la moitié du bonus de maîtrise (Touche-à-tout) : totaux conservés tels quels.',
      saveOverride: 'Jet de sauvegarde de {{ability}} : total {{total}} conservé tel quel (le calcul donnerait {{computed}}).',
      hitDiceMismatch: 'Dés de vie : {{sheet}} sur la fiche, {{computed}} niveaux.',
      classUnknown: 'Classe non reconnue : « {{name}} ».',
      classLevelInvalid: 'Classe {{name}} ignorée : le niveau {{level}} n’est pas valide.',
      classLevelClamped: 'Classe {{name}} : le niveau {{level}} est ramené au maximum ({{max}}).',
      xpUnreadable: 'Points d’expérience non lus : « {{value}} ».',
      coinUnreadable: 'Pièces {{coin}} non lues : « {{value}} ».',
      alignmentUnknown: 'Alignement non reconnu : {{value}}.',
      speedUnknown: 'Vitesse non reconnue : {{value}}.',
      slotOverride:
        'Emplacements de niveau {{level}} : {{sheet}} sur la fiche (le calcul donnerait {{computed}}), la valeur de la fiche est conservée.',
      spellNoLevel: 'Sort dont le niveau n’a pas été trouvé : {{name}}.',
      spellDuplicate: '{{count}} sorts figurent deux fois (sorts de domaine) : gardés une fois, toujours préparés.',
      spellClassUnknown: 'Classe d’incantation non reconnue : {{name}}.',
      attackNoBonus: 'Attaque sans bonus : {{name}}.',
    },
    spells: {
      toAdd: '{{count}} à ajouter',
      none: 'Aucun sort sur cette fiche.',
      found: 'Reconnus',
      foundHint: 'Ces sorts seront ajoutés au personnage.',
      toChoose: 'À choisir',
      toChooseHint: 'Plusieurs sorts correspondent, ou le nom diffère un peu : choisissez le bon.',
      notFound: 'Non trouvés',
      notFoundHint: 'Absents du grimoire. Ignorez-les, ou gardez leur nom dans les notes.',
      looseMatch: 'Nom proche',
      skip: 'Ignorer',
      keepNote: 'Garder en note',
      chooseTitle: 'Choisir le sort',
      skipOption: 'Ignorer ce sort',
      change: 'Changer',
      choiceLabel: '{{name}} : {{choice}}',
      noteHeading: 'Sorts non reconnus à l’import :',
    },
    action: { edit: 'Modifier avant d’enregistrer', save: 'Enregistrer', saving: 'Enregistrement…' },
    saveFailed: 'Impossible d’enregistrer le personnage.',
    saveIncomplete: 'La fiche importée est incomplète : complétez-la dans le formulaire.',
  },
};
