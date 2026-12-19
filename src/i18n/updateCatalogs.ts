/** Update notice and changelog. Merged into `Catalog` (catalogs.ts). */
export interface UpdateCatalogText {
  updates: {
    ready: string;
    readyHint: string;
    restart: string;
    failed: string;
    whatsNew: string;
    settingsHint: string;
    gotIt: string;
    /** `{{date}}`: when the running code was published. */
    publishedAt: string;
  };
}

export const enUpdates: UpdateCatalogText = {
  updates: {
    ready: 'Update ready',
    readyHint: 'Restart the app to get it. Your characters are kept.',
    restart: 'Restart',
    failed: 'The app could not restart. Close it completely, then open it again.',
    whatsNew: 'What’s new',
    settingsHint: 'What the latest updates changed',
    gotIt: 'Got it',
    publishedAt: 'Updated {{date}}',
  },
};

export const frUpdates: UpdateCatalogText = {
  updates: {
    ready: 'Mise à jour prête',
    readyHint: 'Redémarrez l’application pour en profiter. Vos personnages sont conservés.',
    restart: 'Redémarrer',
    failed: 'L’application n’a pas pu redémarrer. Fermez-la complètement, puis rouvrez-la.',
    whatsNew: 'Nouveautés',
    settingsHint: 'Ce que les dernières mises à jour ont changé',
    gotIt: 'C’est noté',
    publishedAt: 'Mise à jour du {{date}}',
  },
};
