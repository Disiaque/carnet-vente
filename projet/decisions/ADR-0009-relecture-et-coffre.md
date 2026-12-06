---
statut: acceptée
date: 2026-12-05
tags: [decision, processus]
---

# ADR-0009 — Relecture par agents et coffre projet

Complétée par [[ADR-0014-relecteur-securite]] (quatrième relecteur).

## Contexte

Les décisions se prenaient en conversation sans trace durable, et rien ne garantissait la cohérence ni la concision du code et de la doc.

## Décision

- Coffre Obsidian `projet/`, versionné : source de vérité des décisions (ADR), de la roadmap, des tâches (`Tâches.md`, seule source) et du journal.
- Trois agents relecteurs en lecture seule (`.claude/agents/`) : cohérence, concision, docs. La commande `/relecture` les orchestre et écrit un rapport dans `revues/` ; les constats retenus deviennent des tâches. Rien n'est corrigé automatiquement.
- Commandes `/decision` et `/journal` pour tenir le coffre à jour.

## Conséquences

- Toute décision structurante passe par une ADR ; une PR qui change une décision ajoute ou remplace une ADR.
- Une information vit à un seul endroit : la doc renvoie au coffre plutôt que de répéter.

## Alternatives écartées

- GitHub Issues pour les tâches — dépend du repo distant, hors ligne impossible.
- Corrections automatiques par les relecteurs — tu gardes la main sur ce qui change.
