/** Backup, restore and the screen shown when the database cannot be opened. Merged into `Catalog` (catalogs.ts). */
import type { BackupErrorCode } from '../features/backup/format';

type CountText = { one: string; many: string };

export interface BackupCatalog {
  backup: {
    title: string;
    settingsHint: string;
    intro: string;
    /** What the file holds: it is personal. */
    privacy: string;
    exportTitle: string;
    exportBody: string;
    exportAction: string;
    exporting: string;
    /** `{{name}}` is the file name. */
    exported: string;
    /** Written, but the app could not read it back as a backup. */
    unverified: string;
    importTitle: string;
    importBody: string;
    importAction: string;
    rescueTitle: string;
    rescueBody: string;
    rescueNone: string;
    rescueError: string;
    /** `{{date}}`. */
    rescueOpen: string;
    review: {
      title: string;
      noFile: string;
      loading: string;
      /** `{{date}}`. */
      date: string;
      /** `{{version}}` of the app that wrote the file. */
      version: string;
      characters: string;
      noCharacter: string;
      identical: string;
      sameName: string;
      /** `{{class}}` and `{{level}}`. */
      classLevel: string;
      missing: CountText;
      classes: string;
      options: string;
      spells: string;
      /** `{{total}}` in the file, `{{known}}` already on this phone. */
      counts: string;
      modeLabel: string;
      add: string;
      addHint: string;
      replace: string;
      replaceHint: string;
      addAction: string;
      replaceAction: string;
      nothing: string;
      back: string;
    };
    confirm: {
      title: string;
      /** Characters that will be deleted. */
      body: CountText;
      bodyNone: string;
      rescue: string;
      confirm: string;
      cancel: string;
    };
    working: string;
    done: {
      title: string;
      characters: string;
      classes: string;
      options: string;
      spells: string;
      missing: string;
      /** `{{spell}}` (slug) and `{{character}}`. */
      missingLine: string;
      close: string;
    };
    error: Record<BackupErrorCode, string> & { generic: string; importFailed: string };
  };
  databaseError: {
    title: string;
    body: string;
    tooNew: string;
    restart: string;
    export: string;
    exportHint: string;
    exporting: string;
    exported: string;
  };
}

export const enBackup: BackupCatalog = {
  backup: {
    title: 'Backup',
    settingsHint: 'Save your characters to a file, or restore them',
    intro: 'Your data only exists on this phone. Save it to a file before you uninstall the app or change phones.',
    privacy: 'The file holds your sheets, your notes and the texts you imported. It is for your personal use: keep it to yourself.',
    exportTitle: 'Save',
    exportBody: 'Choose a folder: the app writes one file there, with your characters, your options, your spells and your preferences.',
    exportAction: 'Save to a file',
    exporting: 'Writing the file…',
    exported: 'Backup saved: {{name}}',
    unverified:
      'The file was written, but the app could not check that it can be restored. Keep it, and do not uninstall the app.',
    importTitle: 'Restore',
    importBody: 'Choose a backup file. You check what it holds before anything is written.',
    importAction: 'Choose a file',
    rescueTitle: 'Safety copies',
    rescueBody:
      'Written before each full replacement. The last 3 are kept in the app: they disappear if you uninstall it.',
    rescueNone: 'No safety copy yet.',
    rescueError: 'The safety copies could not be read.',
    rescueOpen: 'Copy of {{date}}',
    review: {
      title: 'Check the backup',
      noFile: 'No file is open.',
      loading: 'Reading the backup…',
      date: 'Saved on {{date}}',
      version: 'With version {{version}} of the app',
      characters: 'Characters',
      noCharacter: 'No character in this file.',
      identical: 'Already on this phone, identical',
      sameName: 'You have another character with this name',
      classLevel: '{{class}} {{level}}',
      missing: { one: '1 spell unknown to this app will not be restored', many: '{{count}} spells unknown to this app will not be restored' },
      classes: 'Custom classes',
      options: 'Custom options',
      spells: 'Custom spells',
      counts: '{{total}} in the file, {{known}} already on this phone',
      modeLabel: 'What to do with this backup',
      add: 'Add to my data',
      addHint: 'Nothing you have is changed or deleted. Your preferences stay as they are.',
      replace: 'Replace everything',
      replaceHint: 'Deletes your current data and puts the whole backup in its place, preferences included.',
      addAction: 'Add',
      replaceAction: 'Replace everything…',
      nothing: 'There is nothing new to add.',
      back: 'Back',
    },
    confirm: {
      title: 'Replace everything?',
      body: {
        one: '1 character on this phone will be deleted, along with your options and custom spells.',
        many: '{{count}} characters on this phone will be deleted, along with your options and custom spells.',
      },
      bodyNone: 'No character will be deleted. Your options and custom spells will be.',
      rescue: 'A safety copy is written first. If it cannot be, nothing is replaced.',
      confirm: 'Delete and replace',
      cancel: 'Cancel',
    },
    working: 'Restoring… Do not close the app.',
    done: {
      title: 'Backup restored',
      characters: 'Characters added',
      classes: 'Classes added',
      options: 'Options added',
      spells: 'Spells added',
      missing: 'Spells unknown to this app, not restored',
      missingLine: '{{spell}} ({{character}})',
      close: 'Done',
    },
    error: {
      tooLarge: 'This file is too large to be a Lorekeeper backup.',
      unreadable: 'This file cannot be read. It may be damaged or incomplete.',
      notBackup: 'This file is not a Lorekeeper backup.',
      tooNew: 'This backup comes from a newer version of the app. Update the app, then try again.',
      invalid: 'This backup holds data the app does not recognize. Nothing was changed.',
      folderRefused: 'The app cannot write in this folder. Choose a folder of the phone’s storage, such as a folder in Documents.',
      diskFull: 'There is not enough space. Free some space, or choose another folder.',
      writeFailed: 'The file could not be written. Nothing was kept.',
      rescueFailed: 'The safety copy could not be written, so nothing was replaced.',
      generic: 'Something went wrong. Nothing was changed.',
      importFailed: 'The backup could not be restored. Your data is unchanged.',
    },
  },
  databaseError: {
    title: 'Your data could not be opened',
    body: 'It has not been deleted. Close the app completely, then open it again. If the problem stays, do not uninstall the app.',
    tooNew: 'It was written by a newer version of the app. Update the app to find it again. Do not uninstall the app.',
    restart: 'Nothing is deleted or reset automatically.',
    export: 'Copy the data files',
    exportHint:
      'Saves the raw files of the database to a folder of your choice, as a precaution. They hold your sheets and the texts you imported.',
    exporting: 'Copying the files…',
    exported: 'The files were copied.',
  },
};

export const frBackup: BackupCatalog = {
  backup: {
    title: 'Sauvegarde',
    settingsHint: 'Enregistrez vos personnages dans un fichier, ou restaurez-les',
    intro:
      'Vos données n’existent que sur ce téléphone. Enregistrez-les dans un fichier avant de désinstaller l’application ou de changer de téléphone.',
    privacy:
      'Le fichier contient vos fiches, vos notes et les textes que vous avez importés. Il est réservé à votre usage personnel : gardez-le pour vous.',
    exportTitle: 'Sauvegarder',
    exportBody:
      'Choisissez un dossier : l’application y écrit un fichier avec vos personnages, vos options, vos sorts et vos préférences.',
    exportAction: 'Enregistrer dans un fichier',
    exporting: 'Écriture du fichier…',
    exported: 'Sauvegarde enregistrée : {{name}}',
    unverified:
      'Le fichier est écrit, mais l’application n’a pas pu vérifier qu’il peut être restauré. Gardez-le et ne désinstallez pas l’application.',
    importTitle: 'Restaurer',
    importBody: 'Choisissez un fichier de sauvegarde. Vous vérifiez son contenu avant que quoi que ce soit soit écrit.',
    importAction: 'Choisir un fichier',
    rescueTitle: 'Copies de secours',
    rescueBody:
      'Écrites avant chaque remplacement complet. Les 3 dernières sont gardées dans l’application : elles disparaissent si vous la désinstallez.',
    rescueNone: 'Aucune copie de secours pour l’instant.',
    rescueError: 'Les copies de secours n’ont pas pu être lues.',
    rescueOpen: 'Copie du {{date}}',
    review: {
      title: 'Vérifier la sauvegarde',
      noFile: 'Aucun fichier n’est ouvert.',
      loading: 'Lecture de la sauvegarde…',
      date: 'Enregistrée le {{date}}',
      version: 'Avec la version {{version}} de l’application',
      characters: 'Personnages',
      noCharacter: 'Aucun personnage dans ce fichier.',
      identical: 'Déjà sur ce téléphone, à l’identique',
      sameName: 'Vous avez un autre personnage de ce nom',
      classLevel: '{{class}} {{level}}',
      missing: {
        one: '1 sort inconnu de cette application ne sera pas restauré',
        many: '{{count}} sorts inconnus de cette application ne seront pas restaurés',
      },
      classes: 'Classes personnalisées',
      options: 'Options personnalisées',
      spells: 'Sorts personnalisés',
      counts: '{{total}} dans le fichier, {{known}} déjà sur ce téléphone',
      modeLabel: 'Que faire de cette sauvegarde',
      add: 'Ajouter à mes données',
      addHint: 'Rien de ce que vous avez n’est modifié ni supprimé. Vos préférences ne changent pas.',
      replace: 'Tout remplacer',
      replaceHint: 'Supprime vos données actuelles et met toute la sauvegarde à leur place, préférences comprises.',
      addAction: 'Ajouter',
      replaceAction: 'Tout remplacer…',
      nothing: 'Il n’y a rien de nouveau à ajouter.',
      back: 'Retour',
    },
    confirm: {
      title: 'Tout remplacer ?',
      body: {
        one: '1 personnage de ce téléphone sera supprimé, ainsi que vos options et vos sorts personnalisés.',
        many: '{{count}} personnages de ce téléphone seront supprimés, ainsi que vos options et vos sorts personnalisés.',
      },
      bodyNone: 'Aucun personnage ne sera supprimé. Vos options et vos sorts personnalisés le seront.',
      rescue: 'Une copie de secours est écrite avant. Si elle échoue, rien n’est remplacé.',
      confirm: 'Supprimer et remplacer',
      cancel: 'Annuler',
    },
    working: 'Restauration en cours… Ne fermez pas l’application.',
    done: {
      title: 'Sauvegarde restaurée',
      characters: 'Personnages ajoutés',
      classes: 'Classes ajoutées',
      options: 'Options ajoutées',
      spells: 'Sorts ajoutés',
      missing: 'Sorts inconnus de cette application, non restaurés',
      missingLine: '{{spell}} ({{character}})',
      close: 'Terminé',
    },
    error: {
      tooLarge: 'Ce fichier est trop gros pour être une sauvegarde de Lorekeeper.',
      unreadable: 'Ce fichier est illisible. Il est peut-être abîmé ou incomplet.',
      notBackup: 'Ce fichier n’est pas une sauvegarde de Lorekeeper.',
      tooNew:
        'Cette sauvegarde vient d’une version plus récente de l’application. Mettez l’application à jour, puis réessayez.',
      invalid: 'Cette sauvegarde contient des données que l’application ne reconnaît pas. Rien n’a été modifié.',
      folderRefused:
        'L’application ne peut pas écrire dans ce dossier. Choisissez un dossier du stockage du téléphone, par exemple dans Documents.',
      diskFull: 'Il n’y a pas assez de place. Libérez de l’espace ou choisissez un autre dossier.',
      writeFailed: 'Le fichier n’a pas pu être écrit. Rien n’a été gardé.',
      rescueFailed: 'La copie de secours n’a pas pu être écrite : rien n’a été remplacé.',
      generic: 'Une erreur est survenue. Rien n’a été modifié.',
      importFailed: 'La sauvegarde n’a pas pu être restaurée. Vos données sont inchangées.',
    },
  },
  databaseError: {
    title: 'Vos données n’ont pas pu être ouvertes',
    body: 'Elles n’ont pas été supprimées. Fermez complètement l’application, puis rouvrez-la. Si le problème persiste, ne désinstallez pas l’application.',
    tooNew:
      'Elles ont été écrites par une version plus récente de l’application. Mettez l’application à jour pour les retrouver. Ne désinstallez pas l’application.',
    restart: 'Rien n’est supprimé ni réinitialisé automatiquement.',
    export: 'Copier les fichiers de données',
    exportHint:
      'Enregistre les fichiers bruts de la base dans un dossier de votre choix, par précaution. Ils contiennent vos fiches et les textes que vous avez importés.',
    exporting: 'Copie des fichiers…',
    exported: 'Les fichiers sont copiés.',
  },
};
