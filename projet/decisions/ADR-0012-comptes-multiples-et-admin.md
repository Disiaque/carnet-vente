---
statut: acceptée
date: 2026-12-06
tags: [decision, securite]
---

# ADR-0012 — Comptes multiples et rôle admin

## Contexte

Le carnet doit servir à plusieurs vendeurs, chacun avec ses données, sur un nombre de comptes limité et géré à la main. Le cookie signé sans état d'[[ADR-0004-mot-de-passe-unique]] ne permet pas de couper une session.

## Décision

- Table `users` (e-mail, rôle `admin` ou `vendeur`, statut `actif` ou `suspendu`). Pas d'inscription : l'admin crée les vendeurs avec un mot de passe provisoire, à changer à la première connexion.
- L'admin est un compte séparé, sans carnet, créé en ligne de commande (`npm run admin -- create e-mail`). Il liste, ajoute, suspend, réactive, réinitialise et supprime les vendeurs (`/admin.html`), mais n'a aucun accès aux données.
- Sessions en base (`sessions`) : le cookie `HttpOnly` porte un jeton aléatoire dont seule l'empreinte est stockée. Une suspension, un changement de mot de passe, une récupération ou une réinitialisation ferment les sessions concernées.
- Les tentatives de connexion et de récupération sont limitées en base (`login_attempts`) : 5 essais par e-mail et 30 par IP sur 15 minutes. Chaque tentative est comptée avant la vérification, dans une même transaction.
- Pas d'envoi d'e-mails : l'admin transmet lui-même le mot de passe provisoire.
- La déconnexion efface la clé de l'appareil ; le carnet n'y est jamais stocké ([[ADR-0015-carnet-uniquement-sur-le-serveur]]).
- Quota par compte : 50 000 enregistrements et 32 Mo chiffrés au plus.

Cette décision remplace [[ADR-0004-mot-de-passe-unique]].

## Conséquences

- `APP_PASSWORD` disparaît ; `SESSION_SECRET` sert aux sels factices (e-mails inconnus non révélés).
- Toutes les données sont filtrées par `user_id`.
- Les admins ne se gèrent qu'en ligne de commande.
- La signature `createApp({db, password, secret})` d'[[ADR-0003-api-hono]] devient `createApp({db, secret})`.
- Limite assumée : connaître l'e-mail d'un compte suffit pour le bloquer 15 minutes, et ce blocage peut être renouvelé indéfiniment. On préfère cela à des essais illimités depuis plusieurs IP ; l'admin peut agir via la base si cela arrive.

## Alternatives écartées

- Auth.js, Supabase ou Clerk : dépendances et services tiers disproportionnés pour quelques comptes, et peu compatibles avec le chiffrement de bout en bout.
- Un vendeur qui serait aussi admin : il mélangerait les rôles et donnerait à l'admin accès à un carnet.
