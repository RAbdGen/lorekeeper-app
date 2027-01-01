/**
 * Creation of a character: the choice between the two modes, the drafts, the guided creation and its steps.
 * Merged into `Catalog` (catalogs.ts). The app addresses the user as « vous ».
 */
import type { UnreadableReason } from '../features/creation/draftJson';
import type { StepId } from '../features/creation/plan';
import type { StepError } from '../features/creation/steps';

export interface CreationCatalog {
  creation: {
    newTitle: string;
    editionTitle: string;
    /** What to do when one does not know: ask the DM. */
    editionHelp: string;
    modeTitle: string;
    guided: { title: string; who: string; why: string; action: string };
    free: { title: string; who: string; why: string; action: string };
    startError: string;
    drafts: {
      title: string;
      /** Drafts are not in the backup file. */
      note: string;
      loadError: string;
      retry: string;
      untitled: string;
      unreadable: string;
      unreadableReason: Record<UnreadableReason, string>;
      /** `{{edition}}` and `{{step}}`. */
      line: string;
      /** `{{date}}`. */
      date: string;
      resume: string;
      /** `{{name}}`. */
      resumeLabel: string;
      /** `{{name}}`. */
      deleteLabel: string;
      /** `{{name}}`. */
      deleteTitle: string;
      deleteBody: string;
      deleteUnreadableBody: string;
      deleteConfirm: string;
      deleteError: string;
      cancel: string;
    };
    guidedTitle: string;
    notFoundTitle: string;
    notFoundBody: string;
    loadError: string;
    back: string;
    /** `{{index}}`, `{{count}}`. */
    progress: string;
    /** Read by screen readers: `{{index}}`, `{{count}}`, `{{step}}`. */
    progressLabel: string;
    previous: string;
    next: string;
    quit: string;
    saveError: string;
    retrySave: string;
    exit: { title: string; body: string; stay: string; leave: string; error: string; leaveAnyway: string };
    step: Record<StepId, string>;
    error: Record<StepError, string>;
    /** `options`: `{{name}}`. */
    species: { intro: string; introRace: string; options: string; skillTitle: string; skillHint: string };
    background: { intro2024: string; intro2014: string };
    alignment: { intro: string; none: string; noneHint: string };
    identity: { intro: string; introPersona: string };
    guide: {
      class: {
        intro: string;
        levelTitle: string;
        levelHelp: string;
        saves: string;
        /** 2014: `{{die}}`, `{{list}}`. */
        card2014: string;
        /** 2014: why the level is 1 and where the class features go. */
        note2014: string;
      };
      classChoices: {
        intro: string;
        skillsTitle: string;
        /** `{{picked}}`, `{{count}}`. */
        skillsCount: string;
        /** 2014: the skills the race lets pick (Half-Elf). */
        raceSkillsTitle: string;
        /** `{{picked}}`, `{{count}}`. */
        raceSkillsCount: string;
        acquiredTitle: string;
        /** One line per origin of skills already held; `{{list}}`. */
        acquired: { background: string; species: string; race: string };
        /** `{{picked}}`, `{{count}}`. */
        pickCount: string;
        requires: string;
        notGuided: string;
        notGuided2014: string;
        /** One of the user's own classes that has no skill to pick. */
        noSkills: string;
      };
      /** `none`: a class of the user without any subclass. */
      subclass: { intro: string; none: string };
      featAndTool: {
        intro: string;
        featTitle: string;
        noFeat: string;
        toolTitle: string;
        toolFixed: string;
        toolChoice: string;
        toolChoiceHelp: string;
        toolOptional: string;
        magicInitiate: string;
      };
      languages: { intro: string; common: string; commonBody: string; count: string };
      attacks: { intro: string; /** `{{list}}`. */ given: string; simple: string; martial: string };
      equipment: {
        intro: string;
        classTitle: string;
        backgroundTitle: string;
        /** `{{id}}`: A, B or C. */
        package: string;
        /** `{{gold}}`. */
        goldOnly: string;
        /** `{{gold}}`. */
        gold: string;
        noItems: string;
        customBackground: string;
        /** One of the user's own classes has no package. */
        customClass: string;
        /** `{{class}}`, `{{background}}`, `{{gold}}`. */
        summary: string;
        saved: string;
      };
      raceBonuses: {
        intro: string;
        fixedTitle: string;
        /** `{{list}}`. */
        fixed: string;
        noFixed: string;
        /** `{{count}}`, `{{amount}}`, `{{picked}}`, `{{except}}`. */
        pickTitle: string;
        pickExcept: string;
        freeTitle: string;
        freeHelp: string;
        /** The race is known, its subrace is not. */
        subraceTitle: string;
        subraceHelp: string;
        /** `{{name}}`. */
        increase: string;
        decrease: string;
      };
      abilities: {
        intro: string;
        intro2014: string;
        methodTitle: string;
        standard: { title: string; body: string };
        pointBuy: { title: string; body: string };
        manual: { title: string; body: string };
        /** `{{left}}`, `{{budget}}`. */
        pointsLeft: string;
        /** `{{cost}}`. */
        cost: string;
        /** `{{name}}`, `{{score}}`: score with the background boost. */
        final: string;
        /** `{{name}}`. */
        increase: string;
        decrease: string;
        /** `{{name}}`. */
        valueOf: string;
        /** `{{name}}`, `{{base}}`, `{{bonus}}`, `{{total}}`: the score with the racial or background bonus. */
        withBonus: string;
      };
      boosts: {
        intro: string;
        twoOne: { title: string; body: string };
        threeOnes: { title: string; body: string };
        plusTwo: string;
        plusOne: string;
        /** `{{abilities}}`. */
        among: string;
        unknownBackground: string;
      };
      spells: {
        intro: string;
        intro2014: string;
        /** One of the user's own classes: the app does not know its numbers. */
        introCustom: string;
        introSubclass: string;
        noneCustom: string;
        /** `{{picked}}`. */
        cantripsOpen: string;
        /** `{{picked}}`, `{{level}}`. */
        spellsOpen: string;
        /** `{{ability}}`. */
        prepareNote2014: string;
        spellbookNote2014: string;
        /** `{{cantrips}}`, `{{spells}}`. */
        summary: string;
        /** `{{picked}}`, `{{count}}`. */
        cantrips: string;
        /** `{{picked}}`, `{{count}}`, `{{level}}`. */
        spells: string;
        extraCantrip: string;
        wizardNote: string;
        full: string;
        /** `{{edition}}` is the other edition. */
        inOtherEdition: string;
        /** `{{name}}`. */
        viewLabel: string;
        copy: string;
        /** `{{name}}`. */
        copyLabel: string;
      };
    };
    details: string;
    /** `{{name}}`. */
    detailsLabel: string;
    create: string;
    createBody: string;
    /** A choice whose option was deleted: `{{name}}`. */
    onlyName: string;
    listError: string;
    recap: {
      intro: string;
      nothing: string;
      /** `{{step}}` and `{{value}}`. */
      rowLabel: string;
      rowHint: string;
      incomplete: string;
      toForm: string;
      completeInForm: string;
      create: string;
      creating: string;
      createError: string;
      formTitle: string;
    };
  };
}

export const enCreation: CreationCatalog = {
  creation: {
    newTitle: 'New character',
    editionTitle: 'Which rules do you play with?',
    editionHelp: 'If you are not sure, ask your DM. Without an answer, keep the 2024 rules: they are the current ones.',
    modeTitle: 'How do you want to create it?',
    guided: {
      title: 'Guided',
      who: 'For a first character, or to be walked through the rules.',
      why: 'One question at a time, with what each choice brings. You can stop and come back: everything is kept.',
      action: 'Start guided',
    },
    free: {
      title: 'Free',
      who: 'For those who know the rules, or already have a sheet to copy.',
      why: 'The whole sheet on one page, in the order you like, and no rule is imposed.',
      action: 'Fill in freely',
    },
    startError: 'The creation could not be started. Try again.',
    drafts: {
      title: 'Resume a draft',
      note: 'Drafts stay on this phone: they are not part of the backups.',
      loadError: 'The drafts could not be loaded.',
      retry: 'Try again',
      untitled: 'Unnamed',
      unreadable: 'Unreadable draft',
      unreadableReason: {
        version: 'It was written by another version of the app. An update may be able to open it.',
        damaged: 'Its content is damaged and cannot be opened.',
      },
      line: '{{edition}} · {{step}}',
      date: 'Changed on {{date}}',
      resume: 'Resume',
      resumeLabel: 'Resume “{{name}}”',
      deleteLabel: 'Delete the draft “{{name}}”',
      deleteTitle: 'Delete “{{name}}”?',
      deleteBody: 'The choices of this draft will be lost. Your characters do not change.',
      deleteUnreadableBody: 'This draft will not be recoverable, even after an update of the app. Your characters do not change.',
      deleteConfirm: 'Delete',
      deleteError: 'The draft could not be deleted.',
      cancel: 'Cancel',
    },
    guidedTitle: 'Guided creation',
    notFoundTitle: 'Draft not found',
    notFoundBody: 'It was finished or deleted.',
    loadError: 'The draft could not be opened.',
    back: 'Back',
    progress: 'Step {{index}} of {{count}}',
    progressLabel: 'Step {{index}} of {{count}}: {{step}}',
    previous: 'Previous',
    next: 'Next',
    quit: 'Quit',
    saveError: 'The draft could not be saved.',
    retrySave: 'Try again',
    exit: {
      title: 'Leave the creation?',
      body: 'Your draft is kept: you will find it under “New character”.',
      stay: 'Continue',
      leave: 'Leave',
      error: 'Your last choices could not be saved. If you leave now, they will be lost.',
      leaveAnyway: 'Leave anyway',
    },
    step: {
      class: 'Class',
      classChoices: 'Class choices',
      subclass: 'Subclass',
      background: 'Background',
      featAndTool: 'Feat and tool',
      species: 'Species',
      languages: 'Languages',
      languagesAndTools: 'Languages and tools',
      equipment: 'Equipment',
      attacks: 'Attacks',
      abilities: 'Ability scores',
      boosts: 'Ability score increases',
      raceBonuses: 'Racial increases',
      alignment: 'Alignment',
      persona: 'Alignment and personality',
      spells: 'Spells',
      identity: 'Name and story',
      recap: 'Summary',
    },
    error: {
      speciesRequired: 'Choose a species to continue.',
      raceRequired: 'Choose a race to continue.',
      optionRequired: 'Choose one of its options to continue.',
      speciesSkillRequired: 'Choose the skill your species gives you to continue.',
      raceSkillsIncomplete: 'Choose the skills your race lets you pick, all different from your other skills.',
      backgroundRequired: 'Choose a background to continue.',
      nameRequired: 'Give your character a name to continue.',
      classRequired: 'Choose a class to continue.',
      skillsIncomplete: 'Pick the exact number of skills your class gives.',
      skillOverlap: 'You already have one of these skills: pick another one.',
      classOptionRequired: 'Make the choices your class asks for to continue.',
      subclassRequired: 'Choose a subclass to continue.',
      toolRequired: 'Name the tool your background gives you.',
      languagesIncomplete: 'Pick two languages to continue.',
      abilityMethodRequired: 'Choose how to set your ability scores.',
      scoresIncomplete: 'Give a score to every ability.',
      scoresInvalid: 'These scores do not follow the method you chose.',
      pointBuyOver: 'You spent more than 27 points.',
      boostIncomplete: 'Finish the boost of your background.',
      cantripsIncomplete: 'Pick the exact number of cantrips your class gives.',
      spellsIncomplete: 'Pick the exact number of spells your class gives.',
      classEquipmentRequired: 'Choose the starting equipment of your class to continue.',
      backgroundEquipmentRequired: 'Choose the starting equipment of your background to continue.',
      raceBonusIncomplete: 'Choose the abilities your race lets you raise.',
    },
    species: {
      intro: 'Your species gives your character innate traits: size, speed, special senses, sometimes spells.',
      introRace: 'Your race gives your character innate traits and ability score increases.',
      options: 'Options of {{name}}',
      skillTitle: 'Skill',
      skillHint: 'Your species gives you proficiency in one skill, to choose here. Skills your background already gives are not offered. Your class skills come next, from what is left.',
    },
    background: {
      intro2024:
        'Your background is what your character did before adventuring. It gives three abilities to raise, an Origin feat, two skills, a tool and starting equipment.',
      intro2014:
        'Your background is what your character did before adventuring. It gives skills, languages or tools, equipment and a feature.',
    },
    alignment: {
      intro: 'Alignment sums up what your character believes in: the good of others or their own, rules or freedom. It is a guide, not a constraint.',
      none: 'No alignment',
      noneHint: 'You can decide later.',
    },
    identity: {
      intro: 'A name is enough. The rest can be written now, later, or during play.',
      introPersona: 'A name is enough. The alignment and the rest can be written now, later, or during play.',
    },
    guide: {
      class: {
        intro: 'Your class is what your character does best, and it decides most of what follows: hit points, skills, spells. Read the idea of each one, then open its details if you want the whole list of features.',
        levelTitle: 'Level',
        levelHelp: 'Start at level 1 if this is a new hero. Guided creation goes up to level 3, the level where every class chooses its subclass.',
        /** `{{list}}`. */
        saves: 'Saving throws: {{list}}',
        card2014: 'Hit die: d{{die}} · Saving throws: {{list}}',
        note2014: 'A 2014 character is created at level 1 here for now. You can raise the level on the sheet afterwards: the features of your class follow.',
      },
      classChoices: {
        intro: 'Your class gives you a few skills to choose from its list, and sometimes a choice that shapes how it plays.',
        skillsTitle: 'Skills from your class',
        skillsCount: 'Skills: {{picked}} of {{count}}',
        raceSkillsTitle: 'Skills from your race',
        raceSkillsCount: 'Your race lets you pick skills of your choice: {{picked}} of {{count}}. A skill you already have from your background or class is not offered.',
        acquiredTitle: 'Skills you already have',
        acquired: { background: 'From your background: {{list}}', species: 'From your species: {{list}}', race: 'From your race: {{list}}' },
        pickCount: 'Choose {{count}} ({{picked}} chosen)',
        requires: 'Requires: {{text}}',
        notGuided: 'Some choices of your class are not guided yet (weapon masteries, Expertise, Metamagic, tools): note them on the sheet once it is created.',
        notGuided2014: 'The choices of your class beyond its skills (tools, fighting style and the like) are not guided yet: note them on the sheet once it is created.',
        noSkills: 'Your class has no skill to choose.',
      },
      subclass: { intro: 'At this level your class asks for a subclass: a specialty that adds its own features. Choose one, or create your own.', none: 'Your class has no subclass yet: create one, or go on without.' },
      featAndTool: {
        intro: 'Your background gives you an Origin feat and a tool proficiency. They come with it: you only have to read them.',
        featTitle: 'Origin feat',
        noFeat: 'This background gives no feat that the app knows. Add it on the sheet if it has one.',
        toolTitle: 'Tool proficiency',
        toolFixed: 'Given by the background',
        toolChoice: 'Tool of your choice',
        toolChoiceHelp: 'Your background lets you pick the tool: type its name.',
        toolOptional: 'Type the tool your background gives, if it gives one.',
        magicInitiate: 'The spells of this feat are not chosen here: add them on the sheet.',
      },
      languages: {
        intro: 'A character speaks Common and two more languages of your choice among the standard ones. Your DM may offer others during the game.',
        common: 'Common',
        commonBody: 'Everyone speaks it, you do not choose it.',
        count: 'Languages: {{picked}} of {{count}}',
      },
      attacks: {
        intro: 'Choose the weapons your character uses: each one becomes an attack, worked out from their scores. You can change them on the sheet.',
        given: 'Already there, from your equipment: {{list}}.',
        simple: 'Simple weapons',
        martial: 'Martial weapons',
      },
      equipment: {
        intro: 'Your class and your background each offer a choice: a package of items with a little gold, or gold only to buy your own gear.',
        classTitle: 'Class equipment',
        backgroundTitle: 'Background equipment',
        package: 'Package {{id}}',
        goldOnly: 'Gold only: {{gold}} GP',
        gold: '{{gold}} GP',
        noItems: 'No items.',
        customBackground: 'Your own background lists no items: note them on the sheet.',
        customClass: 'Your own class gives no starting package: note its equipment on the sheet.',
        summary: 'Class {{class}} · Background {{background}} · {{gold}} GP',
        saved: 'The items are written in the Equipment field of the sheet, the gold in its coins.',
      },
      raceBonuses: {
        intro: 'Your race raises some of your ability scores. The increases it fixes are added for you; if it lets you choose, pick here.',
        fixedTitle: 'Given by your race',
        fixed: '{{list}}',
        noFixed: 'Your race fixes no increase.',
        pickTitle: 'Choose {{count}} abilities for +{{amount}}: {{picked}} of {{count}}',
        pickExcept: 'Except {{except}}.',
        freeTitle: 'Increases of your own race',
        freeHelp: 'This race is not in the SRD: type the increases it gives, as written where you found it. Leave them at 0 if you do not know yet.',
        subraceTitle: 'Increases of your subrace',
        subraceHelp: 'Those of the race are already counted above. This subrace is not in the SRD: type only the increases it adds, as written where you found it. Leave them at 0 if you do not know yet.',
        increase: 'Raise the increase of {{name}}',
        decrease: 'Lower the increase of {{name}}',
      },
      abilities: {
        intro: 'The six abilities describe what your character is naturally good at. Choose a method, then set the scores. Your background boost comes in the next step.',
        intro2014: 'The six abilities describe what your character is naturally good at. Choose a method, then set the scores. The increases of your race are added in a later step.',
        methodTitle: 'Method',
        standard: { title: 'Standard array', body: 'Six fixed scores (15, 14, 13, 12, 10, 8): you give each one to an ability. Simple and balanced.' },
        pointBuy: { title: 'Point buy', body: 'You start every score at 8 and spend 27 points to raise them, up to 15. The higher the score, the more it costs.' },
        manual: { title: 'Manual entry', body: 'You type your own scores, for example rolled with dice (4d6, keep the best three). Between 3 and 18.' },
        pointsLeft: '{{left}} of {{budget}} points left',
        cost: '{{cost}} points',
        final: '{{name}}: {{score}} with the boost',
        increase: 'Raise {{name}}',
        decrease: 'Lower {{name}}',
        valueOf: '{{name}}: {{value}}',
        withBonus: '{{name}}: {{base}} plus {{bonus}} equals {{total}}',
      },
      boosts: {
        intro: 'Your background raises your abilities. Choose how: +2 and +1 on two abilities, or +1 on each of the three.',
        twoOne: { title: '+2 and +1', body: 'Specialize: +2 on one ability and +1 on another.' },
        threeOnes: { title: '+1, +1 and +1', body: 'Spread out: +1 on each of the three abilities.' },
        plusTwo: '+2 on',
        plusOne: '+1 on',
        among: 'Abilities of this background: {{abilities}}',
        unknownBackground: 'This background is not in the SRD: choose any abilities that your table agreed on.',
      },
      spells: {
        intro2014: 'Your class tells how many cantrips (spells you can cast at will) and 1st-level spells you start with. Pick them from the list of your class. You can change them later on the sheet.',
        introCustom: 'The app does not know how many cantrips and spells your own class gives: choose yours among the spells attached to it, or none. You can change them later on the sheet.',
        introSubclass: 'Your subclass casts spells. The app does not know how many it gives: choose yours in its spell list, or none. You can change them later on the sheet.',
        noneCustom: 'No spell of this class can be chosen here yet. Create one, or go on without.',
        cantripsOpen: 'Cantrips: {{picked}} chosen',
        spellsOpen: 'Spells: {{picked}} chosen (up to level {{level}})',
        prepareNote2014: 'Your class prepares its spells from its whole list: as many as your {{ability}} modifier plus your level, at least one. Choose your first ones here; you will change them on the sheet.',
        spellbookNote2014: 'You fill your spellbook with six 1st-level spells. Which of them you prepare each day is set on the sheet.',
        intro: 'Your class tells how many cantrips (spells you can cast at will) and spells you start with. Pick them from the list of your class. You can change them later on the sheet.',
        summary: '{{cantrips}} cantrips, {{spells}} spells',
        cantrips: 'Cantrips: {{picked}} of {{count}}',
        spells: 'Spells: {{picked}} of {{count}} (up to level {{level}})',
        extraCantrip: 'Your order gives you one extra cantrip.',
        wizardNote: 'The Wizard also keeps a spellbook with more spells than it prepares: only the prepared ones are chosen here.',
        full: 'Full: remove one to pick another.',
        inOtherEdition: 'Not here, but the {{edition}} rules have:',
        viewLabel: 'See the spell {{name}}',
        copy: 'Copy',
        copyLabel: 'Copy {{name}} as one of your own spells',
      },
    },
    details: 'See the details',
    detailsLabel: 'See the details of {{name}}',
    create: 'Other: create an option',
    createBody: 'For anything the list does not include. Once saved, choose it here.',
    onlyName: '“{{name}}” was deleted from your options: only its name is kept. Choose another one to replace it.',
    listError: 'Your own options could not be loaded.',
    recap: {
      intro: 'Check your choices. Tap a line to change it.',
      nothing: 'Nothing chosen',
      rowLabel: '{{step}}: {{value}}',
      rowHint: 'Goes back to this step',
      incomplete: 'To complete before going on:',
      toForm: 'The guided creation does not cover everything yet. The form opens with your choices already filled in: complete it, then save.',
      completeInForm: 'Complete the sheet',
      create: 'Create the character',
      creating: 'Creating…',
      createError: 'The character could not be created. Your draft is kept.',
      formTitle: 'Complete the sheet',
    },
  },
};

export const frCreation: CreationCatalog = {
  creation: {
    newTitle: 'Nouveau personnage',
    editionTitle: 'Avec quelles règles jouez-vous ?',
    editionHelp: 'Si vous hésitez, demandez à votre MJ. Sans réponse, gardez les règles 2024 : ce sont les règles actuelles.',
    modeTitle: 'Comment voulez-vous le créer ?',
    guided: {
      title: 'Guidée',
      who: 'Pour un premier personnage, ou pour suivre les règles pas à pas.',
      why: 'Une question à la fois, avec ce que chaque choix apporte. Vous pouvez vous arrêter et revenir : tout est gardé.',
      action: 'Commencer la création guidée',
    },
    free: {
      title: 'Libre',
      who: 'Pour qui connaît les règles, ou a déjà une fiche à recopier.',
      why: 'Toute la fiche sur une page, dans l’ordre que vous voulez, sans qu’aucune règle soit imposée.',
      action: 'Remplir librement',
    },
    startError: 'La création n’a pas pu commencer. Réessayez.',
    drafts: {
      title: 'Reprendre un brouillon',
      note: 'Les brouillons restent sur ce téléphone : ils ne font pas partie des sauvegardes.',
      loadError: 'Les brouillons n’ont pas pu être chargés.',
      retry: 'Réessayer',
      untitled: 'Sans nom',
      unreadable: 'Brouillon illisible',
      unreadableReason: {
        version: 'Il a été écrit par une autre version de l’application. Une mise à jour pourra peut-être l’ouvrir.',
        damaged: 'Son contenu est abîmé et ne peut pas être ouvert.',
      },
      line: '{{edition}} · {{step}}',
      date: 'Modifié le {{date}}',
      resume: 'Reprendre',
      resumeLabel: 'Reprendre « {{name}} »',
      deleteLabel: 'Supprimer le brouillon « {{name}} »',
      deleteTitle: 'Supprimer « {{name}} » ?',
      deleteBody: 'Les choix de ce brouillon seront perdus. Vos personnages ne changent pas.',
      deleteUnreadableBody:
        'Ce brouillon ne pourra plus être récupéré, même après une mise à jour de l’application. Vos personnages ne changent pas.',
      deleteConfirm: 'Supprimer',
      deleteError: 'Le brouillon n’a pas pu être supprimé.',
      cancel: 'Annuler',
    },
    guidedTitle: 'Création guidée',
    notFoundTitle: 'Brouillon introuvable',
    notFoundBody: 'Il a été terminé ou supprimé.',
    loadError: 'Le brouillon n’a pas pu être ouvert.',
    back: 'Retour',
    progress: 'Étape {{index}} sur {{count}}',
    progressLabel: 'Étape {{index}} sur {{count}} : {{step}}',
    previous: 'Précédent',
    next: 'Suivant',
    quit: 'Quitter',
    saveError: 'Le brouillon n’a pas pu être enregistré.',
    retrySave: 'Réessayer',
    exit: {
      title: 'Quitter la création ?',
      body: 'Votre brouillon est gardé : vous le retrouverez dans « Nouveau personnage ».',
      stay: 'Continuer',
      leave: 'Quitter',
      error: 'Vos derniers choix n’ont pas pu être enregistrés. Si vous quittez maintenant, ils seront perdus.',
      leaveAnyway: 'Quitter quand même',
    },
    step: {
      class: 'Classe',
      classChoices: 'Choix de classe',
      subclass: 'Sous-classe',
      background: 'Historique',
      featAndTool: 'Don et outil',
      species: 'Espèce',
      languages: 'Langues',
      languagesAndTools: 'Langues et outils',
      equipment: 'Équipement',
      attacks: 'Attaques',
      abilities: 'Caractéristiques',
      boosts: 'Bonus de caractéristiques',
      raceBonuses: 'Bonus raciaux',
      alignment: 'Alignement',
      persona: 'Alignement et personnalité',
      spells: 'Sorts',
      identity: 'Nom et histoire',
      recap: 'Récapitulatif',
    },
    error: {
      speciesRequired: 'Choisissez une espèce pour continuer.',
      raceRequired: 'Choisissez une race pour continuer.',
      optionRequired: 'Choisissez l’une de ses options pour continuer.',
      speciesSkillRequired: 'Choisissez la compétence que votre espèce vous donne pour continuer.',
      raceSkillsIncomplete: 'Choisissez les compétences que votre race vous laisse choisir, toutes différentes de vos autres compétences.',
      backgroundRequired: 'Choisissez un historique pour continuer.',
      nameRequired: 'Donnez un nom à votre personnage pour continuer.',
      classRequired: 'Choisissez une classe pour continuer.',
      skillsIncomplete: 'Choisissez exactement le nombre de compétences que donne votre classe.',
      skillOverlap: 'Vous avez déjà l’une de ces compétences : choisissez-en une autre.',
      classOptionRequired: 'Faites les choix que demande votre classe pour continuer.',
      subclassRequired: 'Choisissez une sous-classe pour continuer.',
      toolRequired: 'Indiquez l’outil que vous donne votre historique.',
      languagesIncomplete: 'Choisissez deux langues pour continuer.',
      abilityMethodRequired: 'Choisissez comment fixer vos caractéristiques.',
      scoresIncomplete: 'Donnez une valeur à chaque caractéristique.',
      scoresInvalid: 'Ces valeurs ne respectent pas la méthode choisie.',
      pointBuyOver: 'Vous avez dépensé plus de 27 points.',
      boostIncomplete: 'Terminez l’augmentation de votre historique.',
      cantripsIncomplete: 'Choisissez exactement le nombre de sorts mineurs que donne votre classe.',
      spellsIncomplete: 'Choisissez exactement le nombre de sorts que donne votre classe.',
      classEquipmentRequired: 'Choisissez l’équipement de départ de votre classe pour continuer.',
      backgroundEquipmentRequired: 'Choisissez l’équipement de départ de votre historique pour continuer.',
      raceBonusIncomplete: 'Choisissez les caractéristiques que votre race vous laisse augmenter.',
    },
    species: {
      intro: 'Votre espèce donne à votre personnage des traits innés : taille, vitesse, sens particuliers, parfois des sorts.',
      introRace: 'Votre race donne à votre personnage des traits innés et des bonus de caractéristiques.',
      options: 'Options de {{name}}',
      skillTitle: 'Compétence',
      skillHint: 'Votre espèce vous donne la maîtrise d’une compétence, à choisir ici. Celles que votre historique donne déjà ne sont pas proposées. Les compétences de votre classe viennent ensuite, parmi celles qui restent.',
    },
    background: {
      intro2024:
        'Votre historique est ce que faisait votre personnage avant l’aventure. Il donne trois caractéristiques à augmenter, un don d’origine, deux compétences, un outil et de l’équipement.',
      intro2014:
        'Votre historique est ce que faisait votre personnage avant l’aventure. Il donne des compétences, des langues ou des outils, de l’équipement et une capacité.',
    },
    alignment: {
      intro:
        'L’alignement résume ce en quoi croit votre personnage : le bien des autres ou le sien, les règles ou la liberté. C’est un repère, pas une contrainte.',
      none: 'Sans alignement',
      noneHint: 'Vous pourrez décider plus tard.',
    },
    identity: {
      intro: 'Un nom suffit. Le reste peut s’écrire maintenant, plus tard ou en cours de partie.',
      introPersona: 'Un nom suffit. L’alignement et le reste peuvent s’écrire maintenant, plus tard ou en cours de partie.',
    },
    guide: {
      class: {
        intro: 'Votre classe est ce que votre personnage fait de mieux, et elle décide de la plupart des choix suivants : points de vie, compétences, sorts. Lisez l’idée de chacune, puis ouvrez ses détails pour voir toutes ses capacités.',
        levelTitle: 'Niveau',
        levelHelp: 'Commencez au niveau 1 pour un nouveau héros. La création guidée va jusqu’au niveau 3, celui où chaque classe choisit sa sous-classe.',
        saves: 'Jets de sauvegarde : {{list}}',
        card2014: 'Dé de vie : d{{die}} · Jets de sauvegarde : {{list}}',
        note2014: 'Un personnage 2014 se crée ici au niveau 1 pour l’instant. Vous pourrez monter son niveau sur la fiche : les capacités de sa classe suivront.',
      },
      classChoices: {
        intro: 'Votre classe vous donne quelques compétences à choisir dans sa liste, et parfois un choix qui change sa façon de jouer.',
        skillsTitle: 'Compétences de votre classe',
        skillsCount: 'Compétences : {{picked}} sur {{count}}',
        raceSkillsTitle: 'Compétences de votre race',
        raceSkillsCount: 'Votre race vous laisse choisir des compétences : {{picked}} sur {{count}}. Une compétence que votre historique ou votre classe vous donne déjà n’est pas proposée.',
        acquiredTitle: 'Compétences déjà acquises',
        acquired: { background: 'Par votre historique : {{list}}', species: 'Par votre espèce : {{list}}', race: 'Par votre race : {{list}}' },
        pickCount: 'Choisissez-en {{count}} ({{picked}} choisi)',
        requires: 'Prérequis : {{text}}',
        notGuided: 'Certains choix de votre classe ne sont pas encore guidés (maîtrises d’armes, expertise, métamagie, outils) : notez-les sur la fiche une fois le personnage créé.',
        notGuided2014: 'Les choix de votre classe au-delà de ses compétences (outils, style de combat et autres) ne sont pas encore guidés : notez-les sur la fiche une fois le personnage créé.',
        noSkills: 'Votre classe n’a aucune compétence à choisir.',
      },
      subclass: { intro: 'À ce niveau, votre classe demande une sous-classe : une spécialité qui apporte ses propres capacités. Choisissez-en une, ou créez la vôtre.', none: 'Votre classe n’a pas encore de sous-classe : créez-en une, ou continuez sans.' },
      featAndTool: {
        intro: 'Votre historique vous donne un don d’origine et la maîtrise d’un outil. Ils viennent avec lui : vous n’avez qu’à les lire.',
        featTitle: 'Don d’origine',
        noFeat: 'Cet historique ne donne aucun don connu de l’application. Ajoutez-le sur la fiche s’il en donne un.',
        toolTitle: 'Maîtrise d’outil',
        toolFixed: 'Donné par l’historique',
        toolChoice: 'Outil de votre choix',
        toolChoiceHelp: 'Votre historique vous laisse choisir l’outil : saisissez son nom.',
        toolOptional: 'Saisissez l’outil que donne votre historique, s’il en donne un.',
        magicInitiate: 'Les sorts de ce don ne se choisissent pas ici : ajoutez-les sur la fiche.',
      },
      languages: {
        intro: 'Un personnage parle le commun et deux autres langues de votre choix parmi les langues courantes. Votre MJ peut en proposer d’autres en jeu.',
        common: 'Commun',
        commonBody: 'Tout le monde le parle, vous ne le choisissez pas.',
        count: 'Langues : {{picked}} sur {{count}}',
      },
      attacks: {
        intro: 'Choisissez les armes de votre personnage : chacune devient une attaque, calculée selon ses caractéristiques. Vous pourrez les modifier sur la fiche.',
        given: 'Déjà ajoutées, d’après votre équipement : {{list}}.',
        simple: 'Armes courantes',
        martial: 'Armes de guerre',
      },
      equipment: {
        intro: 'Votre classe et votre historique proposent chacun un choix : un lot d’objets avec un peu d’or, ou de l’or seulement pour acheter votre propre matériel.',
        classTitle: 'Équipement de la classe',
        backgroundTitle: 'Équipement de l’historique',
        package: 'Lot {{id}}',
        goldOnly: 'Or seulement : {{gold}} po',
        gold: '{{gold}} po',
        noItems: 'Aucun objet.',
        customBackground: 'Votre historique perso ne liste aucun objet : notez-les sur la fiche.',
        customClass: 'Votre classe perso ne donne aucun lot de départ : notez son équipement sur la fiche.',
        summary: 'Classe {{class}} · Historique {{background}} · {{gold}} po',
        saved: 'Les objets sont écrits dans le champ Équipement de la fiche, l’or dans ses pièces.',
      },
      raceBonuses: {
        intro: 'Votre race augmente certaines de vos caractéristiques. Les augmentations qu’elle fixe sont ajoutées pour vous ; si elle vous laisse choisir, choisissez ici.',
        fixedTitle: 'Donné par votre race',
        fixed: '{{list}}',
        noFixed: 'Votre race ne fixe aucune augmentation.',
        pickTitle: 'Choisissez {{count}} caractéristiques pour +{{amount}} : {{picked}} sur {{count}}',
        pickExcept: 'Sauf {{except}}.',
        freeTitle: 'Augmentations de votre race',
        freeHelp: 'Cette race n’est pas dans le SRD : saisissez les augmentations qu’elle donne, telles qu’elles sont écrites là où vous l’avez trouvée. Laissez 0 si vous ne savez pas encore.',
        subraceTitle: 'Augmentations de votre sous-race',
        subraceHelp: 'Celles de la race sont déjà comptées ci-dessus. Cette sous-race n’est pas dans le SRD : saisissez seulement les augmentations qu’elle ajoute, telles qu’elles sont écrites là où vous l’avez trouvée. Laissez 0 si vous ne savez pas encore.',
        increase: 'Augmenter le bonus de {{name}}',
        decrease: 'Diminuer le bonus de {{name}}',
      },
      abilities: {
        intro: 'Les six caractéristiques décrivent ce pour quoi votre personnage est naturellement doué. Choisissez une méthode, puis fixez les valeurs. L’augmentation de votre historique vient à l’étape suivante.',
        intro2014: 'Les six caractéristiques décrivent ce pour quoi votre personnage est naturellement doué. Choisissez une méthode, puis fixez les valeurs. Les augmentations de votre race s’ajoutent à une étape suivante.',
        methodTitle: 'Méthode',
        standard: { title: 'Valeurs standard', body: 'Six valeurs fixes (15, 14, 13, 12, 10, 8) que vous attribuez chacune à une caractéristique. Simple et équilibré.' },
        pointBuy: { title: 'Achat de points', body: 'Chaque valeur part de 8 et vous dépensez 27 points pour les augmenter, jusqu’à 15. Plus la valeur est haute, plus elle coûte.' },
        manual: { title: 'Saisie manuelle', body: 'Vous donnez vos propres valeurs, par exemple tirées aux dés (4d6, on garde les trois meilleurs). Entre 3 et 18.' },
        pointsLeft: 'Il reste {{left}} points sur {{budget}}',
        cost: '{{cost}} points',
        final: '{{name}} : {{score}} avec l’augmentation',
        increase: 'Augmenter {{name}}',
        decrease: 'Diminuer {{name}}',
        valueOf: '{{name}} : {{value}}',
        withBonus: '{{name}} : {{base}} plus {{bonus}} égale {{total}}',
      },
      boosts: {
        intro: 'Votre historique augmente vos caractéristiques. Choisissez comment : +2 et +1 sur deux caractéristiques, ou +1 sur chacune des trois.',
        twoOne: { title: '+2 et +1', body: 'Vous spécialiser : +2 sur une caractéristique et +1 sur une autre.' },
        threeOnes: { title: '+1, +1 et +1', body: 'Vous répartir : +1 sur chacune des trois caractéristiques.' },
        plusTwo: '+2 en',
        plusOne: '+1 en',
        among: 'Caractéristiques de cet historique : {{abilities}}',
        unknownBackground: 'Cet historique n’est pas dans le SRD : choisissez les caractéristiques convenues avec votre table.',
      },
      spells: {
        introCustom: 'L’application ne sait pas combien de sorts mineurs et de sorts donne votre classe perso : choisissez les vôtres parmi les sorts qui lui sont rattachés, ou aucun. Vous pourrez les changer plus tard sur la fiche.',
        introSubclass: 'Votre sous-classe lance des sorts. L’application ne sait pas combien elle en donne : choisissez les vôtres dans sa liste de sorts, ou aucun. Vous pourrez les changer plus tard sur la fiche.',
        noneCustom: 'Aucun sort de cette classe ne peut encore être choisi ici. Créez-en un, ou continuez sans.',
        cantripsOpen: 'Sorts mineurs choisis : {{picked}}',
        spellsOpen: 'Sorts choisis : {{picked}} (jusqu’au niveau {{level}})',
        intro2014: 'Votre classe indique combien de sorts mineurs (lançables à volonté) et de sorts de niveau 1 vous avez au départ. Choisissez-les dans la liste de votre classe. Vous pourrez les changer plus tard sur la fiche.',
        prepareNote2014: 'Votre classe prépare ses sorts dans toute sa liste : autant que votre modificateur de {{ability}} plus votre niveau, au moins un. Choisissez les premiers ici ; vous les changerez sur la fiche.',
        spellbookNote2014: 'Vous remplissez votre grimoire de six sorts de niveau 1. Ceux que vous préparez chaque jour se règlent sur la fiche.',
        intro: 'Votre classe indique combien de sorts mineurs (lançables à volonté) et de sorts vous avez au départ. Choisissez-les dans la liste de votre classe. Vous pourrez les changer plus tard sur la fiche.',
        summary: '{{cantrips}} sorts mineurs, {{spells}} sorts',
        cantrips: 'Sorts mineurs : {{picked}} sur {{count}}',
        spells: 'Sorts : {{picked}} sur {{count}} (jusqu’au niveau {{level}})',
        extraCantrip: 'Votre ordre vous donne un sort mineur de plus.',
        wizardNote: 'Le magicien garde aussi un grimoire avec plus de sorts qu’il n’en prépare : seuls les sorts préparés se choisissent ici.',
        full: 'Complet : retirez-en un pour en choisir un autre.',
        inOtherEdition: 'Introuvable ici, mais les règles {{edition}} ont :',
        viewLabel: 'Voir le sort {{name}}',
        copy: 'Copier',
        copyLabel: 'Copier {{name}} dans vos sorts perso',
      },
    },
    details: 'Voir le détail',
    detailsLabel: 'Voir le détail : {{name}}',
    create: 'Autre : créer une option',
    createBody: 'Pour tout ce que la liste ne contient pas. Une fois enregistrée, choisissez-la ici.',
    onlyName: '« {{name}} » a été supprimé de vos options : seul son nom est gardé. Choisissez autre chose pour le remplacer.',
    listError: 'Vos options n’ont pas pu être chargées.',
    recap: {
      intro: 'Vérifiez vos choix. Touchez une ligne pour la modifier.',
      nothing: 'Rien de choisi',
      rowLabel: '{{step}} : {{value}}',
      rowHint: 'Revient à cette étape',
      incomplete: 'À compléter avant de continuer :',
      toForm:
        'La création guidée ne couvre pas encore tout. Le formulaire s’ouvre avec vos choix déjà remplis : complétez-le, puis enregistrez.',
      completeInForm: 'Compléter la fiche',
      create: 'Créer le personnage',
      creating: 'Création…',
      createError: 'Le personnage n’a pas pu être créé. Votre brouillon est gardé.',
      formTitle: 'Compléter la fiche',
    },
  },
};
