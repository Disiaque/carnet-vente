---
statut: acceptée
date: 2026-12-06
tags: [decision, securite, donnees]
---

# ADR-0013 — Chiffrement de bout en bout

## Contexte

Les carnets de plusieurs vendeurs sont sur le même serveur (Turso). Ni l'admin, ni l'hébergeur, ni quelqu'un qui volerait la base ne doivent pouvoir les lire.

## Décision

Le chiffrement se fait dans le navigateur, avec WebCrypto et sans dépendance (`public/crypto.js`) :

- `PBKDF2-SHA256` (600 000 itérations) sur le mot de passe et un sel propre au compte, suivi de HKDF. Il en sort `authKey`, envoyée au serveur qui n'en stocke que le SHA-256, et `KEK`, qui ne quitte jamais l'appareil.
- Une clé de données (DEK) AES-GCM 256 par vendeur. Le serveur la stocke enveloppée deux fois : par la KEK et par une **clé de secours** de 128 bits, affichée une seule fois.
- Chaque vente, chaque achat et la méta sont chiffrés en AES-GCM (IV aléatoire, `type:id` en données associées). La table `records(user_id, kind, id, blob)` remplace `sales`, `stock` et `meta`.
- Chaque modification est chiffrée à l'envoi ; l'état reçu est déchiffré puis validé dans le navigateur.
- La DEK est gardée non extractible dans IndexedDB : on peut recharger l'app sans retaper le mot de passe.

Cette décision remplace [[ADR-0005-stockage-json-par-ligne]]. Elle restreint [[ADR-0007-validation-unique]] : `validate.js` reste la seule source de règles, mais il ne s'applique plus que dans le navigateur, avant le chiffrement. Le serveur ne valide que l'enveloppe (identifiant, base64, taille).

## Conséquences

- Un mot de passe oublié se récupère avec la clé de secours. Sans elle, l'admin ne peut que réinitialiser le compte, ce qui efface définitivement le carnet ; seule une sauvegarde JSON permet de le restaurer ([[ADR-0015-carnet-uniquement-sur-le-serveur]]).
- La migration 002 supprime les tables en clair (`sales`, `stock`, `meta`) sans les convertir : le serveur ne peut pas les chiffrer. Chaque carnet repart d'une sauvegarde JSON restaurée dans l'app ([[ADR-0015-carnet-uniquement-sur-le-serveur]]). Rien n'était encore déployé ; c'est la seule exception à la règle « les carnets existants en base doivent toujours s'ouvrir ».
- L'import en ligne de commande (`db:import`) disparaît : l'import passe par la restauration dans l'app. Les requêtes SQL sur les ventes deviennent impossibles.
- Limites assumées :
  - les identifiants (horodatages) et le nombre d'enregistrements restent visibles ;
  - un serveur compromis pourrait servir un JavaScript malveillant ;
  - confiance au premier accès : l'admin connaît le mot de passe provisoire et pourrait faire la première configuration à la place du vendeur, garder la DEK (jamais renouvelée) et lui donner ensuite « son » mot de passe. Parade : « Mon compte » affiche la date à laquelle le mot de passe a été choisi (migration 003) ; un vendeur qui ne l'a pas choisi lui-même demande une réinitialisation.

## Alternatives écartées

- Chiffrement au repos côté serveur (clé dans l'environnement) : quiconque a accès à Vercel pourrait tout lire.
- Argon2 : absent de WebCrypto ; il demanderait une bibliothèque WebAssembly vendorisée.
