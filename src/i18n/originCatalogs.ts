/**
 * Origin and subclass pickers: species (2024) or race (2014) and its option,
 * background, subclass, and the user's own options. Merged into `Catalog`
 * (catalogs.ts). The catalog text itself (names, traits, features) comes from
 * `src/data/srd-origins.json`, already in both languages.
 *
 * French terms of the French SRD 5.2.1 (« Espèce », « Lignage », « Héritage »,
 * « Ascendance », « Historique », « Don d’origine », tailles « P » et « M »,
 * dégâts d’acide, de froid, de feu, de foudre, de poison) and of the French
 * SRD 5.1 (« Race », « sous-race »). The app addresses the user as « vous ».
 */
import type { SizeCategory, SpeciesOptionKind } from '../data/origins';
import type { CustomOriginKind } from '../db/customOrigins';

/** Draconic ancestry damage types of the catalog. */
export const ORIGIN_DAMAGE_TYPES = ['acid', 'cold', 'fire', 'lightning', 'poison'] as const;
export type OriginDamageType = (typeof ORIGIN_DAMAGE_TYPES)[number];

type CountText = { one: string; many: string };

export interface OriginCatalogText {
  origins: {
    /** Field labels and empty values in the character form. */
    field: {
      species: string;
      race: string;
      background: string;
      subclass: string;
      chooseSpecies: string;
      chooseRace: string;
      chooseBackground: string;
      chooseSubclass: string;
      /** Shown under a value typed or imported as text, not linked to the catalog. */
      freeText: string;
      customHint: string;
      clear: string;
      /** `{{field}}` is the field label. */
      clearLabel: string;
      /** `{{field}}` and `{{value}}`. */
      openLabel: string;
      subclassNeedsClass: string;
      /** `{{text}}`: what the sheet said, shown under a field that says something else. */
      original: string;
      restore: string;
      /** `{{field}}` and `{{text}}`. */
      restoreLabel: string;
      /** Sheet shown when clearing a choice that replaced the sheet's text. `{{field}}`. */
      clearTitle: string;
      /** `{{text}}`. */
      clearRestore: string;
      clearEmpty: string;
      cancel: string;
    };
    /** Picker titles. */
    title: {
      species: string;
      race: string;
      background: string;
      /** `{{class}}`. */
      subclass: string;
    };
    /** One paragraph on top of each picker, for a first character. */
    intro: {
      species: string;
      race: string;
      background2024: string;
      background2014: string;
      subclass: string;
    };
    searchPlaceholder: string;
    searchLabel: string;
    /** `{{edition}}`. */
    showOtherEdition: string;
    /** `{{count}}` entries of the other edition match. */
    otherEditionCount: CountText;
    current: string;
    noResultTitle: string;
    noResultBody: string;
    createTitle: string;
    createBody: string;
    /** `{{name}}`: the free text of an imported sheet, offered as the name of a new option. */
    createFromText: string;
    loadError: string;
    retry: string;
    size: Record<SizeCategory, string>;
    /** `{{sizes}}` is "M" or "M or S". */
    sizeLine: string;
    sizeOr: string;
    /** `{{feat}}`. */
    featLine: string;
    /** `{{category}}` and `{{level}}`. */
    subclassLine: string;
    optionCount: Record<SpeciesOptionKind, CountText>;
    /** Options of a species of no known kind (only the user's own ones). */
    optionCountGeneric: CountText;
    /** The options listed under a species in the picker. */
    family: {
      /** `{{name}}` is the species, `{{options}}` the count ("3 lineages"). */
      toggleLabel: string;
      hintFold: string;
      hintUnfold: string;
    };
    /** Mention on the entry that matches the free text of the sheet. */
    matchesSheet: string;
    /** Singular name of an option kind, as a section title ("Lineage"). */
    optionKind: Record<SpeciesOptionKind, string>;
    /** Verb phrase for choosing one ("Choose a lineage"). */
    chooseOption: Record<SpeciesOptionKind, string>;
    noOptionYet: string;
    createOption: string;
    damageType: Record<OriginDamageType, string>;
    /** `{{type}}`. */
    damageLine: string;
    /** `{{speed}}` with its unit. */
    speedLine: string;
    /** Options of the official index (outside the SRD) and the short summaries (digests) of any entry. */
    official: {
      /** Short badge on a card. */
      badge: string;
      /** The one-line statement of the detail page. */
      label: string;
      /** `{{book}}`. */
      book: string;
      digestTitle: string;
      digestNote: string;
      idea: string;
      pros: string;
      cons: string;
      fullTextTitle: string;
      fullTextSlot: string;
      /** Filter by tier, shown when a list is long. */
      hide: string;
      hideHint: string;
      filter: { label: string; all: string; srd: string; index: string; custom: string };
    };
    detail: {
      levelFact: string;
      sizeFact: string;
      speedFact: string;
      abilityFact: string;
      /** `{{amount}}` and `{{count}}`: "+1 to two other abilities of your choice". */
      abilityChoice: CountText;
      /** `{{abilities}}` that cannot be picked. */
      abilityExcept: string;
      traits: string;
      description: string;
      spells: string;
      /** `{{level}}` is the character level that unlocks the spell. */
      spellAtLevel: string;
      spellCantrip: string;
      abilityOptions: string;
      abilityOptionsHint: string;
      originFeat: string;
      /** `{{feat}}` and `{{list}}` (Magic Initiate: cleric, druid, wizard). */
      featVariant: string;
      skills: string;
      tools: string;
      toolChoice: string;
      equipment: string;
      languages: CountText;
      feature: string;
      suggestions: string;
      /** `{{level}}`. */
      gainedAt: string;
      /** `{{level}}`. */
      levelHeader: string;
      gained: string;
      upcoming: string;
      /** `{{class}}` and `{{level}}`: the class level of the character. */
      classLevel: string;
      /** `{{count}}` features gained at that level. */
      gainedCount: CountText;
      /** `{{level}}`: the class is below the subclass level. */
      notYet: string;
      noDescription: string;
      custom: string;
      choose: string;
      /** `{{name}}`. */
      chooseNamed: string;
      edit: string;
      notFoundTitle: string;
      notFoundBody: string;
      fallbackNote: string;
    };
    /** "My options", opened from the settings. */
    manage: {
      title: string;
      settingsSection: string;
      settingsHint: string;
      intro: string;
      create: string;
      chooseKind: string;
      chooseClass: string;
      chooseSpecies: string;
      species: string;
      backgrounds: string;
      subclasses: string;
      spell: string;
      spells: string;
      unknownSpecies: string;
      unused: string;
      used: CountText;
      emptyTitle: string;
      emptyBody: string;
      noResultBody: string;
    };
    /** What one of the user's subclasses gives to cast. */
    magic: {
      casting: string;
      castingNone: string;
      castingThird: string;
      castingHint: string;
      castingThirdHint: string;
      list: string;
      slotsFrom: string;
      spells: string;
      spellsHint: string;
      speciesSpells: string;
      speciesSpellsHint: string;
      bonuses: string;
      bonusesHint: string;
      addSpell: string;
      /** `{{name}}`. */
      removeSpell: string;
    };
    customForm: {
      newTitle: string;
      editTitle: string;
      kind: Record<CustomOriginKind, string>;
      /** `{{kind}}` and `{{parent}}`: "Lineage of Elf". */
      optionOf: string;
      /** `{{class}}`. */
      subclassOf: string;
      nameFr: string;
      nameEn: string;
      descriptionFr: string;
      descriptionEn: string;
      namesHint: string;
      descriptionHint: string;
      features: string;
      featuresHint: string;
      addFeature: string;
      removeFeature: string;
      otherLanguage: string;
      skills: string;
      skillsHint: string;
      edition: string;
      editionBoth: string;
      editionHint: string;
      nameRequired: string;
      save: string;
      saveAndChoose: string;
      cancel: string;
      saving: string;
      saveError: string;
      delete: string;
      /** `{{name}}`. */
      deleteTitle: string;
      deleteUnused: string;
      /** `{{count}}` characters. */
      deleteUsed: CountText;
      /** `{{count}}` custom options under this species. */
      deleteChildren: CountText;
      deleteConfirm: string;
      deleteKeepName: string;
      deleteError: string;
    };
  };
}

export const enOrigins: OriginCatalogText = {
  origins: {
    field: {
      species: 'Species',
      race: 'Race',
      background: 'Background',
      subclass: 'Subclass',
      chooseSpecies: 'Choose a species',
      chooseRace: 'Choose a race',
      chooseBackground: 'Choose a background',
      chooseSubclass: 'Choose a subclass',
      freeText: 'As written on the sheet, not linked to the catalog',
      customHint: 'Your own option',
      clear: 'Clear',
      clearLabel: 'Clear the {{field}}',
      openLabel: '{{field}}: {{value}}',
      subclassNeedsClass: 'Choose the class first',
      original: 'On the original sheet: {{text}}',
      restore: 'Restore',
      restoreLabel: '{{field}}: go back to “{{text}}”',
      clearTitle: 'Clear the {{field}}?',
      clearRestore: 'Go back to “{{text}}”',
      clearEmpty: 'Leave empty',
      cancel: 'Cancel',
    },
    title: {
      species: 'Species',
      race: 'Race',
      background: 'Background',
      subclass: '{{class}} subclass',
    },
    intro: {
      species:
        'Your species gives your character innate traits: size, speed, special senses, sometimes spells. Tap a card to read everything before choosing.',
      race: 'Your race gives your character innate traits and ability score increases. Tap a card to read everything before choosing.',
      background2024:
        'Your background is what your character did before adventuring. It gives three abilities to raise, an Origin feat, two skills, a tool and starting equipment.',
      background2014: 'Your background is what your character did before adventuring. It gives skills, languages or tools, equipment and a feature.',
      subclass: 'A subclass specialises your class. Its features come at the levels shown on each card.',
    },
    searchPlaceholder: 'Search by name',
    searchLabel: 'Search by name, in English or French',
    showOtherEdition: 'Also show the {{edition}} rules',
    otherEditionCount: { one: '1 more', many: '{{count}} more' },
    current: 'Current choice',
    noResultTitle: 'Nothing found',
    noResultBody: 'Try another name, or create your own option.',
    createTitle: 'Other: create an option',
    createBody: 'For anything the SRD does not include: your own option, with its name and description, reusable for all your characters.',
    createFromText: 'Create “{{name}}” as your own option',
    loadError: 'The list could not be loaded.',
    retry: 'Retry',
    size: { small: 'Small', medium: 'Medium' },
    sizeLine: 'Size {{sizes}}',
    sizeOr: ' or ',
    featLine: 'Feat: {{feat}}',
    subclassLine: '{{category}} · level {{level}}',
    optionCountGeneric: { one: '1 option', many: '{{count}} options' },
    family: {
      toggleLabel: '{{name}}, {{options}}',
      hintFold: 'Hides the options',
      hintUnfold: 'Shows the options',
    },
    matchesSheet: 'Matches your sheet',
    optionCount: {
      lineage: { one: '1 lineage', many: '{{count}} lineages' },
      legacy: { one: '1 legacy', many: '{{count}} legacies' },
      ancestry: { one: '1 ancestry', many: '{{count}} ancestries' },
      subrace: { one: '1 subrace', many: '{{count}} subraces' },
    },
    optionKind: { lineage: 'Lineage', legacy: 'Legacy', ancestry: 'Ancestry', subrace: 'Subrace' },
    chooseOption: {
      lineage: 'Choose a lineage',
      legacy: 'Choose a legacy',
      ancestry: 'Choose an ancestry',
      subrace: 'Choose a subrace',
    },
    noOptionYet: 'None chosen yet: you can come back to it later.',
    createOption: 'Create your own option',
    damageType: { acid: 'Acid', cold: 'Cold', fire: 'Fire', lightning: 'Lightning', poison: 'Poison' },
    damageLine: 'Damage type: {{type}}',
    speedLine: 'Speed: {{speed}}',
    official: {
      badge: 'Non-SRD',
      label: 'Official option, not in the SRD',
      book: 'Book: {{book}}',
      digestTitle: 'At a glance',
      digestNote: 'Summary written for Lorekeeper',
      idea: 'The idea',
      pros: 'Strengths',
      cons: 'Drawbacks',
      fullTextTitle: 'Full text',
      fullTextSlot:
        'The rules text of this option is not included in Lorekeeper. A way to add it from your own sources is planned.',
      hide: 'Hide the non-SRD options',
      hideHint: 'Official options the app only has the name and a summary of, without their features. What a character already has stays.',
      filter: { label: 'Show', all: 'All', srd: 'SRD', index: 'Non-SRD', custom: 'Mine' },
    },
    detail: {
      levelFact: 'Level',
      sizeFact: 'Size',
      speedFact: 'Speed',
      abilityFact: 'Ability scores',
      abilityChoice: {
        one: '+{{amount}} to one other ability of your choice',
        many: '+{{amount}} to {{count}} other abilities of your choice',
      },
      abilityExcept: 'not {{abilities}}',
      traits: 'Traits',
      description: 'Description',
      spells: 'Spells granted',
      spellAtLevel: 'Character level {{level}}',
      spellCantrip: 'From level 1',
      abilityOptions: 'Ability scores',
      abilityOptionsHint: '+2 to one and +1 to another, or +1 to all three. Applied when you create the character.',
      originFeat: 'Origin feat',
      featVariant: '{{feat}} ({{list}})',
      skills: 'Skill proficiencies',
      tools: 'Tool proficiency',
      toolChoice: 'Your choice',
      equipment: 'Equipment',
      languages: { one: 'One language of your choice', many: '{{count}} languages of your choice' },
      feature: 'Feature',
      suggestions: 'Suggested characteristics',
      gainedAt: 'Chosen at level {{level}}',
      levelHeader: 'Level {{level}}',
      gained: 'Gained',
      upcoming: 'Later',
      classLevel: '{{class}} level {{level}}',
      gainedCount: { one: '1 feature gained so far', many: '{{count}} features gained so far' },
      notYet: 'You will gain it at level {{level}}.',
      noDescription: 'No description.',
      custom: 'Your own option',
      choose: 'Choose',
      chooseNamed: 'Choose {{name}}',
      edit: 'Edit',
      notFoundTitle: 'Option not found',
      notFoundBody: 'It may have been deleted.',
      fallbackNote: 'Not available in English: shown in French.',
    },
    manage: {
      title: 'My options',
      settingsSection: 'Content',
      settingsHint: 'Species, backgrounds, classes, subclasses and spells you created',
      intro: 'The options you created, for all your characters. Tap one to edit or delete it.',
      create: 'Create an option',
      chooseKind: 'What do you want to create?',
      chooseClass: 'For which class?',
      chooseSpecies: 'For which species?',
      species: 'Species and their options',
      backgrounds: 'Backgrounds',
      subclasses: 'Subclasses',
      spell: 'Spell',
      spells: 'Spells',
      unknownSpecies: 'Species no longer in the catalog',
      unused: 'Not used by any character',
      used: { one: 'Used by 1 character', many: 'Used by {{count}} characters' },
      emptyTitle: 'No option yet',
      emptyBody: 'Create what the SRD does not include: a species, a background, a class, a subclass, a spell. You can then choose it for any character.',
      noResultBody: 'Try another name.',
    },
    magic: {
      casting: 'Spellcasting',
      castingNone: 'None',
      castingThird: 'One third',
      castingHint: 'Choose "One third" for a subclass that casts spells although its class does not.',
      castingThirdHint:
        'Spell slots from class level 3, fewer than those of a Wizard. The character then picks its spells on its sheet, from the list chosen here.',
      list: 'Spell list',
      slotsFrom: 'From class level 3',
      spells: 'Spells always prepared',
      spellsHint:
        'The subclass gives each one at a class level, like the spells of a domain or an oath. They appear on their own on the sheet and in play mode, and do not count among the prepared spells.',
      speciesSpells: 'Spells granted',
      speciesSpellsHint: 'They appear on the sheet and in play mode once the character has the level, without counting in the prepared spells.',
      bonuses: 'Ability increases',
      bonusesHint: 'The 2014 guided creation applies them. With none, it asks the player to type them.',
      addSpell: 'Add a spell',
      removeSpell: 'Remove {{name}}',
    },
    customForm: {
      newTitle: 'New option',
      editTitle: 'Edit option',
      kind: { species: 'Species', species_option: 'Species option', background: 'Background', subclass: 'Subclass' },
      optionOf: '{{kind}} of {{parent}}',
      subclassOf: '{{class}} subclass',
      nameFr: 'Name in French',
      nameEn: 'Name in English',
      descriptionFr: 'Description in French',
      descriptionEn: 'Description in English',
      namesHint: 'At least one name. A missing language shows the other one.',
      descriptionHint: 'One paragraph per line. Start a line with “• ” for a list item.',
      features: 'Features',
      featuresHint: 'They appear on the sheet when the character reaches their level. Those with a number of uses are counted in play mode.',
      addFeature: 'Add a feature',
      removeFeature: 'Remove this feature',
      otherLanguage: 'Other language',
      skills: 'Skills given',
      skillsHint: 'Optional. Guided creation gives them to the character.',
      edition: 'Rules',
      editionBoth: 'Both',
      editionHint: 'Which characters see it in the list: 2024, 2014 or both.',
      nameRequired: 'Enter a name in at least one language.',
      save: 'Save',
      saveAndChoose: 'Save and choose',
      cancel: 'Cancel',
      saving: 'Saving…',
      saveError: 'The option could not be saved.',
      delete: 'Delete this option',
      deleteTitle: 'Delete “{{name}}”?',
      deleteUnused: 'No character uses it.',
      deleteUsed: {
        one: '1 character uses it. Its sheet will keep the name as plain text.',
        many: '{{count}} characters use it. Their sheets will keep the name as plain text.',
      },
      deleteChildren: {
        one: 'It still has 1 option of its own. Delete that one first.',
        many: 'It still has {{count}} options of its own. Delete those first.',
      },
      deleteConfirm: 'Delete',
      deleteKeepName: 'Delete, keep the name',
      deleteError: 'The option could not be deleted.',
    },
  },
};

export const frOrigins: OriginCatalogText = {
  origins: {
    field: {
      species: 'Espèce',
      race: 'Race',
      background: 'Historique',
      subclass: 'Sous-classe',
      chooseSpecies: 'Choisir une espèce',
      chooseRace: 'Choisir une race',
      chooseBackground: 'Choisir un historique',
      chooseSubclass: 'Choisir une sous-classe',
      freeText: 'Tel qu’écrit sur la fiche, non relié au catalogue',
      customHint: 'Votre option perso',
      clear: 'Effacer',
      clearLabel: 'Effacer le champ {{field}}',
      openLabel: '{{field}} : {{value}}',
      subclassNeedsClass: 'Choisissez d’abord la classe',
      original: 'Sur la fiche d’origine : {{text}}',
      restore: 'Rétablir',
      restoreLabel: '{{field}} : revenir à « {{text}} »',
      clearTitle: 'Effacer le choix : {{field}}',
      clearRestore: 'Revenir à « {{text}} »',
      clearEmpty: 'Laisser vide',
      cancel: 'Annuler',
    },
    title: {
      species: 'Espèce',
      race: 'Race',
      background: 'Historique',
      subclass: 'Sous-classe ({{class}})',
    },
    intro: {
      species:
        'Votre espèce donne à votre personnage des traits innés : taille, vitesse, sens particuliers, parfois des sorts. Touchez une carte pour tout lire avant de choisir.',
      race: 'Votre race donne à votre personnage des traits innés et des augmentations de caractéristique. Touchez une carte pour tout lire avant de choisir.',
      background2024:
        'Votre historique, c’est ce que faisait votre personnage avant l’aventure. Il propose trois caractéristiques à augmenter, un don d’origine, deux compétences, un outil et un équipement de départ.',
      background2014:
        'Votre historique, c’est ce que faisait votre personnage avant l’aventure. Il donne des compétences, des langues ou des outils, de l’équipement et une capacité.',
      subclass: 'La sous-classe spécialise votre classe. Ses capacités arrivent aux niveaux indiqués sur chaque carte.',
    },
    searchPlaceholder: 'Rechercher par nom',
    searchLabel: 'Rechercher par nom, en français ou en anglais',
    showOtherEdition: 'Afficher aussi les règles {{edition}}',
    otherEditionCount: { one: '1 de plus', many: '{{count}} de plus' },
    current: 'Choix actuel',
    noResultTitle: 'Aucun résultat',
    noResultBody: 'Essayez un autre nom, ou créez votre propre option.',
    createTitle: 'Autre : créer une option',
    createBody:
      'Pour ce que le SRD ne contient pas : votre propre option, avec son nom et sa description, réutilisable pour tous vos personnages.',
    createFromText: 'Créer « {{name}} » comme option perso',
    loadError: 'La liste n’a pas pu être chargée.',
    retry: 'Réessayer',
    size: { small: 'P', medium: 'M' },
    sizeLine: 'Taille {{sizes}}',
    sizeOr: ' ou ',
    featLine: 'Don : {{feat}}',
    subclassLine: '{{category}} · niveau {{level}}',
    optionCountGeneric: { one: '1 option', many: '{{count}} options' },
    family: {
      toggleLabel: '{{name}}, {{options}}',
      hintFold: 'Masque les options',
      hintUnfold: 'Affiche les options',
    },
    matchesSheet: 'Correspond à votre fiche',
    optionCount: {
      lineage: { one: '1 lignage', many: '{{count}} lignages' },
      legacy: { one: '1 héritage', many: '{{count}} héritages' },
      ancestry: { one: '1 ascendance', many: '{{count}} ascendances' },
      subrace: { one: '1 sous-race', many: '{{count}} sous-races' },
    },
    optionKind: { lineage: 'Lignage', legacy: 'Héritage', ancestry: 'Ascendance', subrace: 'Sous-race' },
    chooseOption: {
      lineage: 'Choisissez un lignage',
      legacy: 'Choisissez un héritage',
      ancestry: 'Choisissez une ascendance',
      subrace: 'Choisissez une sous-race',
    },
    noOptionYet: 'Rien de choisi pour l’instant : vous pourrez y revenir plus tard.',
    createOption: 'Créer votre propre option',
    damageType: { acid: 'Acide', cold: 'Froid', fire: 'Feu', lightning: 'Foudre', poison: 'Poison' },
    damageLine: 'Type de dégâts : {{type}}',
    speedLine: 'Vitesse : {{speed}}',
    official: {
      badge: 'Hors SRD',
      label: 'Option officielle, hors SRD',
      book: 'Livre : {{book}}',
      digestTitle: 'En bref',
      digestNote: 'Résumé rédigé pour Lorekeeper',
      idea: 'L’idée',
      pros: 'Avantages',
      cons: 'Inconvénients',
      fullTextTitle: 'Texte complet',
      fullTextSlot:
        'Le texte de règles de cette option n’est pas inclus dans Lorekeeper. Un moyen de l’ajouter depuis vos propres sources est prévu.',
      hide: 'Masquer les options hors SRD',
      hideHint: 'Options officielles dont l’appli n’a que le nom et un résumé, sans les capacités. Ce qu’un personnage a déjà reste.',
      filter: { label: 'Afficher', all: 'Tout', srd: 'SRD', index: 'Hors SRD', custom: 'Perso' },
    },
    detail: {
      levelFact: 'Niveau',
      sizeFact: 'Taille',
      speedFact: 'Vitesse',
      abilityFact: 'Caractéristiques',
      abilityChoice: {
        one: '+{{amount}} à une autre caractéristique au choix',
        many: '+{{amount}} à {{count}} autres caractéristiques au choix',
      },
      abilityExcept: 'sauf {{abilities}}',
      traits: 'Traits',
      description: 'Description',
      spells: 'Sorts accordés',
      spellAtLevel: 'Niveau de personnage {{level}}',
      spellCantrip: 'Dès le niveau 1',
      abilityOptions: 'Caractéristiques',
      abilityOptionsHint: '+2 à l’une et +1 à une autre, ou +1 aux trois. À appliquer à la création du personnage.',
      originFeat: 'Don d’origine',
      featVariant: '{{feat}} ({{list}})',
      skills: 'Maîtrises de compétence',
      tools: 'Maîtrise d’outils',
      toolChoice: 'Au choix',
      equipment: 'Équipement',
      languages: { one: 'Une langue au choix', many: '{{count}} langues au choix' },
      feature: 'Capacité',
      suggestions: 'Caractéristiques suggérées',
      gainedAt: 'Choisie au niveau {{level}}',
      levelHeader: 'Niveau {{level}}',
      gained: 'Acquise',
      upcoming: 'Plus tard',
      classLevel: '{{class}} niveau {{level}}',
      gainedCount: { one: '1 capacité acquise à ce niveau', many: '{{count}} capacités acquises à ce niveau' },
      notYet: 'Vous l’obtiendrez au niveau {{level}}.',
      noDescription: 'Aucune description.',
      custom: 'Votre option perso',
      choose: 'Choisir',
      chooseNamed: 'Choisir : {{name}}',
      edit: 'Modifier',
      notFoundTitle: 'Option introuvable',
      notFoundBody: 'Elle a peut-être été supprimée.',
      fallbackNote: 'Non disponible en français : affiché en anglais.',
    },
    manage: {
      title: 'Mes options perso',
      settingsSection: 'Contenu',
      settingsHint: 'Les espèces, historiques, classes, sous-classes et sorts que vous avez créés',
      intro: 'Les options que vous avez créées, pour tous vos personnages. Touchez-en une pour la modifier ou la supprimer.',
      create: 'Créer une option',
      chooseKind: 'Que voulez-vous créer ?',
      chooseClass: 'Pour quelle classe ?',
      chooseSpecies: 'Pour quelle espèce ?',
      species: 'Espèces et leurs options',
      backgrounds: 'Historiques',
      subclasses: 'Sous-classes',
      spell: 'Sort',
      spells: 'Sorts',
      unknownSpecies: 'Espèce absente du catalogue',
      unused: 'Utilisée par aucun personnage',
      used: { one: 'Utilisée par 1 personnage', many: 'Utilisée par {{count}} personnages' },
      emptyTitle: 'Aucune option pour l’instant',
      emptyBody:
        'Créez ce que le SRD ne contient pas : une espèce, un historique, une classe, une sous-classe, un sort. Vous pourrez ensuite choisir cette option pour n’importe quel personnage.',
      noResultBody: 'Essayez un autre nom.',
    },
    magic: {
      casting: 'Incantation',
      castingNone: 'Aucune',
      castingThird: 'Un tiers',
      castingHint: 'Choisissez « Un tiers » pour une sous-classe qui lance des sorts alors que sa classe n’en lance pas.',
      castingThirdHint:
        'Des emplacements de sort à partir du niveau 3 de la classe, moins nombreux que ceux d’un magicien. Le personnage choisit ensuite ses sorts sur sa fiche, dans la liste indiquée ici.',
      list: 'Liste de sorts',
      slotsFrom: 'À partir du niveau 3 de la classe',
      spells: 'Sorts toujours préparés',
      spellsHint:
        'La sous-classe donne chacun à un niveau de la classe, comme les sorts d’un domaine ou d’un serment. Ils apparaissent d’eux-mêmes sur la fiche et dans le mode Jeu, et ne comptent pas parmi les sorts préparés.',
      speciesSpells: 'Sorts accordés',
      speciesSpellsHint: 'Ils apparaissent sur la fiche et dans le mode Jeu dès que le personnage a le niveau, sans compter dans les sorts préparés.',
      bonuses: 'Bonus aux caractéristiques',
      bonusesHint: 'La création guidée 2014 les applique. Sans aucun bonus, elle demande au joueur de les saisir.',
      addSpell: 'Ajouter un sort',
      removeSpell: 'Retirer {{name}}',
    },
    customForm: {
      newTitle: 'Nouvelle option',
      editTitle: 'Modifier l’option',
      kind: { species: 'Espèce', species_option: 'Option d’espèce', background: 'Historique', subclass: 'Sous-classe' },
      optionOf: '{{kind}} : {{parent}}',
      subclassOf: 'Sous-classe ({{class}})',
      nameFr: 'Nom en français',
      nameEn: 'Nom en anglais',
      descriptionFr: 'Description en français',
      descriptionEn: 'Description en anglais',
      namesHint: 'Au moins un nom. Si une langue manque, l’autre s’affiche.',
      descriptionHint: 'Un paragraphe par ligne. Commencez une ligne par « • » pour une liste.',
      features: 'Capacités',
      featuresHint: 'Elles apparaissent sur la fiche quand le personnage atteint leur niveau. Celles qui ont un nombre d’utilisations se comptent dans le mode Jeu.',
      addFeature: 'Ajouter une capacité',
      removeFeature: 'Retirer cette capacité',
      otherLanguage: 'Autre langue',
      skills: 'Compétences données',
      skillsHint: 'Facultatif. La création guidée les donne au personnage.',
      edition: 'Règles',
      editionBoth: 'Les deux',
      editionHint: 'Les personnages qui la voient dans la liste : 2024, 2014 ou les deux.',
      nameRequired: 'Indiquez un nom dans au moins une langue.',
      save: 'Enregistrer',
      saveAndChoose: 'Enregistrer et choisir',
      cancel: 'Annuler',
      saving: 'Enregistrement…',
      saveError: 'L’option n’a pas pu être enregistrée.',
      delete: 'Supprimer cette option',
      deleteTitle: 'Supprimer « {{name}} » ?',
      deleteUnused: 'Aucun personnage ne l’utilise.',
      deleteUsed: {
        one: '1 personnage l’utilise. Sa fiche gardera le nom en texte libre.',
        many: '{{count}} personnages l’utilisent. Leurs fiches garderont le nom en texte libre.',
      },
      deleteChildren: {
        one: 'Elle a encore 1 option à elle. Supprimez-la d’abord.',
        many: 'Elle a encore {{count}} options à elle. Supprimez-les d’abord.',
      },
      deleteConfirm: 'Supprimer',
      deleteKeepName: 'Supprimer, garder le nom',
      deleteError: 'L’option n’a pas pu être supprimée.',
    },
  },
};
