---
statut: acceptée
date: 2026-12-05
tags: [decision, api]
---

# ADR-0003 — API Hono partagée entre local et Vercel

Signature de `createApp` modifiée par [[ADR-0012-comptes-multiples-et-admin]].

## Contexte

L'API doit tourner à l'identique en local et en fonction Vercel.

## Décision

`src/app.js` construit une app Hono sous `/api` (`createApp({db, password, secret})`, injectable pour les tests). Points d'entrée : `server.js` (local, sert aussi `public/`) et `api/index.js` (Vercel), tous deux via `src/runtime.js`.

## Conséquences

- Tests sans serveur HTTP via `app.request()`.
- L'entrée Vercel n'est pas encore validée en déploiement réel.

## Alternatives écartées

- `vercel dev` seul en local — impose un compte Vercel pour développer.
- Express — ne tourne pas nativement en handler Web standard.
