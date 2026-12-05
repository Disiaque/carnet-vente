---
tags: [roadmap]
---

# Roadmap

## ✔ v0.1 → v0.4 — app autonome (avant git)

Artefact Claude, puis localStorage seul, export Excel, champ qualité. Voir les tags git.

## ✔ v0.5 — serveur local et base

API Hono, SQLite, synchro hors ligne, mot de passe, outillage et CI. [[ADR-0002-sqlite-libsql-turso]], [[ADR-0006-synchro-hors-ligne]].

## v0.6 — PWA et mise en ligne

- Repo GitHub privé, CI active.
- Manifeste, service worker, icônes (installable sur l'écran d'accueil iPhone).
- Déploiement Vercel + base Turso ; reprise des données réelles.

## Plus tard

- Reformater et découper `public/index.html`.
- Limitation des tentatives de connexion.
