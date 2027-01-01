/** The user's own classes: form, page, deletion. Merged into `Catalog` (catalogs.ts). The app addresses the user as « vous ». */
import type { CasterProgression } from '../rules/classes';
import type { BonusWeapons } from '../rules/featureBonus';

export interface CustomClassCatalogText {
  /** What a feature of the user adds to the attacks. */
  featureBonus: Record<'title' | 'none' | 'damage' | 'attack' | 'count' | 'flat' | 'every' | 'everyNever' | 'everyDie' | 'everyPoint' | 'ability' | 'typeOfWeapon' | 'weapons' | 'always', string> & {
    weaponsOf: Record<BonusWeapons, string>;
  };
  customClass: {
    /** The kind, next to "Species", "Background"… */
    kind: string;
    /** Name of a class that no longer exists. */
    unknown: string;
    create: string;
    newTitle: string;
    editTitle: string;
    savesHint: string;
    skillCount: string;
    skillsHint: string;
    freeTextHint: string;
    progression: Record<CasterProgression, string>;
    progressionHint: Record<CasterProgression, string>;
    slots: string;
    slotsHint: string;
    slotsOwnHint: string;
    slotsUsual: string;
    slotsOwn: string;
    /** On the page of the class. */
    slotsOwnOf: string;
    spellAbility: string;
    spellAbilityRequired: string;
    unarmored: string;
    unarmoredHint: string;
    unarmoredUsual: string;
    unarmoredOwn: string;
    unarmoredBase: string;
    unarmoredAbilities: string;
    resource: string;
    resourceHint: string;
    resourceNone: string;
    resourceOwn: string;
    resourceNameFr: string;
    resourceNameEn: string;
    resourceMax: string;
    resourcePerLevel: string;
    resourceFixed: string;
    resourceAmountPerLevel: string;
    resourceAmount: string;
    resourceLevel: string;
    resourcePerLevelOf: string;
    resourceFixedOf: string;
    subclassLevel: string;
    noSubclass: string;
    createSubclass: string;
    delete: string;
    inUse: string;
    /** `{{list}}`: names. */
    usedByCharacters: string;
    usedBySpells: string;
    usedBySubclasses: string;
    inUseHint: string;
    deleteUnused: string;
    saveError: string;
    deleteError: string;
  };
}

export const enCustomClass: CustomClassCatalogText = {
  featureBonus: {
    title: 'Bonus to attacks',
    none: 'None',
    damage: 'Damage',
    attack: 'To hit',
    count: 'Dice',
    flat: 'Fixed bonus',
    every: 'Grows every … levels',
    everyNever: 'Does not grow',
    everyDie: 'One more die every {{every}} levels',
    everyPoint: '+1 every {{every}} levels',
    ability: 'Modifier added',
    typeOfWeapon: 'Same as the weapon',
    weapons: 'With which attacks',
    weaponsOf: { any: 'All', melee: 'Melee', ranged: 'Ranged', sneak: 'Finesse or ranged' },
    always: 'Counted on every attack, without choosing it',
  },
  customClass: {
    kind: 'Class',
    unknown: 'Unknown class',
    create: 'Create a class',
    newTitle: 'New class',
    editTitle: 'Edit class',
    savesHint: 'Two at most.',
    skillCount: 'Skills to choose',
    skillsHint: 'The skills to choose from. None selected: any skill.',
    freeTextHint: 'Guided creation copies them onto the sheet. Otherwise, they are for your reference.',
    progression: { none: 'None', half: 'Half', full: 'Full', pact: 'Pact' },
    progressionHint: {
      none: 'No spell slots.',
      half: 'Spell slots of a Paladin or a Ranger.',
      full: 'Spell slots of a Wizard or a Cleric.',
      pact: 'Pact Magic slots, as a Warlock: they come back on a Short Rest.',
    },
    slots: 'Spell slots',
    slotsHint: 'Choose "My own" to edit them level by level.',
    slotsOwnHint:
      'At each class level, one digit per spell level: 432 is 4 slots of level 1, 3 of level 2 and 2 of level 3. The Half table already starts at level 1, as the Artificer’s. With another class that has spell slots, the multiclass table applies.',
    slotsUsual: 'Usual',
    slotsOwn: 'My own',
    slotsOwnOf: 'custom slots',
    spellAbility: 'Spellcasting ability',
    spellAbilityRequired: 'Choose the spellcasting ability.',
    unarmored: 'Unarmored defense',
    unarmoredHint: 'The Armor Class is computed from it. With armor, type the total on the sheet.',
    unarmoredUsual: 'Usual (10 + Dex)',
    unarmoredOwn: 'Special',
    unarmoredBase: 'Base',
    unarmoredAbilities: 'Modifiers added',
    resource: 'Resource',
    resourceHint: 'Points to spend in play mode, like Ki. The features of the class can cost some.',
    resourceNone: 'None',
    resourceOwn: 'Points',
    resourceNameFr: 'Name of the points (French)',
    resourceNameEn: 'Name of the points (English)',
    resourceMax: 'Maximum',
    resourcePerLevel: 'By level',
    resourceFixed: 'Fixed',
    resourceAmountPerLevel: 'Points per level',
    resourceAmount: 'Points',
    resourceLevel: 'From level',
    resourcePerLevelOf: '{{amount}} per level',
    resourceFixedOf: '{{amount}} points',
    subclassLevel: 'Subclass level',
    noSubclass: 'No subclass yet.',
    createSubclass: 'Create a subclass',
    delete: 'Delete this class',
    inUse: 'This class is used, so it cannot be deleted.',
    usedByCharacters: 'Characters: {{list}}',
    usedBySpells: 'Spells: {{list}}',
    usedBySubclasses: 'Subclasses: {{list}}',
    inUseHint: 'Give these characters another class, remove the class from these spells, or delete these subclasses first. A subclass of another class may only use its spell list: then choose another list.',
    deleteUnused: 'No character, spell or subclass uses it.',
    saveError: 'The class could not be saved.',
    deleteError: 'The class could not be deleted.',
  },
};

export const frCustomClass: CustomClassCatalogText = {
  featureBonus: {
    title: 'Bonus aux attaques',
    none: 'Aucun',
    damage: 'Dégâts',
    attack: 'Toucher',
    count: 'Dés',
    flat: 'Bonus fixe',
    every: 'Augmente tous les … niveaux',
    everyNever: 'N’augmente pas',
    everyDie: 'Un dé de plus tous les {{every}} niveaux',
    everyPoint: '+1 tous les {{every}} niveaux',
    ability: 'Modificateur ajouté',
    typeOfWeapon: 'Celui de l’arme',
    weapons: 'Avec quelles attaques',
    weaponsOf: { any: 'Toutes', melee: 'Corps à corps', ranged: 'À distance', sneak: 'Finesse ou distance' },
    always: 'Compté à chaque attaque, sans avoir à le choisir',
  },
  customClass: {
    kind: 'Classe',
    unknown: 'Classe inconnue',
    create: 'Créer une classe',
    newTitle: 'Nouvelle classe',
    editTitle: 'Modifier la classe',
    savesHint: 'Deux au maximum.',
    skillCount: 'Compétences à choisir',
    skillsHint: 'Les compétences parmi lesquelles choisir. Aucune sélection : toutes au choix.',
    freeTextHint: 'La création guidée les recopie sur la fiche. Sinon, ils sont là pour mémoire.',
    progression: { none: 'Aucune', half: 'Demie', full: 'Complète', pact: 'Pacte' },
    progressionHint: {
      none: 'Pas d’emplacements de sort.',
      half: 'Les emplacements de sort d’un paladin ou d’un rôdeur.',
      full: 'Les emplacements de sort d’un magicien ou d’un clerc.',
      pact: 'Les emplacements de magie de pacte, comme un occultiste : ils reviennent après un repos court.',
    },
    slots: 'Emplacements de sort',
    slotsHint: 'Choisissez « Personnalisés » pour les modifier niveau par niveau.',
    slotsOwnHint:
      'À chaque niveau de classe, un chiffre par niveau de sort : 432 donne 4 emplacements de niveau 1, 3 de niveau 2 et 2 de niveau 3. Le tableau « Demie » commence déjà au niveau 1, comme celui de l’artificier. Avec une autre classe qui a des emplacements, la table de multiclassage s’applique.',
    slotsUsual: 'Habituels',
    slotsOwn: 'Personnalisés',
    slotsOwnOf: 'emplacements personnalisés',
    spellAbility: 'Caractéristique d’incantation',
    spellAbilityRequired: 'Choisissez la caractéristique d’incantation.',
    unarmored: 'Défense sans armure',
    unarmoredHint: 'La classe d’armure se calcule avec. Avec une armure, saisissez le total sur la fiche.',
    unarmoredUsual: 'Normale (10 + Dex)',
    unarmoredOwn: 'Spéciale',
    unarmoredBase: 'Base',
    unarmoredAbilities: 'Modificateurs ajoutés',
    resource: 'Ressource',
    resourceHint: 'Des points à dépenser dans le mode Jeu, comme le ki. Les capacités de la classe peuvent en coûter.',
    resourceNone: 'Aucune',
    resourceOwn: 'Des points',
    resourceNameFr: 'Nom des points (français)',
    resourceNameEn: 'Nom des points (anglais)',
    resourceMax: 'Maximum',
    resourcePerLevel: 'Selon le niveau',
    resourceFixed: 'Fixe',
    resourceAmountPerLevel: 'Points par niveau',
    resourceAmount: 'Points',
    resourceLevel: 'À partir du niveau',
    resourcePerLevelOf: '{{amount}} par niveau',
    resourceFixedOf: '{{amount}} points',
    subclassLevel: 'Niveau de la sous-classe',
    noSubclass: 'Aucune sous-classe pour l’instant.',
    createSubclass: 'Créer une sous-classe',
    delete: 'Supprimer cette classe',
    inUse: 'Cette classe est utilisée : vous ne pouvez pas la supprimer.',
    usedByCharacters: 'Personnages : {{list}}',
    usedBySpells: 'Sorts : {{list}}',
    usedBySubclasses: 'Sous-classes : {{list}}',
    inUseHint: 'Donnez d’abord une autre classe à ces personnages, retirez la classe de ces sorts ou supprimez ces sous-classes. Une sous-classe d’une autre classe peut n’utiliser que sa liste de sorts : choisissez-en alors une autre.',
    deleteUnused: 'Aucun personnage, sort ou sous-classe ne l’utilise.',
    saveError: 'La classe n’a pas pu être enregistrée.',
    deleteError: 'La classe n’a pas pu être supprimée.',
  },
};
