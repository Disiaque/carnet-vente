---
kanban-plugin: board
---

## À faire

- [ ] Créer le repo GitHub (privé) et pousser `main` + tags
- [ ] PWA : manifeste, service worker, icônes (corrige aussi le favicon en 404)
- [ ] Déployer sur Vercel avec Turso et valider `api/index.js` en réel
- [ ] Importer les données réelles (sauvegarde JSON de l'ancienne app)
- [ ] Limiter les tentatives de connexion ([[ADR-0004-mot-de-passe-unique]])
- [ ] Reformater `public/index.html` (PR dédiée, sans changement de comportement)
- [ ] [bloquant] Synchro : valider le local avant d'activer la synchro ; `pull()` n'écrase jamais un local non vide par un serveur vide — [[2026-12-05-relecture]]
- [ ] [important] Synchro : un 4xx (surtout import) ne doit pas afficher de succès ni laisser `pull()` effacer le local — [[2026-12-05-relecture]]
- [ ] [important] Synchro : `pull()` revérifie la file et `metaTimer` après le `GET` (frappe écrasée) — [[2026-12-05-relecture]]
- [ ] [important] Synchro : `localHasData` doit inclure les notes — [[2026-12-05-relecture]]
- [ ] [important] Synchro : confirmer avant d'écraser des données locales jamais synchronisées — [[2026-12-05-relecture]]
- [ ] [important] Supprimer `renderBilanOld()` (code mort) — [[2026-12-05-relecture]]
- [ ] [important] Valeurs par défaut des réglages : une seule source dans `validate.js` — [[2026-12-05-relecture]]
- [ ] [important] CONTRIBUTING : remplacer les règles répétées par des renvois aux ADR — [[2026-12-05-relecture]]

## En cours

## Fait

- [x] Historique git rejoué (v0.1.0 → v0.4.0)
- [x] Serveur local, API, SQLite, synchro hors ligne (v0.5.0)
- [x] Outillage : ESLint, Prettier, tests, CI, docs
- [x] Coffre projet, ADR initiales et agents relecteurs

%% kanban:settings
```
{"kanban-plugin":"board","list-collapse":[false,false,false]}
```
%%
