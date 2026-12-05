---
statut: acceptée
date: 2026-12-05
tags: [decision, processus]
---

# ADR-0008 — Versions par tags git, `archive/` figé

## Contexte

Avant git, chaque version était un dossier copié (`Original/`, `Version-1..3/`).

## Décision

Les versions sont des tags SemVer (`vX.Y.Z`). L'historique a été rejoué en commits (tags `v0.1.0` à `v0.4.0`). Les dossiers d'origine sont conservés dans `archive/` et ne sont plus modifiés.

## Conséquences

- Travail par branches `feat/…`, `fix/…`, `chore/…` et PR vers `main` (voir `CONTRIBUTING.md`).

## Alternatives écartées

- Supprimer `archive/` — gardé pour ouvrir une ancienne version sans git.
