---
statut: acceptée
date: 2026-12-05
tags: [decision, frontend]
---

# ADR-0001 — Frontend vanilla sans build

## Contexte

L'app existante (Version-3) est un `index.html` autonome en HTML/CSS/JS vanilla, déjà fonctionnel sur iPhone et PC. Objectif : la professionnaliser sans la réécrire.

## Décision

`public/` est servi tel quel, sans bundler ni framework. Les nouveaux modules navigateur sont des modules ES natifs (`sync.js`, `validate.js`).

## Conséquences

- Pas d'`import` de paquets npm côté navigateur ; les bibliothèques sont vendorisées (`jszip.min.js`).
- `index.html` (code compact historique) est exclu de Prettier/ESLint ; son reformatage est une tâche à part.
- Le carnet doit être servi en HTTP (les modules ES ne se chargent pas en `file://`).

## Alternatives écartées

- Vite + vanilla — outillage en plus pour un gain faible à ce stade.
- Framework (React/Svelte) — réécriture, s'éloigne de la base existante.
