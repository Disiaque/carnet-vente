---
statut: remplacée
date: 2026-12-05
tags: [decision, securite]
---

# ADR-0004 — Mot de passe unique et cookie signé

Remplacée par [[ADR-0012-comptes-multiples-et-admin]].

## Contexte

Un seul utilisateur ; l'app sera publique sur Vercel.

## Décision

`APP_PASSWORD` (comparaison en temps constant) ouvre une session : cookie `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS, signé HMAC avec `SESSION_SECRET`, valable 90 jours. `hono/csrf` bloque les requêtes de type formulaire cross-site.

## Conséquences

- Pas de limitation des tentatives de connexion pour l'instant : mot de passe long obligatoire en production.
- Changer `SESSION_SECRET` déconnecte tous les appareils.

## Alternatives écartées

- Comptes utilisateurs (Auth.js, Supabase) — inutile pour un seul vendeur.
