---
tags: [accueil]
---

# Carnet de ventes — projet

## État

- Version courante : **v0.5.0** — serveur local, API et base SQLite, synchro iPhone ↔ PC.
- Code : [Disiaque/carnet-vente](https://github.com/Disiaque/carnet-vente) (privé, CI verte), voir [[ADR-0016-compte-github-disiaque]].
- Prochain jalon : v0.6. Les comptes, le chiffrement et le carnet sur le serveur sont en production sur Vercel depuis le 2026-12-11. Restent la validation avec les données réelles, le tag et la PWA (voir [[Roadmap]]).
- Travail en cours et à faire : [[Tâches]].

## Navigation

- [[Roadmap]] — jalons
- [[Tâches]] — tableau À faire / En cours / Fait
- `journal/` — une note par session
- `revues/` — rapports de `/relecture`

## Décisions

| ADR                                           | Sujet                                                           | Statut    |
| --------------------------------------------- | --------------------------------------------------------------- | --------- |
| [[ADR-0001-frontend-vanilla-sans-build]]      | Frontend vanilla sans build                                     | acceptée  |
| [[ADR-0002-sqlite-libsql-turso]]              | SQLite via libSQL, Turso en production                          | acceptée  |
| [[ADR-0003-api-hono]]                         | API Hono partagée local / Vercel                                | acceptée  |
| [[ADR-0004-mot-de-passe-unique]]              | Mot de passe unique et cookie signé                             | remplacée |
| [[ADR-0005-stockage-json-par-ligne]]          | Stockage JSON par ligne                                         | remplacée |
| [[ADR-0006-synchro-hors-ligne]]               | Synchro hors ligne par file d'attente                           | remplacée |
| [[ADR-0007-validation-unique]]                | Validation unique dans `validate.js`                            | acceptée  |
| [[ADR-0008-versions-par-tags]]                | Versions par tags git, `archive/` figé                          | acceptée  |
| [[ADR-0009-relecture-et-coffre]]              | Relecture par agents et coffre projet                           | acceptée  |
| [[ADR-0010-fusion-premier-rattachement]]      | Fusion au premier rattachement, suspension plutôt qu'écrasement | remplacée |
| [[ADR-0011-compte-github-comesaignol]]        | Repo GitHub sur le compte comesaignol                           | remplacée |
| [[ADR-0012-comptes-multiples-et-admin]]       | Comptes multiples, admin séparé, sessions en base               | acceptée  |
| [[ADR-0013-chiffrement-bout-en-bout]]         | Chiffrement de bout en bout, clé de secours                     | acceptée  |
| [[ADR-0014-relecteur-securite]]               | Quatrième relecteur : sécurité                                  | acceptée  |
| [[ADR-0015-carnet-uniquement-sur-le-serveur]] | Carnet uniquement sur le serveur, app bloquée hors ligne        | acceptée  |
| [[ADR-0016-compte-github-disiaque]]           | Repo GitHub sur le compte Disiaque                              | acceptée  |

## Commandes Claude Code

`/relecture`, `/decision`, `/journal` — détail dans `.claude/skills/`.
