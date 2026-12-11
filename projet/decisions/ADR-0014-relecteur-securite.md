---
statut: acceptée
date: 2026-12-06
tags: [decision, processus, securite]
---

# ADR-0014 — Relecteur sécurité

## Contexte

[[ADR-0009-relecture-et-coffre]] prévoit trois relecteurs (cohérence, concision, docs). Depuis l'arrivée des comptes multiples et du chiffrement de bout en bout ([[ADR-0012-comptes-multiples-et-admin]], [[ADR-0013-chiffrement-bout-en-bout]]), la sécurité n'est plus un point secondaire du relecteur de cohérence.

## Décision

Ajout d'un quatrième agent en lecture seule, `relecteur-securite`. Il couvre le contrôle d'accès, les sessions, le chiffrement, les fuites de données, XSS/CSRF, les secrets et la destruction de données. Chaque constat doit décrire un scénario d'attaque plausible. `/relecture` lance les quatre agents ; le relecteur de cohérence ne traite plus les failles. Le reste d'ADR-0009 est inchangé.

## Conséquences

- Une relecture coûte un agent de plus.
- Les limites assumées par ADR-0013 ne sont pas des constats.

## Alternatives écartées

- Garder la sécurité dans le relecteur de cohérence : point traité en une ligne, donc survolé.
- `/security-review` intégré à Claude Code : il ne connaît ni les ADR du projet, ni le format des rapports de `projet/revues/`.
