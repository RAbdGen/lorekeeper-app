# Lorekeeper

Application mobile pour gérer mes personnages D&D et les jouer en séance. Objectif : un usage facile, pratique et stylé.

## Décisions de base

- **Stack** : Expo SDK 58 (React Native) + TypeScript + Expo Router, routes dans `src/app/`. Modules ajoutés avec `npx expo install`, jamais `npm install` direct pour un module Expo.
- **Cible** : Android en priorité, testé sur téléphone via Expo Go (`npx expo start`). iOS non bloquant.
- **Règles** : D&D 5e **2024** (PHB 2024) par défaut. **Édition portée par chaque personnage** (`2024` | `2014`) : l'assistant de création fait du 2024 ; les personnages importés de fiches 2014 (builder AideDD) restent en 2014 avec les valeurs de leur fiche, sans conversion. Chaque personnage a aussi un **choix de sorts** (`spell_ruleset` : `2024` par défaut, `2014`, `homebrew` = les deux), qui suit l'édition tant que l'utilisateur ne l'a pas choisi.
- **Langues** : app bilingue **FR/EN** (i18n). En français, l'app **vouvoie** l'utilisateur partout. Les *features* de classe, sous-classe et espèce s'appellent **« capacités »** dans l'interface (choix de l'utilisateur, même si les SRD français disent « aptitudes ») ; les textes du SRD restent tels quels. Interface traduite, langue du téléphone par défaut, réglage dans l'app. Les sorts ont une partie neutre (`spells`) et une traduction par langue (`spell_translations`), avec repli sur l'autre langue si une traduction manque. Les libellés d'école/classe ne sont pas en base : ils passent par l'i18n.
- **Sorts** : base embarquée issue du **SRD 5.2.1** (CC-BY-4.0), plus des sorts créés ou modifiés par l'utilisateur (homebrew, sorts hors SRD). Ne jamais embarquer de texte hors SRD.
  - Texte EN **et** FR extrait des PDF officiels SRD 5.2.1 (https://www.dndbeyond.com/srd) par `npm run srd:build` (`scripts/srd/`, prérequis : poppler `pdftohtml`, Node ≥ 22.18). Sortie versionnée : `src/data/srd-spells.json` (339 sorts, deux langues).
  - `5e-bits/5e-database` (JSON 2024, commit figé) ne sert qu'aux slugs, aux sauts de paragraphe et au contrôle croisé : ses descriptions contiennent des erreurs (sorts mélangés, tableaux perdus, composantes fausses).
  - Le script échoue si un contrôle rate (comptes, cohérence FR/EN, champs vides). Les sources sont vérifiées par SHA-256.
  - Au démarrage, le seed (`src/db/seedSrdSpells.ts`) ne réinsère les sorts que si la version des données a changé (`app_meta`), sans toucher aux sorts `custom`/`imported`.
  - **Sorts 2014** : les 319 sorts du **SRD 5.1** (CC-BY-4.0, EN et FR officiels) par `npm run srd:build:51` → `src/data/srd51-spells.json`, slugs préfixés `srd51-` (l'équivalent 2024 se retrouve en retirant le préfixe). Une ligne par édition, jamais fusionnées. Seed séparé (clé `srd51_spells_version`) ; un échec du seed 2014 ne bloque pas le démarrage. Le pied de page « usage personnel » du PDF FR 5.1 contredit sa licence CC-BY : la licence prime (voir `NOTICE.md`), à reconfirmer avant le passage en public.
  - Grimoire : sélecteur d'édition 2024 / 2014 / les deux, mémorisé localement.
  - Attribution complète (5.2.1 **et** 5.1) dans `NOTICE.md`, `src/data/attribution.ts` et Réglages > Licences.
  - Attribution obligatoire dans l'app et le README : « This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. » Pas de logo ni de marque D&D ; « compatible 5e » autorisé.
- **Import AideDD** (première feature visible) : si un sort manque, l'utilisateur l'importe depuis aidedd.org (versions 2014 et 2024, FR/EN). Sort stocké `source = imported`, avec `source_url`, `edition`, et une mention « Source : aidedd.org » avec lien et « contenu non officiel, © Wizards of the Coast ». Un sort par action utilisateur, aucun téléchargement en masse ni préchargement ; seule la liste des sorts peut être mise en cache pour la recherche par nom. **Aucune donnée AideDD dans le dépôt**, y compris dans les tests (fixtures synthétiques uniquement). Contacter AideDD avant de rendre le dépôt public.
- **Origines et sous-classes** : catalogue SRD 5.2.1 + 5.1 (espèces/races et sous-options, historiques, dons d'origine, sous-classes), EN et FR, par `npm run srd:origins` → `src/data/srd-origins.json`. Pages de sélection (`src/app/origins/`), branchées sur le formulaire et la fiche ; aucun bonus n'est appliqué automatiquement par le formulaire libre (c'est le rôle de la création guidée). **Aucun texte hors SRD n'est embarqué** (seuls les noms et nos fiches de l'index officiel, voir plus bas) : l'utilisateur crée ses propres options (nom FR/EN, description), réutilisables pour tous ses personnages (table `custom_origins`, page Réglages > Mes options perso).
  - Références sur le personnage : `srd:<édition>:<id>[/<option>]` ou `custom:<id>`. Le libellé vient du catalogue dans la langue courante ; le texte libre est le repli.
  - **Texte d'origine** (saisi ou importé) conservé dans `character_original_texts`, jamais modifié ni remplacé (triggers). Un original manquant peut être ajouté plus tard (texte libre remplacé par un choix, nom gardé après la suppression d'une option perso) ; jamais un libellé du catalogue.
  - **Catalogue officiel** : toutes les options officielles 2014 et 2024 (PHB), par familles. Les options hors SRD sont dans `src/data/official-index.json` (`npm run check:index`, bloquant) : **nom**, **alias** (`aliases`, pour la recherche et la reconnaissance d'import, jamais affichés) et une **fiche rédigée par nous** (idée ≤ 220 car., 1–3 avantages, 1–2 inconvénients). Aucun texte, chiffre ni effet recopié des livres ou d'AideDD ; le texte complet s'importera d'AideDD à la demande, option par option. La provenance est portée par l'entrée (`tier` : `srd` / `index` / `custom`, badge dans l'UI) : ne jamais présenter une option hors SRD comme CC-BY. Les alias des noms SRD sont dans `src/features/origins/aliases.ts`. Les tests sur l'index réel peuvent citer ses noms ; les autres tests restent synthétiques.
  - Reconnaissance d'un texte importé : correspondance exacte et unique, même édition, alias SRD compris (`src/features/origins/match.ts`). Le texte d'origine reste enregistré tel quel.
  - Ouvrir un sort depuis un personnage montre la version de son mode (2014/2024) ; « maison » montre la version attachée. Le sort attaché en base ne change jamais.
- **Classes, dons, équipement** : SRD 5.2.1 EN/FR par `npm run srd:classes` (`src/data/srd-classes/*.json`, `srd-feats.json`, chargés via `src/data/classes.ts`) et `npm run srd:equipment` (`src/data/srd-equipment.json`, `src/data/equipment.ts`), mêmes contrôles bloquants que les sorts. Pas de données de classe 2014 extraites : la création 2014 reprend des données 2024 le dé de vie, les sauvegardes et le nombre de compétences (identiques, vérifiés sur le PDF SRD 5.1), avec une table `SKILLS_2014` pour les listes qui diffèrent (guerrier, roublard, magicien).
- **Classes 2014** : capacités par niveau du **SRD 5.1**, EN et FR, par `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/srd/classes51/build.ts` → `src/data/srd51-classes/*.json`, chargées via `src/data/classes51.ts`. Jamais fusionnées avec 2024. Les pages de classe du Wiki suivent l'édition (`/wiki/class/<id>?edition=`).
- **Capacités automatiques** (`src/features/characters/autoFeatures.ts`) : celles de chaque classe, sous-classe et espèce sont **calculées à l'affichage** selon le niveau, jamais copiées en base. Une capacité saisie sur la fiche sous le même nom la remplace. Les options perso ont leurs propres capacités avec niveau (`custom_origins.features`, JSON), utilisations par repos et coût en points de la classe (`maxUses`, `recovery`, `cost`) ; les utilisations dépensées sont dans `character_resources` sous la clé de la capacité (avec `#`), à côté des ressources de classe (sans `#`), et les historiques perso leurs compétences (`skills`). Une capacité épinglée s'affiche dans le mode Jeu : clé `<origine>#<id>` (`src/db/featureKeys.ts`) dans `characters.pinned_features`, colonne `pinned` pour celles saisies.
- **Classes perso** : table `custom_classes`, nommées `custom-<id>` partout où une classe officielle l'est par son code (`ClassId` = `SrdClassId` ou `custom-<n>`). Les règles les lisent en mémoire (`src/rules/customClasses.ts`), rechargées après chaque écriture ou import. Nom affiché : toujours `useClassName()`. Proposées dans la création guidée (2014 et 2024) : compétences, dé de vie, sauvegardes et maîtrises de la classe, sous-classe à son niveau, sorts rattachés sans nombre imposé ; ni options de classe ni lot d’équipement.
  - **Défense sans armure et ressource** (v13, `custom_classes.unarmored_defense` et `resource`, JSON ou `null`) : une ressource au plus par classe, dont l'id est celui de la classe (`custom-<n>`) ; dans une capacité perso, son coût s'écrit `own` (pas d'id à renuméroter dans une sauvegarde).
  - **Emplacements de sort personnalisés** (v14, `custom_classes.spell_slots`, 20 lignes d'un chiffre par niveau de sort, ou `null`) : remplacent la table de la progression `half` ou `full` quand la classe est la seule à lancer des sorts ; sinon la table de multiclassage s'applique (demi-niveau arrondi au supérieur, comme l'artificier).
- **Sorts d'une sous-classe perso** (v15, `custom_origins`) : `spells` (`[{slug, level}]`, toujours préparés, calculés à l'affichage par `withSubclassSpells`, jamais copiés dans `character_spells`) et `spellcasting` (`{ability, list}` ou `null`, tiers de lanceur, ignoré si la classe lance déjà des sorts). Les règles lisent les sous-classes en mémoire : toujours passer `subclassRef` à `spellcastingOf` et aux calculs d'emplacements.
- **Options hors SRD** : masquables par un interrupteur mémorisé (`useHideNonSrd`, `withoutNonSrd`), affichées par défaut. Le choix actuel d'un personnage reste toujours visible.
- **CA** : sans surcharge, la meilleure de 10 + Dex et des défenses sans armure des classes (`unarmoredDefenses`, `src/rules/combat.ts` : moine, barbare, ensorceleur draconique selon l'édition, classes perso). Les armures ne sont pas modélisées : on saisit alors le total.
- **Conduit divin** : ressource de classe (`src/rules/classResources.ts`), une pour le clerc et une pour le paladin ; ses effets sont dans `RESOURCE_POWERS` (`autoFeatures.ts`), comme ceux du ki.
- **Capacités limitées** : les utilisations par repos des capacités du SRD sont dans `src/rules/featureLimits.ts` (clé de la capacité → nombre et repos) ; dépensées dans `character_resources` sous cette clé, comme celles des options perso. Le mode Jeu les affiche toutes, épinglées ou non.
- **Attaques** : `AttackBuild.weapon` garde l'arme du SRD choisie (`src/rules/weapons.ts`). Les bonus de classe (attaque sournoise, rage, châtiment divin, `src/rules/attackRiders.ts`) s'ajoutent au moment du jet, jamais dans l'attaque enregistrée.
- **Forme sauvage** (v16, `characters.wild_shape`) : animaux du SRD dans `src/data/srd-beasts.json` (`scripts/srd/beasts/build.ts`, deux éditions, jamais montrés dans le Wiki). Le mode Jeu affiche `shapedSheet(personnage, animal)` ; la fiche enregistrée ne change jamais. 2014 : PV de l'animal à part (`damageShaped`) ; 2024 : PV du druide et PV temporaires.
- **Compétences** : groupées par caractéristique sur la fiche, dans sa modification et dans les jets (`skillGroups`) ; par ordre alphabétique dans les listes de choix.
- **Sorts perso** : écran `src/app/spell/custom.tsx` (créer, copier, modifier), proposés aussi dans la création guidée.
- **Wiki joueur** (onglet Wiki) : classes (capacités par niveau), sous-classes, espèces, historiques, dons ; les sorts renvoient au Grimoire. Il réutilise les écrans d'origines en lecture seule et le sélecteur d'édition du Grimoire. Jamais de monstres ni d'infos sur les ennemis.
- **Création de personnage** : « Nouveau personnage » propose guidée ou libre (`src/app/character/{new,free,guided}.tsx`). La guidée est active depuis la v0.1 (`GUIDED_CREATION_ENABLED` dans `src/features/creation/flags.ts` ; à `false`, on va directement au formulaire libre). Étapes dans `STEP_PLANS` (`plan.ts`) ; une étape apparaît quand elle a sa logique (`steps.ts`) et son écran (`components/creation/steps/registry.ts`). Les choix incohérents après un changement (classe, historique, race) sont effacés par `reconcile.ts`. Brouillons dans `character_drafts` (v7, exclue de la sauvegarde) ; des brouillons existent sur les téléphones : tout changement de forme des choix fait monter `DRAFT_VERSION`. Équipement choisi écrit dans les champs existants `equipment` (texte) et `gp`.
- **Personnages** : création guidée inspirée du déroulé du Character Creator 2024 d'AideDD (`/dnd-creator/`) sans en copier les textes ; modification et duplication (ex. une version d'un autre niveau pour une quête). Import depuis : fiche PDF « Feuille de personnage » du builder AideDD 2014 (texte extrait par position, prototype pdf.js sous Hermes à valider d'abord) et XML AideDD (Creator 2024, format `0.8` lu dans son JS ; builder 2014 à confirmer sur un vrai fichier). Toujours un écran de vérification avant d'enregistrer. Les fiches de l'utilisateur sont des données personnelles : jamais dans le dépôt ni dans les tests (fixtures synthétiques uniquement).
- **Métamagie** : options connues dans `characters.metamagic` (ids du SRD, communs aux deux éditions), règles dans `metamagicOf` (`src/features/characters/autoFeatures.ts`). Une capacité tapée à la main qui coûte des points de Sorcellerie compte comme une option. Choix dans le formulaire (Capacités et traits), options proposées en jeu après l'emplacement au lancement d'un sort.
- **Attaques** : `character_attacks.build` (JSON `AttackBuild`, `src/rules/attacks.ts`) décrit l'attaque et ses nombres se calculent depuis la fiche ; `null` = valeurs tapées à la main (toutes les attaques d'avant la v11 et les imports), jamais converties sans l'utilisateur. Affichage et jets passent par `useAttackLine`.
- **Mode Jeu** (`src/app/character/[id]/play.tsx`, bouton « Jouer » de la fiche) : PV, jets contre la mort, sorts lancés avec emplacement au choix, repos, annulation. Règles pures dans `src/rules/vitals.ts`, écritures dans `src/db/play.ts`. Toute action passe par `act()` : file d'attente, instantané avant l'action, annulation par restauration. Une nouvelle donnée modifiée en jeu s'ajoute à `PlaySnapshot`, sinon l'annulation l'oublie. Ressources de classe (crédo/ki, sorcellerie, rage, imposition des mains, forme sauvage) : maximums calculés par `src/rules/classResources.ts` (colonnes SRD 5.2.1, table SRD 5.1 en dur), seul l'utilisé est stocké (`character_resources`, v8). Effets (`src/components/play/`) : jamais de toucher capté, coupés par Réglages > Mode Jeu, immobiles si le système réduit les animations. Les pouvoirs qui dépensent des points (crédo, ki) sont listés dans `autoFeatures.ts` ; la métamagie se saisit comme une capacité avec un coût. Restauration magique, Ressourcement et conversion de l'ensorceleur : `src/db/slotRecovery.ts`. Dés : règles pures dans `src/rules/dice.ts` (jets, dés lus dans le texte des dégâts), feuille `RollSheet` ; un jet n'écrit rien, sauf celui contre la mort. « Nouvelle session » (fiche) rend tout, sauf l'inspiration et l'XP.
- **Données** : 100 % locales et hors-ligne, SQLite (`expo-sqlite`). Export/import JSON pour la sauvegarde. Synchro cloud éventuelle plus tard, ne pas la préparer maintenant.
- **Sauvegarde** (Réglages > Sauvegarde) : `src/db/backup/schema.ts` est la seule liste blanche de colonnes ; toute nouvelle table ou colonne utilisateur doit y entrer (un test échoue sinon), et toute nouvelle version de schéma ajoute une étape dans `BACKUP_STEPS`. Toute nouvelle préférence du kv-store s'ajoute à `BackupSettings` (aucun test ne la détecte). « Tout remplacer » écrit d'abord une copie de secours. Une base illisible n'est jamais supprimée ni recréée.
- **Schéma** : toute évolution du schéma SQLite passe par une migration versionnée, qui ne doit jamais perdre les personnages déjà enregistrés.

## Feuille de route

1. **Phase 1 : fiches et grimoire.** Modèle de données (personnage, classes/niveaux, caractéristiques, sorts connus/préparés, emplacements), import des sorts SRD 5.2, écrans liste de personnages, fiche, grimoire (filtre par niveau, école, classe ; détail d'un sort).
2. **Phase 2 : mode séance.** Tranche 1 faite (mode Jeu d'un personnage, dans la v0.1). Tranche 2 : concentration (DD rappelé à chaque dégât), dés de vie au repos court, états, capacités limitées, inspiration. Tranche 3 : animations par type de dégâts, lueur de soin, lanceur de dés, journal de séance. Plus tard : plusieurs personnages dans une séance.

3. **Idées validées, à planifier** :
   - **Gestion de vie automatique** : dégâts, soins, PV temporaires absorbés en premier, 0 PV → jets contre la mort, rappel du jet de concentration quand on subit des dégâts.
   - **Gestion des sorts en séance** : lancer un sort dépense l'emplacement choisi (avec surincantation), sorts préparés, rituels sans emplacement.
   - **Repos** court et long (dés de vie, récupérations de classe).
   - **Inventaire dynamique** : objets, quantités, poids et charge, monnaies, harmonisation, consommables utilisés en séance.
   - **Animations d'ambiance** liées à l'état du personnage, par exemple des bords d'écran sanglants à PV bas. Ce n'est qu'un exemple, il y en aura d'autres. Elles restent toujours désactivables et respectent « réduire les animations ».
   - **Dégâts moyens des sorts**, selon le niveau d'emplacement et le niveau de personnage pour les sorts mineurs. Il faut extraire les dés des descriptions en données structurées, ce qui veut dire une migration et un script SRD.
   - **Probabilités optionnelles** (réglage) : % de toucher contre une CA, % d'échec d'un jet de sauvegarde contre le DD, dans le grimoire et sur le personnage.
   - **Bascule 2014 / 2024 des sorts** dans le grimoire et sur le personnage. Les sorts 2014 libres viennent du **SRD 5.1**, lui aussi sous CC-BY-4.0 (à vérifier et à attribuer), et sont rattachés à leur équivalent 5.2 par slug. Les autres sorts 2014 passent par l'import AideDD.
   - **Création guidée** : reste à faire en 2014 les langues/outils et l'équipement, la Maîtrise d'arme, l'Expertise, la Métamagie, le grimoire du magicien, les niveaux 4–20, puis l'activation du drapeau après test sur téléphone.
   - **Premier APK pour des amis testeurs (v0.1, décidé)** : création guidée activée, niveaux 1 à 3 ; la 2014 guidée telle qu'elle est (sans langues, outils ni équipement) ; l'import AideDD vient après, par OTA. Canal `beta`, séparé de `main`, via le tag `v0.1.0`.

Avancer par petites tranches testables sur le téléphone.

## Dépôt

- GitHub : `RAbdGen/lorekeeper-app`, **public** depuis le 2026-12-23, historique repris à la v0.1 : rien de personnel dans les commits, issues et PR. L'ancien dépôt `RAbdGen/lorekeeper` est archivé et reste **privé** (son historique contient des données personnelles).
- Commits avec l'adresse `noreply` de GitHub, jamais un e-mail personnel.
- Branche principale `main`, qui doit toujours rester stable.

## Workflow

- **Une branche par feature** (`feat/…`, `fix/…`, `chore/…`), créée depuis `main` à jour. Jamais de commit direct sur `main`.
- Avant de fusionner : `npm run typecheck`, `npm run lint`, `npm test`, `npx expo-doctor` et `npx expo export --platform android` (hors du dépôt) passent, et la tranche a été testée sur le téléphone quand elle touche l'UI ou SQLite.
- **Fusion par pull request uniquement** : push de la branche, PR vers `main`, la CI GitHub Actions (`.github/workflows/ci.yml`, job `check`) doit être verte. La branche `main` est protégée : PR obligatoire, job `check` vert, ni push forcé ni suppression.
- Une fois la CI verte et le test téléphone fait si nécessaire : fusion de la PR, puis suppression de la branche (locale et distante).

## Déploiement

- Projet EAS `@wiisteer/lorekeeper` (`app.json` : `owner`, `extra.eas.projectId`, `updates.url`). Secret GitHub `EXPO_TOKEN` en place.
- `runtimeVersion` en politique `fingerprint` : une OTA n'atteint jamais un APK au code natif incompatible ; tout changement natif (nouveau module, config native) exige un nouvel APK. **`.gitignore` et les `scripts` de `package.json` comptent aussi** : ne pas y toucher entre deux APK ; vérifier l'empreinte sur le commit final avant toute publication `beta`.
- **OTA** : `eas-update.yml` publie sur le canal `preview` après chaque CI verte sur `main`.
- **APK** : `eas-build.yml`, profil `preview`, à la main (`workflow_dispatch`) ou sur tag `v*`. Palier gratuit EAS limité en builds : jamais à chaque push.
- **Annonce dans l'app** : toute publication sur `beta` ajoute une entrée FR/EN en tête de `src/data/changelog.ts` (dans la PR, avant de publier ; un `id` publié ne change jamais). `UpdateNotice` (au-dessus des onglets) prévient qu'une mise à jour est prête, puis affiche les nouveautés au premier lancement ; elles restent lisibles dans Réglages > À propos. Fournir aussi un court message à envoyer aux testeurs.
- Guide complet : `docs/deploiement.md`.

## Commandes

- `npx expo start` : serveur de dev (scanner le QR code avec Expo Go).
- `npm run typecheck` : vérification TypeScript.
- `npm test` : tests unitaires (jest-expo ; les tests de la couche données tournent sur le SQLite intégré à Node).
- `npm run lint` : lint.
- `npx expo-doctor` : santé des dépendances Expo.

## Code

- `src/rules/` : règles pures (caractéristiques, maîtrise, emplacements de sort d'après les tables SRD 5.2.1), testées.
- `src/db/` : migrations (`PRAGMA user_version`, une transaction par migration, v1→v16) et repositories typés. Une fonction de repository ouvre sa propre transaction via `transaction(db, …)` (`src/db/types.ts`), jamais `db.withTransactionAsync` directement : les transactions passent dans une file, car deux transactions simultanées sur la connexion d'expo-sqlite s'annulent. Ne jamais l'appeler depuis une autre transaction (blocage).
- **Boutons qui écrivent** : garde anti double-appui par `useRef` (modèle : `CharacterForm`), pas par un état React.
- **Navigation après un `await`** : `useScreenExit().leave(n)`, jamais `router.dismiss`/`back` directement (l'utilisateur a pu faire retour, et le formulaire se fermerait avec sa saisie).
- **Triggers v6** : `characters`, `character_classes` et `custom_origins` portent des triggers qui se lisent entre eux. Toute reconstruction de ces tables doit les sauvegarder, les supprimer d'abord et les recréer à la fin (voir `migrate.ts` et le test de reconstruction).
- Emplacements : on stocke les emplacements **utilisés** ; les maximums se calculent depuis les classes, sauf surcharge manuelle (`character_spell_slot_overrides`, pacte).
- **Surcharges** (`*_override`, nullable) : NULL = valeur calculée par les règles ; sinon la valeur saisie ou importée l'emporte (CA, compétences, sauvegardes, Perception passive, DD et attaque de sort par classe, emplacements). Indispensable pour les fiches importées (totaux seulement, règles 2014). L'UI marque une valeur surchargée d'un point doré.
- Vitesse stockée en pieds (`speed_ft`), affichée en mètres en FR (1 ft = 0,3 m), en pieds en EN.

## Design

- Direction : **grimoire sombre et raffiné**. Fond très sombre et chaud (ordre d'idée `#14110F`), accent or/ambre (`#D4A857`), titres en serif élégante, texte courant en sans-serif lisible, une couleur discrète par école de magie. Fantasy sobre, jamais de parchemin kitsch.
- **Thèmes** : 10 presets (8 sombres, 2 clairs) dans `src/theme/themes.ts`, défaut `gilded`. Le choix est lu en synchrone au chargement (`storedTheme.ts`) et l'app se recharge quand il change, donc `colors` reste un objet statique. Tout nouveau preset passe les tests de contraste (`themes.test.ts`). Un id de preset publié ne change jamais. Splash et icône restent sombres.
- Curseur de Switch : `colors.switchThumb` ; contour de champ : `colors.inputBorder`. Rien dans un écran ne suppose un fond sombre.
- Couleurs, typo et espacements viennent des tokens de `src/theme/`, jamais de valeurs en dur dans les écrans.
- Inspirations : **Mobbin** (mobbin.com) et **Inspora** (inspora.design), qui montrent des écrans d'apps mobiles réelles. Effets et animations avec Reanimated/Skia.

## Consignes Expo

@AGENTS.md
