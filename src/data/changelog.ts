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
