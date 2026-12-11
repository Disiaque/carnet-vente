---
statut: remplacée
date: 2026-12-05
tags: [decision, frontend, synchro]
---

# ADR-0006 — Synchro hors ligne par file d'attente

Remplacée par [[ADR-0015-carnet-uniquement-sur-le-serveur]].

## Contexte

L'app est surtout utilisée sur iPhone, parfois sans réseau. Elle doit rester utilisable et ne rien perdre.

## Décision

Le `localStorage` reste la copie immédiate. `public/sync.js` met chaque modification dans une file persistée (`carnet-ventes-queue`), une opération par objet (la plus récente remplace l'ancienne), envoyée dès que possible. L'état serveur n'est rechargé que lorsque la file est vide. Contrat : `index.html` appelle `save()` puis `sync(…)` à chaque mutation.

## Conséquences

- Toute nouvelle mutation dans `index.html` doit appeler le hook `sync(…)` correspondant.
- Conflits entre appareils : la dernière écriture gagne, par objet.

## Alternatives écartées

- Envoyer l'état complet à chaque modification — écrase les changements d'un autre appareil.
- CRDT / horodatage par champ — complexité disproportionnée pour un seul utilisateur.
