---
date: 2026-12-06
perimetre: diff (branche feat/multi-utilisateurs, non commitée)
tags: [revue]
---

# Relecture du 2026-12-06

## Synthèse

Première relecture avec les quatre agents (cohérence, concision, docs, sécurité, [[ADR-0014-relecteur-securite]]). Elle porte sur le diff « comptes multiples et chiffrement de bout en bout » : environ 1 500 lignes de code, plus la doc et le coffre.

Les points solides ont été vérifiés par l'agent sécurité :

- contrôle d'accès par route, SQL toujours paramétré et filtré par `user_id` ;
- jetons de session hachés, cookie correct ;
- séparation authKey/KEK, IV aléatoires et AAD ;
- aucun secret dans le repo.

Les contrats SQL ↔ `store.js`/`users.js` et API ↔ `compte.js`/`sync.js` sont cohérents.

On retient **29 constats** : 1 bloquant, 6 importants, 22 mineurs. Le point faible est le **changement de compte sur un même appareil** (`sync.js`) : un carnet local peut y être effacé ou envoyé dans le mauvais compte. Côté serveur, deux trous de sécurité : les sessions ouvertes avec le mot de passe provisoire survivent à la configuration, et la limitation des tentatives se contourne par des requêtes parallèles. Le reste concerne la doc (agent de cohérence obsolète, ADR sans renvoi) et de petites duplications.

## Suite

Les 29 constats ont été corrigés le jour même, sur la même branche (voir [[2026-12-06]]). Deux ont été résolus par une décision plutôt que par du code : le blocage d'un compte par e-mail est assumé dans [[ADR-0012-comptes-multiples-et-admin]], et l'abandon des tables en clair dans [[ADR-0013-chiffrement-bout-en-bout]].

## Constats retenus

### Bloquant

- **public/sync.js:352** — Au changement de compte, répondre « Annuler » efface quand même la file et le carnet local du compte précédent. Preuve : l'annulation appelle `signOut()`, qui appelle `clearLocal()` (`sync.js:323`, file vidée, carnet vide appliqué). Suggestion : en cas d'annulation, appeler seulement `api('POST','/auth/logout')` et `forget()` puis `showLogin()`, sans `clearLocal()` ni retrait de `carnet-ventes-owner`. (cohérence, sécurité)

### Important

- **public/sync.js:341** — Au rechargement de la page, `start()` envoie la file sans vérifier que la session et la DEK appartiennent à `carnet-ventes-owner`. Preuve : `signIn` enregistre la DEK du nouveau compte (`compte.js:230`, `:255`) avant le contrôle du propriétaire dans `onSignedIn`. Si la page est rechargée entre les deux (pendant l'affichage de la clé de secours ou pendant le `confirm`), la file ou le carnet de A part chiffré dans le compte de B. Suggestion : au début de `setupSync`, comparer `GET /auth/me` au propriétaire et passer par la même logique ; ou n'enregistrer la DEK qu'après ce contrôle. (cohérence, sécurité)
- **public/sync.js:341** — Au changement de compte, seule la file (`queue.length`) mesure ce qui n'a pas été synchronisé. Preuve : en mode « rester en local », `stayLocal()` (`sync.js:261`) vide la file ; un carnet jamais envoyé est alors effacé par `clearLocal()` sans question. Suggestion : demander aussi confirmation (ou proposer une sauvegarde) quand le carnet local a des données et que `carnet-ventes-synced` est absent. (cohérence)
- **src/app.js:165** — Terminer la première connexion (`/auth/setup`) ne ferme pas les autres sessions ouvertes avec le mot de passe provisoire. Preuve : `completeSetup` n'est pas suivi de `sessions.revoke`, et `must_setup` est relu à chaque requête. Une personne ayant vu le mot de passe provisoire, admin compris, garde une session vendeur complète et peut effacer le carnet (`/import` vide, `DELETE`). Suggestion : `await sessions.revoke(user.id, user.tokenHash)` après `completeSetup`. (sécurité)
- **src/auth.js:92** — Des requêtes parallèles contournent la limitation des tentatives. Preuve : `blocked()` lit le compteur et `fail()` insère après la vérification, sans atomicité ; une rafale passe entièrement `blocked()`. Suggestion : insérer la tentative puis relire le compteur dans un même `db.batch`, refuser au-delà du seuil, et supprimer la ligne en cas de succès. (sécurité)
- **.claude/agents/relecteur-coherence.md:16-17** — L'agent de cohérence est obsolète. Il exige que l'API et `store.js` appliquent `validate.js`, ce qui est faux depuis ADR-0013. Il liste aussi des éléments DOM « de sync.js » qui sont désormais lus par `compte.js` (`#lform`, `#lpass`, `#lerr`) et omet `#lmail`, `#lforgot`, `#compte`, `#cpass` et `#crec`. Les prochaines relectures produiraient de faux constats. Suggestion : réécrire ces deux points (validation côté navigateur, enveloppe côté API, contrat index.html ↔ sync.js/compte.js) et ajouter `compte.js` et `crypto.js` à la description. (docs)
- **CONTRIBUTING.md:25** — La règle « les carnets existants (… base) doivent toujours s'ouvrir » est rompue par `migrations/002_utilisateurs.sql:5-7` (`DROP TABLE`), sans qu'aucune ADR l'assume. Même chose pour CLAUDE.md, section « Data compatibility ». Suggestion : ajouter aux conséquences d'ADR-0013 (ou dans une petite ADR) que la migration 002 abandonne les données serveur en clair, et que chaque carnet repart du localStorage ou d'une sauvegarde JSON (ADR-0010). (docs)

### Mineur

- **public/sync.js:61** — La carte « Mon compte », qui contient « Se déconnecter », est masquée dès que `mode !== 'on'` (synchro suspendue ou locale) : impossible alors de se déconnecter ou de changer de compte. Suggestion : l'afficher dès qu'une session est connue. (cohérence)
- **src/app.js:80, 110** — L'e-mail n'est pas validé avant d'être écrit dans `login_attempts`. Avec `bodyLimit` à 2 Mo, un anonyme peut écrire environ 60 Mo par IP toutes les 15 min. Suggestion : `if (!isEmail(email)) return invalid(c)` avant `limiter.blocked` et `limiter.fail`. (sécurité)
- **migrations/002_utilisateurs.sql:13** — `id INTEGER PRIMARY KEY` sans `AUTOINCREMENT` : l'id du dernier compte supprimé peut être réattribué, alors que le propriétaire local se compare sur cet id seul (`sync.js:341`). Suggestion : stocker `id` et `created_at` (ou l'e-mail) dans `carnet-ventes-owner`. (sécurité)
- **src/app.js:81, 111** — N'importe qui peut bloquer indéfiniment un compte par e-mail : 5 essais aléatoires par quart d'heure, connexion et récupération confondues. Suggestion : l'inscrire comme limite assumée dans une ADR, ou ne bloquer que les IP qui ont échoué. (sécurité)
- **projet/decisions/ADR-0003-api-hono.md:15** — L'ADR cite encore `createApp({db, password, secret})`. Suggestion : la mentionner dans ADR-0012 comme partiellement remplacée, ou ajouter un renvoi. (docs, cohérence)
- **public/sync.js:17** — « `window.carnetValidate` (utilisé par exports.js) » est faux : c'est `restoreBackup` (`index.html`) qui l'utilise. Même erreur dans ADR-0007. (docs, cohérence)
- **projet/decisions/ADR-0007-validation-unique.md** — Pas de renvoi vers ADR-0013, qui la restreint. (docs)
- **projet/decisions/ADR-0009-relecture-et-coffre.md:16** — « Trois agents », sans renvoi vers ADR-0014. (docs)
- **projet/Roadmap.md:11-17** — Ne mentionne ni les comptes ni le chiffrement ; il en va de même pour « Prochain jalon » dans Accueil. (docs)
- **README.md:71** — « tests API et validation » : il manque le chiffrement (`tests/crypto.test.js`). (docs)
- **CLAUDE.md:30** — Le schéma des clés est répété dans ADR-0013 et dans l'en-tête de `crypto.js`. Suggestion : n'y garder que la règle et le renvoi. (docs)
- **projet/Tâches.md** — Doublons : deux tâches Playwright (comptes, synchro), et « sauvegarde avant déploiement » qui recoupe « Importer les données réelles ». Suggestion : fusionner. (concision, docs)
- **public/admin.html:7-191** — Environ 185 lignes de CSS recopiées d'index.html. Suggestion : un `public/base.css` commun, à faire avec la tâche de reformatage d'index.html. (concision)
- **scripts/admin.js:9 / public/compte.js:19** — Longueur minimale du mot de passe définie deux fois. Suggestion : une constante dans `crypto.js`. (concision)
- **public/admin.js:16-20 / scripts/admin.js:69-70** — Même fabrication `newSalt` + `fromPassword` → `{salt, authKey}`. Suggestion : `newCredentials()` dans `crypto.js`. (concision)
- **scripts/admin.js:76, src/users.js:72,84,94** — `DELETE FROM sessions WHERE user_id = ?` écrit 4 fois. Suggestion : `createSessions(db).revoke()` dans le script, et une constante dans `users.js`. (concision)
- **src/app.js:285-297** — Routes `/suspend` et `/reactivate` identiques au statut près. Suggestion : une boucle. (concision)
- **src/app.js:82, 121** — Message 429 écrit deux fois. (concision)
- **src/store.js:4-8** — `kind()` vérifie un type qui ne vient jamais du client, et la colonne a déjà un `CHECK`. (concision)
- **src/users.js:22** — `resetSql` ne sert qu'une fois. (concision)
- **public/sync.js:117, 149** — Aiguillage d'erreur 401/`setup`/`admin` écrit deux fois (`stateError` et `flush`). (concision)
- **public/crypto.js, compte.js, users.js** — Exports inutilisés : `PBKDF2_ITERATIONS`, `toB64`, `formModal`, `signIn`, `publicUser`. (concision)

## Constats écartés

- Absence de `X-Frame-Options` dans `vercel.json` : aucun scénario de clickjacking plausible avec un cookie `SameSite=Lax` (écarté par l'agent sécurité lui-même).
