---
kanban-plugin: board
---

## À faire

- [ ] Renouveler le token GitHub comesaignol avant le 2026-12-30 ([[ADR-0011-compte-github-comesaignol]])
- [ ] PWA : manifeste, service worker, icônes (corrige aussi le favicon en 404)
- [ ] Déployer sur Vercel avec Turso et valider `api/index.js` en réel
- [ ] Importer les données réelles (sauvegarde JSON de l'ancienne app)
- [ ] Limiter les tentatives de connexion ([[ADR-0004-mot-de-passe-unique]])
- [ ] Reformater `public/index.html` (PR dédiée, sans changement de comportement)
- [ ] Intégrer au repo les tests navigateur de la synchro (Playwright : parcours complet + 8 scénarios de perte de données), lancés par la CI

## En cours

## Fait

- [x] Repo GitHub privé `comesaignol/carnet-vente` créé, `main` + tags poussés, CI verte ([[ADR-0011-compte-github-comesaignol]])
- [x] Relecture initiale corrigée : 27 constats (1 bloquant, 7 importants, 19 mineurs) ([[ADR-0010-fusion-premier-rattachement]]) — [[2026-12-05-relecture]]
- [x] Historique git rejoué (v0.1.0 → v0.4.0)
- [x] Serveur local, API, SQLite, synchro hors ligne (v0.5.0)
- [x] Outillage : ESLint, Prettier, tests, CI, docs
- [x] Coffre projet, ADR initiales et agents relecteurs

%% kanban:settings
```
{"kanban-plugin":"board","list-collapse":[false,false,false]}
```
%%
