---
statut: acceptée
date: 2026-12-05
tags: [decision, donnees]
---

# ADR-0007 — Validation unique dans `public/validate.js`

## Contexte

Les mêmes règles (vente, stock, sauvegarde) sont nécessaires dans le navigateur (restauration) et dans l'API.

## Décision

Un module ES sans dépendance, `public/validate.js`, importé par l'API, les scripts et le navigateur (exposé en `window.carnetValidate` pour `exports.js`).

## Conséquences

- Un champ nouveau ou renommé se valide là et nulle part ailleurs.
- Les règles ne doivent jamais rejeter des données existantes (anciennes sauvegardes).

## Alternatives écartées

- Script UMD — incompatible avec `"type": "module"` côté Node.
- Bibliothèque de schéma (zod) — demanderait un build côté navigateur ([[ADR-0001-frontend-vanilla-sans-build]]).
