/**
 * Player wiki (4th tab): sections, class page, feat list and page. Merged into `Catalog` (catalogs.ts).
 * Player-facing only: no monsters. The app addresses the user as « vous ».
 */
export interface WikiCatalogText {
  wiki: {
    title: string;
    intro: string;
    /** Title and one line for each section card of the home. */
    section: {
      classes: { title: string; body: string };
      species: { title: string; body: string };
      background: { title: string; body: string };
      feats: { title: string; body: string };
      spells: { title: string; body: string };
    };
    intros: { classes: string; species: string; race: string; background: string; feats: string };
    searchPlaceholder: string;
    searchLabel: string;
    /** Shown on the class list when the 2014 rules are chosen: the SRD classes are the 2024 ones. */
    classes2014Note: string;
    noResultBody: string;
    or: string;
    and: string;
    class: {
      /** Line of a class card: `{{die}}` is the size of the Hit Point Die, `{{abilities}}` the primary ability. */
      cardLine: string;
      /** Same, with `{{secondary}}`: the next best abilities of the SRD Standard Array. */
      cardLineThen: string;
      hitDie: string;
      primaryAbility: string;
      savingThrows: string;
      skills: string;
      /** `{{count}}` skills among `{{list}}`. */
      skillsFrom: string;
      /** `{{count}}` skills, any. */
      skillsAny: string;
      weapons: string;
      armor: string;
      tools: string;
      spellcasting: string;
      noSpellcasting: string;
      subclass: string;
      /** `{{level}}` is the level at which the class chooses its subclass. */
      subclassAt: string;
      subclasses: string;
      features: string;
      /** `{{bonus}}` is the proficiency bonus at that level. */
      proficiencyBonus: string;
      subclassFeature: string;
      /** A feature listed again at a later level: `{{level}}` is the level that describes it. */
      seeLevel: string;
    };
    feat: {
      category: { origin: string; general: string; 'fighting-style': string; 'epic-boon': string };
      prerequisite: string;
      repeatable: string;
      repeatableYes: string;
      repeatableNo: string;
      categoryLabel: string;
    };
  };
}

export const enWiki: WikiCatalogText = {
  wiki: {
    title: 'Wiki',
    intro: 'Classes, species, backgrounds, feats and spells, to read between two sessions. Player rules only.',
    section: {
      classes: { title: 'Classes', body: 'Features level by level, and the subclasses of each one.' },
      species: { title: 'Species', body: 'Traits and lineages (races in the 2014 rules).' },
      background: { title: 'Backgrounds', body: 'What a character did before adventuring.' },
      feats: { title: 'Feats', body: 'Origin, general, Fighting Style and Epic Boon feats.' },
      spells: { title: 'Spells', body: 'The grimoire, with its filters.' },
    },
    intros: {
      classes: 'The 12 classes of the SRD 5.2.1, and your own. Their subclasses are on each class page.',
      species: 'Every species with its lineages and legacies. Tap a card to read it.',
      race: 'Every race with its subraces. Tap a card to read it.',
      background: 'Every background. Tap a card to read it.',
      feats: 'The feats of the SRD 5.2.1, by category.',
    },
    searchPlaceholder: 'Search by name',
    searchLabel: 'Search by name, in English or French',
    noResultBody: 'Try another name.',
    classes2014Note: 'The class pages follow the 2024 rules (SRD 5.2.1). Subclasses are listed for the edition you chose.',
    or: ' or ',
    and: ' and ',
    class: {
      cardLine: 'd{{die}} · {{abilities}}',
      cardLineThen: 'd{{die}} · {{abilities}}, then {{secondary}}',
      hitDie: 'Hit Point Die',
      primaryAbility: 'Primary ability',
      savingThrows: 'Saving throws',
      skills: 'Skills',
      skillsFrom: 'Choose {{count}} from: {{list}}',
      skillsAny: 'Choose {{count}}, any',
      weapons: 'Weapons',
      armor: 'Armor',
      tools: 'Tools',
      spellcasting: 'Spellcasting',
      noSpellcasting: 'None',
      subclass: 'Subclass',
      subclassAt: 'At level {{level}}',
      subclasses: 'Subclasses',
      features: 'Features by level',
      proficiencyBonus: 'Proficiency bonus +{{bonus}}',
      subclassFeature: 'Subclass feature',
      seeLevel: 'See level {{level}}',
    },
    feat: {
      category: { origin: 'Origin feats', general: 'General feats', 'fighting-style': 'Fighting Style feats', 'epic-boon': 'Epic Boon feats' },
      prerequisite: 'Prerequisite',
      repeatable: 'Repeatable',
      repeatableYes: 'Yes',
      repeatableNo: 'No',
      categoryLabel: 'Category',
    },
  },
};

export const frWiki: WikiCatalogText = {
  wiki: {
    title: 'Wiki',
    intro: 'Classes, espèces, historiques, dons et sorts, à relire entre deux séances. Règles des joueurs uniquement.',
    section: {
      classes: { title: 'Classes', body: 'Les capacités niveau par niveau, et les sous-classes de chacune.' },
      species: { title: 'Espèces', body: 'Traits et lignées (races dans les règles 2014).' },
      background: { title: 'Historiques', body: 'Ce que le personnage faisait avant de partir à l’aventure.' },
      feats: { title: 'Dons', body: 'Dons d’origine, généraux, de style de combat et de faveur épique.' },
      spells: { title: 'Sorts', body: 'Le grimoire, avec ses filtres.' },
    },
    intros: {
      classes: 'Les 12 classes du SRD 5.2.1, et les vôtres. Leurs sous-classes sont sur la page de chaque classe.',
      species: 'Toutes les espèces avec leurs lignées et héritages. Touchez une carte pour la lire.',
      race: 'Toutes les races avec leurs sous-races. Touchez une carte pour la lire.',
      background: 'Tous les historiques. Touchez une carte pour le lire.',
      feats: 'Les dons du SRD 5.2.1, par catégorie.',
    },
    searchPlaceholder: 'Rechercher par nom',
    searchLabel: 'Rechercher par nom, en français ou en anglais',
    noResultBody: 'Essayez un autre nom.',
    classes2014Note: 'Les pages de classe suivent les règles 2024 (SRD 5.2.1). Les sous-classes sont celles de l’édition choisie.',
    or: ' ou ',
    and: ' et ',
    class: {
      cardLine: 'd{{die}} · {{abilities}}',
      cardLineThen: 'd{{die}} · {{abilities}}, puis {{secondary}}',
      hitDie: 'Dé de vie',
      primaryAbility: 'Caractéristique principale',
      savingThrows: 'Jets de sauvegarde',
      skills: 'Compétences',
      skillsFrom: 'Choisissez-en {{count}} parmi : {{list}}',
      skillsAny: 'Choisissez-en {{count}}, au choix',
      weapons: 'Armes',
      armor: 'Armures',
      tools: 'Outils',
      spellcasting: 'Incantation',
      noSpellcasting: 'Aucune',
      subclass: 'Sous-classe',
      subclassAt: 'Au niveau {{level}}',
      subclasses: 'Sous-classes',
      features: 'Capacités par niveau',
      proficiencyBonus: 'Bonus de maîtrise +{{bonus}}',
      subclassFeature: 'Capacité de sous-classe',
      seeLevel: 'Voir le niveau {{level}}',
    },
    feat: {
      category: {
        origin: 'Dons d’origine',
        general: 'Dons généraux',
        'fighting-style': 'Dons de style de combat',
        'epic-boon': 'Dons de faveur épique',
      },
      prerequisite: 'Prérequis',
      repeatable: 'Répétable',
      repeatableYes: 'Oui',
      repeatableNo: 'Non',
      categoryLabel: 'Catégorie',
    },
  },
};
