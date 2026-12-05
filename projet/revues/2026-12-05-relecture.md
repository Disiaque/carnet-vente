---
date: 2026-12-05
perimetre: tout (relecture initiale)
tags: [revue]
---

# Relecture du 2026-12-05

## Synthèse

Première relecture de toute la codebase (≈ 1 100 lignes de code hors `jszip`, la doc et le coffre). Les contrats entre modules sont cohérents : hooks `sync(...)` sur chaque mutation, `window.carnet`, éléments DOM, validation partagée, schéma SQL ↔ `store.js`, index des ADR, liens du coffre, variables d'env et scripts npm.

On retient **27 constats** : 1 bloquant, 7 importants, 19 mineurs. Le point faible est l'**initialisation de la synchro** dans `public/sync.js`. Plusieurs chemins peuvent remplacer un carnet local non vide par l'état du serveur, sans filet de sécurité. Côté concision, il y a peu de volume en trop. Il reste du code mort hérité, des valeurs par défaut écrites en 4 endroits, et des règles répétées entre CONTRIBUTING, CLAUDE.md, les ADR et le modèle de PR.

Un constat a été corrigé tout de suite parce qu'il cassait l'outillage de cette même session : les variables `{{date}}` des modèles, abîmées par Prettier (commit `b01e9cf`).

## Constats retenus

### Bloquant

- **public/sync.js:175** — `mode = 'on'` est posé avant `validate.normalizeState(local)`. Si les données locales sont invalides, la fonction lève une erreur non gérée. Le `pull()` suivant (retour sur l'app) applique alors un serveur vide sur un local non vide et efface le carnet. Preuve : les versions archivées restauraient des sauvegardes sans validation, donc un localStorage invalide est possible. Ensuite, `applyState` exécute `S=state; save()`. Suggestion : valider `local` dans un `try` avant de passer en `on`, et passer en `off` en cas d'échec. Garde-fou général : `pull()` n'applique jamais un état serveur vide sur un local non vide. (cohérence)

### Important

- **public/sync.js:90** — une opération refusée par le serveur (4xx) est retirée de la file mais reste dans `S`. Pour un import refusé, le toast « Données envoyées » s'affiche quand même, puis le `pull()` suivant efface le carnet local. Suggestion : sur un 4xx d'import, passer en `off` sans afficher de succès ; suspendre `pull()` tant qu'il y a des refus. (cohérence)
- **public/sync.js:143** — `pull()` ne vérifie la file qu'avant le `GET /state`. Une note tapée pendant le délai de 800 ms, ou une vente enregistrée pendant la requête, est écrasée à l'écran par `applyState` ; la note est perdue. Suggestion : revérifier la file et `metaTimer` après le `GET`. (cohérence)
- **public/sync.js:165** — `localHasData` ignore les notes. Un appareil qui n'a que des brouillons dans la feuille libre les perd à la première synchro avec un serveur vide. Suggestion : ajouter `|| local.notes?.trim()`. (cohérence)
- **public/sync.js:182** — avec un serveur non vide, des données locales jamais synchronisées sont remplacées sans question. Cas réel : l'utilisateur a refusé l'envoi (mode `off`), a continué en local, puis un autre appareil a rempli le serveur. Suggestion : si le local et le serveur sont tous deux non vides et que l'appareil n'a jamais été synchronisé, demander confirmation ou proposer une sauvegarde. (cohérence)
- **public/index.html:175** — `renderBilanOld()` n'est jamais appelée : code mort, remplacé par `renderBilan()`. Suggestion : supprimer (≈ 11 lignes denses, ≈ 2,5 Ko). (concision)
- **src/store.js:3** — les valeurs par défaut des réglages (`notes`, `fees` par site, `lastCountry`, `round`) sont écrites en 4 endroits : `store.js:3-8`, `validate.js:87-92`, `sync.js:113-118` et `index.html:137`. Suggestion : une seule source dans `validate.js` (ADR-0007), réutilisée par `store.getState()` et `sync.js` (≈ 12 lignes en moins). (concision)
- **CONTRIBUTING.md:25-28** — les règles de compatibilité, de validation, de migrations et de synchro répètent CLAUDE.md, les ADR 0002/0006/0007 et le modèle de PR, jusqu'à 4 fois. Suggestion : remplacer par un renvoi aux ADR. (concision + docs)

### Mineur

- **public/validate.js:57** — la normalisation de `fees` est écrite deux fois, et les trois blocs de `normalizeMeta` sont identiques. Une fonction `feesOf` et une boucle suffisent (≈ 8 lignes). (concision)
- **public/index.html:172** — la feuille libre est analysée deux fois avec la même logique (`renderNotes` et `#imp`). Une seule fonction `parseNote(l)` suffit. (concision)
- **src/app.js:37** — le contrôle 503 « non configuré » est fait deux fois. Un seul `app.use` placé avant `/login` suffit. (concision)
- **src/app.js:59** — `collection('sales','sales',…)` passe deux fois le même nom, et `TABLES` (store.js:9) associe chaque nom à lui-même. Un seul nom suffit. (concision)
- **src/store.js:49** — le retour de `remove`, les exports `COOKIE` (auth.js:7) et `SITES` (validate.js:5), et `db` dans `tests/helpers.js:61` ne sont pas utilisés hors de leur fichier. (concision)
- **public/sync.js:231** — la branche `file:` est inatteignable, car un module ES ne s'exécute pas en `file://`. Un simple `setupSync()` suffit. (concision)
- **public/exports.js:38** — `readBackup` ne fait que relayer `carnetValidate.readBackup`. Appeler la fonction directement dans `restoreBackup` (≈ 5 lignes). (concision)
- **.github/workflows/ci.yml:21** — la CI répète `lint`, `format:check` et `test` au lieu de lancer `npm run check`. (concision)
- **public/index.html:206** — le commentaire sur le « prix de vente moins le port » est obsolète, et le commentaire de la l.270 est mal placé. (concision)
- **projet/Roadmap.md:17** — les jalons v0.6 et « Plus tard » recopient `Tâches.md`. Ne garder que l'objectif du jalon et renvoyer à [[Tâches]]. (concision)
- **CLAUDE.md:11-14** — la liste des commandes double le tableau du README. Ne garder que ce qui sert à un agent. (docs)
- **CLAUDE.md:7** — attribue au README la description du flux de travail, alors que seul CONTRIBUTING l'a. (docs)
- **CLAUDE.md:34** — « Requests need an `Origin` header » est trop général : seules les requêtes non sûres de type formulaire ou sans corps sont concernées. (docs)
- **CLAUDE.md:19** et **eslint.config.js:6** — `public/exports.js` est aussi exclu de Prettier et d'ESLint. Le commentaire ESLint cite `index.html`, qui n'est pas dans `ignores`. (docs)
- **README.md:33, 69** — `npm run dev` surveille aussi `server.js`, et la structure de `src/` omet `runtime.js`. (docs)
- **public/validate.js:1-2** — l'en-tête ne cite pas `scripts/import.js` parmi les utilisateurs. (docs)
- **CONTRIBUTING.md:9** — la preview Vercel par PR est annoncée alors que le déploiement n'existe pas encore. (docs)
- **projet/Accueil.md:34-38** — les commandes Claude Code sont décrites à la fois dans Accueil, dans CLAUDE.md et dans les `SKILL.md`. Garder une seule liste. (docs)
- **api/index.js:5** — si l'initialisation échoue au démarrage à froid sur Vercel, l'instance reste en erreur jusqu'à son recyclage. Remettre `appPromise` à `null` en cas de rejet. (cohérence)

## Constats écartés

- **Supprimer `scripts/migrate.js`** (concision) : gardé. Il permet de migrer la base Turso depuis le poste avant un déploiement, pour un coût de 5 lignes.
- **Modèles `{{date}}` cassés par Prettier** (docs, important) : déjà corrigé (`b01e9cf`), `projet/modeles/` est maintenant exclu de Prettier.

## Suites

Les 27 constats ont été corrigés le jour même sur la branche `fix/relecture-initiale`.

- Pour la synchro, la décision prise est [[ADR-0010-fusion-premier-rattachement]] : fusion au premier rattachement d'un appareil, et suspension de la synchro plutôt qu'écrasement.
- Les cinq scénarios de perte de données sont vérifiés par un test navigateur de bout en bout.
- La base de tests passe de 17 à 21 tests.
- Une contre-relecture de la synchro (agent `relecteur-coherence`, sur le diff) a trouvé 5 points de plus dans ces corrections. Ils sont tous corrigés et vérifiés par 3 nouveaux scénarios navigateur :
  - appareils synchronisés avant le marqueur ;
  - relance après restauration ;
  - modification envoyée pendant un `pull` ;
  - mode `off` respecté par `pushMeta` ;
  - `pull` qui passe par `start()`.
- `public/index.html` garde ses propres valeurs par défaut pour `S`. C'est un script classique qui doit fonctionner avant le chargement du module de validation (ADR-0001). Les autres doublons de valeurs par défaut ont disparu.
