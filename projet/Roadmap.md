---
tags: [roadmap]
---

# Roadmap

## ✔ v0.1 → v0.4 — app autonome (avant git)

Artefact Claude, puis localStorage seul, export Excel, champ qualité. Voir les tags git.

## ✔ v0.5 — serveur local et base

API Hono, SQLite, synchro hors ligne, mot de passe, outillage et CI. [[ADR-0002-sqlite-libsql-turso]], [[ADR-0006-synchro-hors-ligne]].

## ✔ v0.6 — Comptes et mise en ligne

Comptes multiples gérés par un admin, carnets chiffrés de bout en bout et stockés uniquement sur le serveur ([[ADR-0012-comptes-multiples-et-admin]], [[ADR-0013-chiffrement-bout-en-bout]], [[ADR-0015-carnet-uniquement-sur-le-serveur]]). En ligne sur Vercel avec Turso depuis le 2026-12-11, avec les données réelles. Vente pré-remplie depuis le stock, graphiques du Bilan, onglet Compte.

## v0.7 — App installable (PWA)

L'app installable sur l'iPhone : interface en cache, données en ligne ([[ADR-0015-carnet-uniquement-sur-le-serveur]]). Détail dans [[Tâches]].

## Plus tard

Dette technique et durcissement, voir [[Tâches]].
