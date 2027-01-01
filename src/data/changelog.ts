import type { Locale } from '@/db';

/**
 * What the users read after an update, newest first. Every release on the `beta` channel adds an
 * entry here. An id never changes once published: it is stored on the phones as "last one read".
 */
export interface ChangelogEntry {
  id: string;
  /** ISO day. */
  date: string;
  changes: Record<Locale, readonly string[]>;
}

export const CHANGELOG: readonly [ChangelogEntry, ...ChangelogEntry[]] = [
  {
    id: 'armor-class',
    date: '2027-01-01',
    changes: {
      fr: [
        'Mode Jeu : touchez la classe d’armure pour prendre un bouclier, appliquer Armure du mage, Bouclier de la foi, Peau d’écorce…, ou ajouter votre propre effet.',
        'Modifier : choisissez votre armure dans une liste, la Dextérité est comptée selon son type. La création guidée 2024 équipe celle de votre lot de départ.',
        'L’attaque à mains nues est dans la liste des armes, et suit le niveau du moine.',
        'Espèces, races et sous-races perso : ajoutez des sorts accordés et, en 2014, des bonus aux caractéristiques.',
        'Les listes de choix ont un élément par ligne, et les alignements sont dans un tableau.',
        'Création guidée : le score final de chaque caractéristique est affiché en grand.',
        'Grimoire : un filtre « Perso » montre seulement vos sorts. Ils apparaissent aussi dans Réglages > Mes options perso.',
        'En 2014, « Impact divin » du clerc s’appelle « Frappe divine ».',
      ],
      en: [
        'Play mode: tap the Armor Class to take a shield, apply Mage Armor, Shield of Faith, Barkskin…, or add your own effect.',
        'Edit: choose your armor in a list, Dexterity counts as its type allows. The 2024 guided creation puts on the one of your starting package.',
        'The Unarmed Strike is in the list of weapons, and follows the level of a Monk.',
        'Your own species, races and subraces: add the spells they grant and, in 2014, ability increases.',
        'Lists of choices have one item per line, and the alignments are in a table.',
        'Guided creation: the final score of each ability is shown large.',
        'Grimoire: a "Custom" filter shows only your own spells. They are also in Settings > My options.',
        'In French, the 2014 Divine Strike of the cleric has its usual name.',
      ],
    },
  },
  {
    id: 'undo-kept',
    date: '2027-01-01',
    changes: {
      fr: ['Mode Jeu : vous pouvez encore annuler vos dernières actions après avoir quitté l’écran ou fermé l’appli, tant que la fiche n’a pas été changée ailleurs.'],
      en: ['Play mode: you can still undo your last actions after leaving the screen or closing the app, as long as the sheet was not changed elsewhere.'],
    },
  },
  {
    id: 'all-attack-bonuses',
    date: '2027-01-01',
    changes: {
      fr: [
        'Jets d’attaque : tous les bonus du SRD sont proposés au moment du jet, selon votre classe, votre sous-classe, votre espèce et vos sorts (Goût du sang, Impact divin, Maléfice, Marque du chasseur, Bénédiction…).',
        'Les styles de combat, les critiques élargis du Champion, le dé du moine et les armes à deux mains sont pris en compte.',
        '« Autres bonus » réunit ceux que vous recevez d’un allié, et un bonus libre à saisir, comme 1d6+2.',
        'L’appli lit aussi vos capacités et sorts perso : « 1d6 dégâts supplémentaires » ou « bonus de +1 aux jets d’attaque » est proposé tout seul.',
        'Capacités perso : donnez-leur un bonus aux dégâts ou pour toucher, qui peut augmenter avec le niveau.',
        'Un seul bouton lance tous les dégâts d’une attaque, châtiment compris, avec le total et le détail par type. L’historique garde vos derniers jets.',
        'Mode Jeu réorganisé : caractéristiques, ressources, emplacements, capacités, attaques, sorts, puis repos.',
        'Les armes sont rangées par groupe, et les sorts d’un personnage se gèrent aussi depuis Modifier.',
      ],
      en: [
        'Attack rolls: every bonus of the SRD is offered as you roll, by your class, subclass, species and spells (Colossus Slayer, Divine Strike, Hex, Hunter’s Mark, Bless…).',
        'Fighting Styles, the wider Critical Hits of the Champion, the die of the Monk and weapons held in two hands are counted.',
        '"Other bonuses" holds those an ally gives you, and a free bonus to type, such as 1d6+2.',
        'The app also reads your own features and spells: "an extra 1d6 damage" or "a +1 bonus to attack rolls" is offered on its own.',
        'Custom features: give them a bonus to damage or to hit, which can grow with the level.',
        'One button rolls all the damage of an attack, Divine Smite included, with the total and the detail by type. A history keeps your last rolls.',
        'Play mode in a new order: abilities, resources, spell slots, features, attacks, spells, then rests.',
        'Weapons are sorted by group, and the spells of a character can also be managed from Edit.',
      ],
    },
  },
  {
    id: 'skills-by-ability',
    date: '2027-01-01',
    changes: {
      fr: [
        'Compétences : elles sont groupées par caractéristique sur la fiche, dans sa modification et dans les jets de dés.',
        'Clerc et paladin : le Conduit divin est une jauge du mode Jeu, avec ses effets à utiliser. Une capacité de sous-classe perso peut en coûter.',
        'Wiki : les classes s’ouvrent enfin dans les règles 2014 quand vous les choisissez.',
        'Classes perso : les emplacements de sort se personnalisent niveau par niveau, par exemple pour un artificier.',
        'Un interrupteur masque les options hors SRD, dans les listes et dans les Réglages.',
        'Création guidée 2014 : les augmentations d’une sous-race hors SRD ne portent plus le nom de la race.',
        'Mode Jeu : les capacités utilisables un nombre limité de fois par repos ont leur compteur, sans avoir à les épingler.',
        'Attaques : choisissez une arme, le reste se remplit. La création guidée les propose aussi.',
        'Jets de dégâts : ajoutez l’attaque sournoise, la rage ou le châtiment divin au moment du jet. Les valeurs suivent votre niveau.',
        'Sous-classes perso : elles peuvent donner des sorts toujours préparés selon le niveau, et permettre à une classe qui ne lance pas de sorts d’en lancer.',
        'Druide : prenez une forme sauvage depuis le mode Jeu. La fiche prend les caractéristiques, la CA et les attaques de l’animal, puis revient à la normale.',
      ],
      en: [
        'Skills: they are grouped by ability on the sheet, in its edit form and in the dice rolls.',
        'Cleric and Paladin: Channel Divinity is a gauge of play mode, with its effects to use. A feature of a custom subclass can cost some.',
        'Wiki: the classes now open in the 2014 rules when you choose them.',
        'Custom classes: spell slots can be set level by level, for an Artificer for example.',
        'A switch hides the non-SRD options, in the lists and in the Settings.',
        '2014 guided creation: the increases of a non-SRD subrace are no longer labelled as those of the race.',
        'Play mode: the features you can use a limited number of times per rest have a counter, without pinning them.',
        'Attacks: choose a weapon and the rest is filled in. Guided creation offers them too.',
        'Damage rolls: add Sneak Attack, Rage or Divine Smite as you roll. The numbers follow your level.',
        'Custom subclasses: they can give spells always prepared by level, and let a class that does not cast spells cast some.',
        'Druid: take a Wild Shape from play mode. The sheet takes the scores, the AC and the attacks of the animal, then goes back to normal.',
      ],
    },
  },
  {
    id: 'alphabetical-lists',
    date: '2026-12-31',
    changes: {
      fr: [
        'Les compétences, écoles de magie, langues, lignages et options de classe sont maintenant dans l’ordre alphabétique partout.',
        'Classe d’armure : la défense sans armure du moine, du barbare et de l’ensorceleur draconique est comptée toute seule. Un total que vous avez saisi ne change pas.',
        'Classes perso : définissez une défense sans armure, et des points à dépenser dans le mode Jeu, comme le ki. Les capacités de la classe et de ses sous-classes peuvent en coûter.',
        'Mes options perso : les options d’une espèce sont alignées avec le reste de la page.',
        'Création guidée : vos classes perso sont proposées avec les autres.',
      ],
      en: [
        'Skills, schools of magic, languages, lineages and class options are now in alphabetical order everywhere.',
        'Armor Class: the unarmored defense of the Monk, the Barbarian and the draconic Sorcerer is now counted on its own. A total you typed stays as it is.',
        'Custom classes: define an unarmored defense, and points to spend in play mode, as Ki. The features of the class and of its subclasses can cost some.',
        'My custom options: the options of a species now line up with the rest of the page.',
        'Guided creation: your own classes are offered along with the others.',
      ],
    },
  },
  {
    id: 'custom-feature-uses',
    date: '2026-12-23',
    changes: {
      fr: [
        'Options perso : donnez aux capacités un nombre d’utilisations et le repos qui les rend. Épinglez la capacité pour les compter dans le mode Jeu.',
        'Sous-classes perso : une capacité peut coûter des points de la classe (ki, Sorcellerie…). Elle apparaît alors sous ces points dans le mode Jeu.',
      ],
      en: [
        'Custom options: give features a number of uses and the rest that restores them. Pin the feature to count them in play mode.',
        'Custom subclasses: a feature can cost points of the class (Ki, Sorcery…). It then appears under those points in play mode.',
      ],
    },
  },
  {
    id: 'form-drawers',
    date: '2026-12-23',
    changes: {
      fr: [
        'Modifier la fiche : chaque attaque et chaque capacité se replie dans son propre tiroir, avec un résumé.',
        'Ensorceleur : les options de Métamagie se choisissent maintenant dans Modifier, rubrique « Capacités et traits ». Vos choix sont gardés.',
      ],
      en: [
        'Editing a sheet: each attack and each feature now folds into its own drawer, with a summary.',
        'Sorcerer: Metamagic options are now chosen in Edit, under “Features and traits”. Your choices are kept.',
      ],
    },
  },
  {
    id: 'computed-attacks',
    date: '2026-12-23',
    changes: {
      fr: [
        'Attaques : choisissez la caractéristique, la maîtrise, les dés, le type de dégâts et les bonus magiques. Les totaux suivent votre niveau et vos caractéristiques.',
        'Vos attaques déjà saisies ne changent pas. Pour les convertir, modifiez la fiche et activez « Calculer d’après la fiche ».',
        'Mode Jeu : six cases, une par caractéristique, pour lancer un jet de sauvegarde, un jet de caractéristique ou une compétence.',
        'Ensorceleur : choisissez vos options de Métamagie dans le mode Jeu, sous les points de Sorcellerie. Quand vous lancez un sort, elles vous sont proposées après l’emplacement, avec leur coût et leur effet.',
        'Capacités épinglées : l’épingle est bien plus visible, et le coût en points s’affiche aussi dans le mode Jeu.',
        'Magicien 2014 : la capacité s’appelle « Restauration arcanique ».',
      ],
      en: [
        'Attacks: choose the ability, proficiency, dice, damage type and magic bonuses. The totals follow your level and your abilities.',
        'The attacks you already typed do not change. To convert one, edit the sheet and turn on “Follow the sheet”.',
        'Play mode: six tiles, one per ability, to roll a saving throw, an ability check or a skill.',
        'Sorcerer: choose your Metamagic options in play mode, under the Sorcery Points. When you cast a spell, they are offered after the slot, with their cost and effect.',
        'Pinned features: the pin is much easier to see, and the cost in points is also shown in play mode.',
        'French only: the 2014 Wizard’s Arcane Recovery is now called “Restauration arcanique”.',
      ],
    },
  },
  {
    id: 'auto-features',
    date: '2026-12-23',
    changes: {
      fr: [
        'Fiche : les capacités de votre classe, de votre sous-classe et de votre espèce s’ajoutent toutes seules selon le niveau, en 2014 comme en 2024.',
        'Épinglez une capacité pour la garder sous la main dans le mode Jeu.',
        'Mode Jeu : le moine voit ce que ses points permettent, l’ensorceleur convertit points et emplacements, et le magicien et le druide du Cercle de la Terre récupèrent des emplacements après un repos court.',
        'Mode Jeu : lancez les dés, animés. Touchez une attaque ou l’initiative, ou le bouton « Dés » pour vos caractéristiques, sauvegardes, compétences et dés libres, avec avantage ou désavantage.',
        'Inspiration et XP : un appui suffit, sur la fiche et en jeu.',
        '« Nouvelle session », à côté de « Jouer », remet votre personnage à neuf. « Jouer » est aussi dans la liste des personnages.',
        'Créez vos propres classes, avec leurs capacités, leur incantation et leurs sous-classes : Wiki ou Réglages > Mes options perso.',
        'Créez vos propres sorts, ou copiez un sort existant pour le modifier.',
        'Options perso : des capacités avec leur niveau pour vos espèces et sous-classes, et des compétences pour vos historiques.',
        'Sous-classes et espèces : les capacités sont dans des tiroirs. Création guidée : les compétences déjà acquises s’affichent en haut.',
      ],
      en: [
        'Sheet: the features of your class, subclass and species now appear on their own at the right level, in 2014 and 2024 rules.',
        'Pin a feature to keep it at hand in play mode.',
        'Play mode: the Monk sees what its points pay for, the Sorcerer converts points and slots, and the Wizard and the Circle of the Land Druid recover slots after a Short Rest.',
        'Play mode: roll animated dice. Tap an attack or the Initiative, or the “Dice” button for your abilities, saves, skills and free dice, with advantage or disadvantage.',
        'Inspiration and XP: one tap, on the sheet and in play.',
        '“New session”, next to “Play”, makes your character fresh again. “Play” is also in the character list.',
        'Create your own classes, with their features, spellcasting and subclasses: Wiki or Settings > My options.',
        'Create your own spells, or copy one to change it.',
        'Your own options: features with a level for species and subclasses, and skills for backgrounds.',
        'Subclasses and species: features are in drawers. Guided creation: the skills you already have are shown at the top.',
      ],
    },
  },
  {
    id: 'class-resources',
    date: '2026-12-22',
    changes: {
      fr: [
        'Mode Jeu : les ressources de classe se comptent comme les emplacements de sort. Points de crédo ou de ki du moine, points de sorcellerie, rages du barbare, imposition des mains du paladin et forme sauvage du druide. Les repos les rendent selon les règles.',
        'Création guidée : les bonus raciaux (ou ceux de l’historique en 2024) se choisissent avant les caractéristiques, et chaque total s’affiche, par exemple 14 + 2 = 16.',
      ],
      en: [
        'Play mode: class resources are counted like spell slots. The Monk’s Focus or Ki Points, Sorcery Points, the Barbarian’s Rages, the Paladin’s Lay on Hands and the Druid’s Wild Shape. Rests restore them by the rules.',
        'Guided creation: the racial bonuses (or the background ones in 2024) are chosen before the ability scores, and each total is shown, for example 14 + 2 = 16.',
      ],
    },
  },
  {
    id: 'update-notice',
    date: '2026-12-19',
    changes: {
      fr: [
        'Mises à jour : l’application vous prévient quand une mise à jour est prête, puis vous montre les nouveautés. Elles restent lisibles dans les Réglages.',
        'Classes : une ou deux caractéristiques conseillées pour la plupart, trois pour le Paladin.',
        'Sorts : ils sont triés par ordre alphabétique dans la création guidée et sur la fiche.',
        'Création guidée : la description de vos sous-races perso s’affiche.',
      ],
      en: [
        'Updates: the app tells you when an update is ready, then shows you what is new. You can read it again in Settings.',
        'Classes: one or two suggested abilities for most of them, three for the Paladin.',
        'Spells: they are in alphabetical order in guided creation and on the sheet.',
        'Guided creation: the description of your custom subraces is shown.',
      ],
    },
  },
  {
    id: 'creation-order',
    date: '2026-12-19',
    changes: {
      fr: [
        'Création guidée : l’historique et la race (ou l’espèce) se choisissent avant les compétences de classe. Celles que vous avez déjà ne sont plus proposées.',
        'Règles 2014 : le demi-elfe choisit ses deux compétences, l’elfe reçoit Perception et le demi-orc Intimidation.',
        'Wiki : les capacités d’une classe sont dans des tiroirs, à ouvrir une par une.',
        'Classes : les caractéristiques secondaires conseillées sont affichées, comme la Constitution du Barbare.',
        'Listes de classes : elles sont triées par ordre alphabétique.',
      ],
      en: [
        'Guided creation: you choose the background and the race (or species) before the class skills. Skills you already have are no longer offered.',
        '2014 rules: the half-elf chooses two skills, the elf gets Perception and the half-orc Intimidation.',
        'Wiki: the features of a class are in drawers you open one by one.',
        'Classes: the suggested secondary abilities are shown, such as Constitution for the Barbarian.',
        'Class lists: they are in alphabetical order.',
      ],
    },
  },
];
