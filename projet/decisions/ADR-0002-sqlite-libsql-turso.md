---
statut: acceptée
date: 2026-12-05
tags: [decision, donnees]
---

# ADR-0002 — SQLite via libSQL, Turso en production

## Contexte

Les données ne vivaient que dans le `localStorage` d'un navigateur : rien n'était partagé entre l'iPhone et le PC. Il faut une base, d'abord en local, puis hébergée avec Vercel (qui ne conserve pas de fichiers).

## Décision

Client `@libsql/client` : fichier SQLite en local (`file:data/carnet.db`), Turso (`libsql://…`) en production, `:memory:` en test. Seule `DATABASE_URL` change. Schéma versionné dans `migrations/NNN_*.sql`, appliqué au démarrage.

## Conséquences

- Écritures multi-requêtes atomiques via `db.batch(…)` (pas `db.transaction()`, incompatible avec `:memory:`).
- Une migration appliquée ne se modifie jamais : on en ajoute une nouvelle.

## Alternatives écartées

- Postgres (Docker + Neon) — plus lourd pour un seul utilisateur.
- `better-sqlite3` — pas de chemin direct vers une base hébergée.
