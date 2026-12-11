---
statut: remplacée
date: 2026-12-05
tags: [decision, donnees]
---

# ADR-0005 — Stockage JSON par ligne

Remplacée par [[ADR-0013-chiffrement-bout-en-bout]].

## Contexte

Les champs d'une vente évoluent au fil des versions (ex. `quality` ajouté en v3).

## Décision

Tables `sales` et `stock` : objet complet en JSON dans `data`, avec `id` et `date` extraits en colonnes (tri, index). `meta` stocke `notes`, `fees`, `lastCountry`, `round` en clé/valeur JSON.

## Conséquences

- Ajouter un champ ne demande pas de migration SQL, seulement `public/validate.js` ([[ADR-0007-validation-unique]]).
- Requêtes analytiques en SQL plus verbeuses (`json_extract`).

## Alternatives écartées

- Une colonne par champ — migration à chaque évolution du formulaire.
