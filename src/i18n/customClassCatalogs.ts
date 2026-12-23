/** The user's own classes: form, page, deletion. Merged into `Catalog` (catalogs.ts). The app addresses the user as « vous ». */
import type { CasterProgression } from '../rules/classes';

export interface CustomClassCatalogText {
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
    spellAbility: string;
    spellAbilityRequired: string;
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
  customClass: {
    kind: 'Class',
    unknown: 'Unknown class',
    create: 'Create a class',
    newTitle: 'New class',
    editTitle: 'Edit class',
    savesHint: 'Two at most.',
    skillCount: 'Skills to choose',
    skillsHint: 'The skills to choose from. None selected: any skill.',
    freeTextHint: 'For your reference: nothing is filled in on the sheet.',
    progression: { none: 'None', half: 'Half', full: 'Full', pact: 'Pact' },
    progressionHint: {
      none: 'No spell slots.',
      half: 'Spell slots of a Paladin or a Ranger.',
      full: 'Spell slots of a Wizard or a Cleric.',
      pact: 'Pact Magic slots, as a Warlock: they come back on a Short Rest.',
    },
    spellAbility: 'Spellcasting ability',
    spellAbilityRequired: 'Choose the spellcasting ability.',
    subclassLevel: 'Subclass level',
    noSubclass: 'No subclass yet.',
    createSubclass: 'Create a subclass',
    delete: 'Delete this class',
    inUse: 'This class is used, so it cannot be deleted.',
    usedByCharacters: 'Characters: {{list}}',
    usedBySpells: 'Spells: {{list}}',
    usedBySubclasses: 'Subclasses: {{list}}',
    inUseHint: 'Give these characters another class, remove the class from these spells, or delete these subclasses first.',
    deleteUnused: 'No character, spell or subclass uses it.',
    saveError: 'The class could not be saved.',
    deleteError: 'The class could not be deleted.',
  },
};

export const frCustomClass: CustomClassCatalogText = {
  customClass: {
    kind: 'Classe',
    unknown: 'Classe inconnue',
    create: 'Créer une classe',
    newTitle: 'Nouvelle classe',
    editTitle: 'Modifier la classe',
    savesHint: 'Deux au maximum.',
    skillCount: 'Compétences à choisir',
    skillsHint: 'Les compétences parmi lesquelles choisir. Aucune sélection : toutes au choix.',
    freeTextHint: 'Pour mémoire : rien n’est rempli sur la fiche.',
    progression: { none: 'Aucune', half: 'Demie', full: 'Complète', pact: 'Pacte' },
    progressionHint: {
      none: 'Pas d’emplacements de sort.',
      half: 'Les emplacements de sort d’un paladin ou d’un rôdeur.',
      full: 'Les emplacements de sort d’un magicien ou d’un clerc.',
      pact: 'Les emplacements de magie de pacte, comme un occultiste : ils reviennent après un repos court.',
    },
    spellAbility: 'Caractéristique d’incantation',
    spellAbilityRequired: 'Choisissez la caractéristique d’incantation.',
    subclassLevel: 'Niveau de la sous-classe',
    noSubclass: 'Aucune sous-classe pour l’instant.',
    createSubclass: 'Créer une sous-classe',
    delete: 'Supprimer cette classe',
    inUse: 'Cette classe est utilisée : vous ne pouvez pas la supprimer.',
    usedByCharacters: 'Personnages : {{list}}',
    usedBySpells: 'Sorts : {{list}}',
    usedBySubclasses: 'Sous-classes : {{list}}',
    inUseHint: 'Donnez d’abord une autre classe à ces personnages, retirez la classe de ces sorts ou supprimez ces sous-classes.',
    deleteUnused: 'Aucun personnage, sort ou sous-classe ne l’utilise.',
    saveError: 'La classe n’a pas pu être enregistrée.',
    deleteError: 'La classe n’a pas pu être supprimée.',
  },
};
