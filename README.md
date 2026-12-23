# Lorekeeper

Application Android pour créer ses personnages de jeu de rôle (compatible 5e) et les jouer en séance. En français et en anglais, hors ligne, sans compte.

*Lorekeeper is an Android app to build 5e-compatible characters and play them at the table. French and English, offline, no account. The documentation is in French.*

> Version 0.1, en test. Le format des données peut encore évoluer ; les personnages enregistrés sont conservés par des migrations.

## Installer

Sur un téléphone Android : [télécharger l'APK](https://github.com/RAbdGen/lorekeeper-app/releases/latest) et suivre les étapes de la page. Les mises à jour arrivent ensuite toutes seules dans l'application.

## Ce qu'elle fait

- **Création guidée** étape par étape, avec les avantages et les inconvénients de chaque choix : niveaux 1 à 3 avec les règles 2024, niveau 1 avec les règles 2014. Un formulaire libre existe aussi.
- **Mode Jeu** : points de vie, jets de sauvegarde contre la mort, sorts lancés avec l'emplacement de votre choix, repos, dés animés, capacités épinglées, et annulation de la dernière action. Le sang gagne les bords de l'écran quand vos PV sont bas.
- **Capacités automatiques** : celles de la classe, de la sous-classe et de l'espèce apparaissent selon le niveau, en 2024 comme en 2014.
- **Contenu perso** : vos propres classes, sous-classes, espèces, historiques et sorts.
- **Grimoire** : 339 sorts du SRD 5.2.1 (2024) et 319 du SRD 5.1 (2014), avec recherche et filtres.
- **Wiki** : classes, sous-classes, espèces, historiques et dons.
- **Import** d'une fiche PDF du builder 2014 d'AideDD, avec un écran de vérification avant l'enregistrement.
- **Sauvegarde** dans un fichier JSON, et dix thèmes.

Vos personnages restent sur votre téléphone. Le réseau ne sert qu'à recevoir les mises à jour de l'application et à ouvrir les liens que vous touchez.

## Développement

Prérequis : Node 22.18 ou plus (ou 24), et Expo Go sur un téléphone Android.

```bash
npm ci
npx expo start
```

Sans compte Expo, la CLI pose une question de connexion dans le terminal à chaque ouverture et le téléphone attend la réponse. `EXPO_OFFLINE=1 npx expo start` l'évite.

```bash
npm run typecheck
npm run lint
npm test
npx expo-doctor
```

| Dossier | Contenu |
|---|---|
| `src/app/` | écrans (Expo Router) |
| `src/rules/` | règles du jeu, fonctions pures testées |
| `src/db/` | SQLite : migrations et accès aux données |
| `src/features/` | logique par fonctionnalité |
| `src/data/` | données du SRD, générées par `scripts/srd/` |

Pile technique : Expo, React Native, TypeScript, expo-sqlite, Reanimated. Le déploiement est décrit dans [`docs/deploiement.md`](docs/deploiement.md), les décisions du projet dans [`CLAUDE.md`](CLAUDE.md). Une grande partie du code a été écrite avec Claude Code.

## Contenu et licences

Le code est sous licence [MIT](LICENSE). Les données du SRD (`src/data/`) restent sous CC-BY-4.0 :

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

Les options hors SRD ne sont présentes que par leur nom et un résumé rédigé pour ce projet. Sources, modifications et licences tierces : [`NOTICE.md`](NOTICE.md).

Lorekeeper est un projet indépendant, sans lien avec Wizards of the Coast ni AideDD, et sans leur approbation.
