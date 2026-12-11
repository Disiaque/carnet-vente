---
statut: acceptée
date: 2026-12-06
tags: [decision, donnees, securite]
---

# ADR-0015 — Carnet uniquement sur le serveur

## Contexte

Le carnet est né dans le `localStorage` du navigateur. Avec la base ([[ADR-0002-sqlite-libsql-turso]]), il en existait deux copies : une locale, en clair, et une sur le serveur, chiffrée. Il fallait donc une file persistée, une fusion au premier rattachement et un contrôle du propriétaire des données locales. Ces mécanismes étaient la principale source de bugs et la seule limite du chiffrement ([[ADR-0013-chiffrement-bout-en-bout]]).

## Décision

- Le carnet vit uniquement sur le serveur. Le navigateur ne garde que la clé de données, non extractible, dans IndexedDB ([[ADR-0013-chiffrement-bout-en-bout]]). Elle est effacée à la déconnexion.
- À l'ouverture, le carnet est chargé du serveur et déchiffré. Chaque modification est envoyée tout de suite.
- Tant que le carnet n'est pas chargé, ou sans connexion au serveur, l'app est bloquée (écran « Chargement… » ou « Pas de connexion », avec « Réessayer » et « Se déconnecter »). Une modification envoyée au moment où le réseau tombe reste en mémoire et part au retour du réseau, si l'app n'a pas été fermée entre-temps.
- Les anciennes clés `carnet-ventes-*` du `localStorage` sont effacées au chargement, sans condition. Le seul moyen de récupérer un ancien carnet est une sauvegarde JSON restaurée dans l'app.
- Les données invalides ne partent jamais : ventes et achats sont validés avant d'être modifiés ou envoyés ; une ligne invalide reçue du serveur est ignorée.

Cette décision remplace [[ADR-0006-synchro-hors-ligne]] et [[ADR-0010-fusion-premier-rattachement]].

## Conséquences

- La file persistée, la fusion, la suspension de la synchro et le propriétaire local disparaissent (`sync.js`, `validate.js`).
- Plus de mode hors ligne : sur l'iPhone, il faut du réseau pour consulter ou saisir une vente. Une future PWA pourra mettre l'interface en cache, pas les données.
- La compatibilité des données porte désormais sur les sauvegardes JSON et la base, plus sur le `localStorage`.

## Alternatives écartées

- Garder la copie locale (ADR-0006) : deux sources de vérité, carnet en clair sur l'appareil.
- File d'attente gardée en mémoire avec saisie hors ligne : risque de perte silencieuse si l'app est fermée ; l'utilisateur a préféré un blocage net.
- Ne garder aucune clé (mot de passe à chaque ouverture) : environ 1 s de calcul et une saisie à chaque ouverture, pour un gain faible.
