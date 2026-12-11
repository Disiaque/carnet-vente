---
kanban-plugin: board
---

## À faire

- [ ] **Prochaine session (1/2)** : tester en local toute la branche multi-utilisateurs (PR #3) — checklist dans [[2026-12-06#Prochaine session]]
- [ ] **Prochaine session (2/2)** : premier déploiement sur Vercel avec Turso (sauvegarde JSON d'abord, fusion de la PR #3, admin créé en prod, restauration) — checklist dans [[2026-12-06#Prochaine session]]
- [ ] PWA : manifeste, service worker (interface seulement, pas les données : [[ADR-0015-carnet-uniquement-sur-le-serveur]]), icônes (corrige aussi le favicon en 404)
- [ ] Reformater `public/index.html` (PR dédiée, sans changement de comportement)
- [ ] Intégrer au repo les tests navigateur (Playwright, lancés par la CI) : parcours complet, blocage hors ligne et reprise, comptes (première connexion, récupération, déconnexion)

## En cours

- [ ] Comptes multiples, chiffrement de bout en bout, panneau admin, sur la branche `feat/multi-utilisateurs` ([[ADR-0012-comptes-multiples-et-admin]], [[ADR-0013-chiffrement-bout-en-bout]])

## Fait

- [x] Relecture stock / Bilan / démo corrigée : 12 constats (1 important, 11 mineurs ; `MOIS` gardé) — [[2026-12-11-relecture]]
- [x] Commit et PR de la branche multi-utilisateurs (PR #3)
- [x] Relecture 3 corrigée : 29 constats (3 importants, 26 mineurs) — [[2026-12-06-relecture-3]]
- [x] Relecture 2 corrigée : 26 constats (11 importants, 15 mineurs) — [[2026-12-06-relecture-2]]
- [x] Carnet uniquement sur le serveur : plus rien dans le navigateur sauf la clé, app bloquée hors ligne ([[ADR-0015-carnet-uniquement-sur-le-serveur]])
- [x] Relecture du diff multi-utilisateurs corrigée : 29 constats (1 bloquant, 6 importants, 22 mineurs) — [[2026-12-06-relecture]]
- [x] Limiter les tentatives de connexion et de récupération ([[ADR-0012-comptes-multiples-et-admin]])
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
