/**
 * Colour presets (Settings > Theme): section, screen, group names and the name of each preset.
 * Merged into `Catalog` (catalogs.ts). The names are original: no trademark of a game or a
 * publisher. The app addresses the user as « vous ».
 */
import type { ThemeId } from '../theme/themes';

export interface ThemeCatalogText {
  theme: {
    /** Section title in Settings. */
    settingsSection: string;
    /** Title of the card in Settings and of the screen. */
    title: string;
    /** `{{name}}` is the name of the active preset. */
    settingsHint: string;
    intro: string;
    /** Accessibility label of the radio group. */
    groupLabel: string;
    groupDark: string;
    groupLight: string;
    /** Badge of the preset the app runs with. */
    current: string;
    /** Badge of a preset chosen but not applied yet (the reload failed). */
    pending: string;
    /** `{{name}}` is the preset name, `{{scheme}}` "dark" or "light" in the user's language. */
    optionLabel: string;
    schemeDark: string;
    schemeLight: string;
    apply: string;
    applyHint: string;
    /** Shown before applying: the app restarts. */
    reloadNotice: string;
    applying: string;
    /** The choice is saved, only the reload failed. */
    reloadFailed: string;
    /** The choice could not be saved. */
    saveFailed: string;
    name: Record<ThemeId, string>;
  };
}

export const enTheme: ThemeCatalogText = {
  theme: {
    settingsSection: 'Appearance',
    title: 'Theme',
    settingsHint: 'Current: {{name}}',
    intro: 'Pick the colours of the app. Eight dark themes, two light ones.',
    groupLabel: 'Theme',
    groupDark: 'Dark',
    groupLight: 'Light',
    current: 'Current',
    pending: 'Next launch',
    optionLabel: '{{name}}, {{scheme}} theme',
    schemeDark: 'dark',
    schemeLight: 'light',
    apply: 'Apply',
    applyHint: 'The app reloads to apply the theme.',
    reloadNotice: 'The app will reload to apply the theme. Nothing you saved is lost.',
    applying: 'Reloading…',
    reloadFailed: 'The app could not reload. Your choice is saved and applies the next time you open the app.',
    saveFailed: 'Your choice could not be saved. Try again.',
    name: {
      gilded: 'Gilded Grimoire',
      moonwatch: 'Moonwatch',
      deepwood: 'Deepwood',
      amethyst: 'Amethyst Conclave',
      embers: 'Embers',
      velvet: 'Velvet Court',
      ashsteel: 'Ash and Steel',
      sunken: 'Sunken Hall',
      vellum: 'Vellum',
      frostdawn: 'Frostdawn',
    },
  },
};

export const frTheme: ThemeCatalogText = {
  theme: {
    settingsSection: 'Apparence',
    title: 'Thème',
    settingsHint: 'Actuel : {{name}}',
    intro: 'Choisissez les couleurs de l’application. Huit thèmes sombres, deux clairs.',
    groupLabel: 'Thème',
    groupDark: 'Sombres',
    groupLight: 'Clairs',
    current: 'Actuel',
    pending: 'Au prochain lancement',
    optionLabel: '{{name}}, thème {{scheme}}',
    schemeDark: 'sombre',
    schemeLight: 'clair',
    apply: 'Appliquer',
    applyHint: 'L’application se recharge pour appliquer le thème.',
    reloadNotice: 'L’application va se recharger pour appliquer le thème. Rien de ce que vous avez enregistré n’est perdu.',
    applying: 'Rechargement…',
    reloadFailed:
      'L’application n’a pas pu se recharger. Votre choix est enregistré et s’appliquera à la prochaine ouverture de l’application.',
    saveFailed: 'Votre choix n’a pas pu être enregistré. Réessayez.',
    name: {
      gilded: 'Grimoire doré',
      moonwatch: 'Veillée lunaire',
      deepwood: 'Sylve profonde',
      amethyst: 'Conclave d’améthyste',
      embers: 'Braises',
      velvet: 'Cour de velours',
      ashsteel: 'Cendre et acier',
      sunken: 'Salle engloutie',
      vellum: 'Vélin',
      frostdawn: 'Aube givrée',
    },
  },
};
