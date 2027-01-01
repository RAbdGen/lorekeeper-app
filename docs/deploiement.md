# CI et déploiement

| Fichier | Rôle | Déclenchement |
|---|---|---|
| `.github/workflows/ci.yml` | typecheck, lint, tests, `expo-doctor`, export Android | PR, push sur `main`, à la main |
| `.github/workflows/eas-update.yml` | mise à jour à distance (OTA) : canal `preview` après une CI verte sur `main`, canal `beta` sur un tag `v*` ou à la main | voir ci-contre |
| `.github/workflows/eas-build.yml` | met un APK en file chez EAS : profil `beta` sur un tag, au choix à la main | tag `v*`, à la main |
| `eas.json` | profils `preview` (développement), `beta` (testeurs), `production` | lu par EAS |

Sans le secret `EXPO_TOKEN` ou sans `projectId` dans `app.json`, les deux workflows EAS s'arrêtent sans échouer. Un fork doit créer son propre projet EAS (`npx eas-cli@latest init`) et son propre secret. `projectId` et `updates.url` ne sont pas secrets ; le jeton Expo, lui, ne va dans aucun fichier.

## OTA ou nouvel APK

`runtimeVersion` suit la politique `fingerprint` : une OTA n'atteint que les APK dont le code natif est identique, et les autres restent sur leur version sans message.

- **OTA suffisante** : TypeScript, textes, styles, données, migrations SQLite, numéro de `version`.
- **Nouvel APK** : module natif, version d'Expo, plugin, icône, permission.
- **Piège** : `.gitignore` et les `scripts` de `package.json` entrent aussi dans l'empreinte. Les modifier coupe les mises à jour des APK déjà installés : à faire seulement avec un nouvel APK. Pour ignorer un fichier local, utiliser `.git/info/exclude`.

Avant chaque publication sur `beta`, vérifier sur le commit final que l'empreinte est celle de l'APK distribué (`ea8ea2d3bc9e2b04949eb8bcb5eff33450d67614` pour la v0.1.0) :

```bash
npx expo-updates runtimeversion:resolve --platform android
```

Une OTA est téléchargée à l'ouverture de l'app puis appliquée au lancement suivant : il faut souvent l'ouvrir deux fois.

## Livrer aux testeurs (canal `beta`)

Les pushs sur `main` n'atteignent jamais ce canal.

- **Sans changement natif** : fusionner dans `main`, attendre la CI verte, puis Actions > EAS Update > Run workflow sur `main`. Aucun build n'est consommé.
- **Avec un changement natif** : mettre à jour `version` dans `app.json` et `package.json`, fusionner, attendre la CI verte, puis taguer. Le tag lance l'APK `beta` et l'OTA `beta`.

```bash
git switch main && git pull
git tag -a v0.2.0 -m "Lorekeeper 0.2.0"
git push origin v0.2.0
```

Ni le tag ni le lancement manuel ne vérifient la CI. Le build se suit sur <https://expo.dev> ; sa page donne le lien d'installation, qui expire (deux semaines pour le premier APK). Le nouvel APK s'installe par-dessus l'ancien et garde les données, tant que la clé de signature, conservée par EAS, reste la même.

Pour revenir en arrière : republier un commit sain, ou `npx eas-cli@latest update:republish`.

Les APK `preview` et `beta` ont le même identifiant : un seul des deux peut être installé sur un téléphone.

## Limites

Le palier gratuit d'EAS limite le nombre de builds par mois et d'utilisateurs actifs des OTA (<https://expo.dev/pricing>). Un build ne part donc jamais à chaque push.

## Versions d'Expo figées jusqu'au prochain APK

`package.json` liste dans `expo.install.exclude` les paquets d'Expo dont une version corrective est sortie après l'APK v0.1.0 (`expo`, `expo-linking`, `expo-router`, `expo-splash-screen`, `expo-sqlite`, `expo-updates`, `jest-expo`). Sans cette liste, `npx expo-doctor` (et donc la CI) échoue. Mettre ces paquets à jour changerait l'empreinte native : les APK déjà installés ne recevraient plus les mises à jour. Au prochain APK, vider cette liste, lancer `npx expo install --fix`, puis construire l'APK.

## Icône de l'application

Dessin original (`assets/icon.svg`), décliné en PNG dans `assets/images/` : icône, premier plan et fond adaptatifs, monochrome, écran de démarrage, favicon. L'icône entre dans l'empreinte native : la changer demande un nouvel APK, et les anciens APK ne reçoivent plus les OTA publiées ensuite. Ne fusionner un tel changement qu'au moment de sortir l'APK.
