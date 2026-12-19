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
    id: 'update-notice',
    date: '2026-12-19',
    changes: {
      fr: [
        'Mises à jour : l’application vous prévient quand une mise à jour est prête, puis vous montre les nouveautés. Elles restent lisibles dans les Réglages.',
      ],
      en: [
        'Updates: the app tells you when an update is ready, then shows you what is new. You can read it again in Settings.',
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
