---
statut: remplacée
date: 2026-12-05
tags: [decision, synchro]
---

# ADR-0010 — Fusion au premier rattachement, suspension plutôt qu'écrasement

Remplacée par [[ADR-0015-carnet-uniquement-sur-le-serveur]].

## Contexte

La [[2026-12-05-relecture]] a montré plusieurs chemins où la synchro ([[ADR-0006-synchro-hors-ligne]]) remplaçait un carnet local non vide par l'état du serveur :

- données locales invalides ;
- modification refusée par le serveur ;
- notes seules ;
- appareil jamais synchronisé face à un serveur déjà rempli.

## Décision

Un carnet local non vide (ventes, stock ou notes) n'est jamais remplacé sans accord.

- **Serveur vide** : on propose d'envoyer le carnet de l'appareil.
- **Premier rattachement** d'un appareil (marqueur `carnet-ventes-synced` absent) face à un serveur non vide : on propose une **fusion** (`mergeStates` dans `public/validate.js`).
  - Les ventes et achats absents du serveur sont ajoutés.
  - Pour un même identifiant, la version du serveur est gardée.
  - Les notes de l'appareil sont ajoutées à la suite si elles sont nouvelles.
  - Ce choix a été fait par l'utilisateur.
- **Donnée refusée (4xx) ou carnet local invalide** : la synchro passe en mode `suspended`. La file est conservée, rien n'est envoyé ni écrasé, et l'utilisateur est invité à télécharger une sauvegarde.
- `pull()` n'applique pas l'état du serveur tant qu'une modification locale est en attente. Cela couvre la file d'attente et le délai d'envoi des notes, y compris pendant la requête.

## Conséquences

- [[ADR-0006-synchro-hors-ligne]] reste valable. La règle « dernière écriture gagne » s'applique une fois l'appareil rattaché.
- Après une fusion, une modification locale d'une vente qui existe aussi sur le serveur est perdue au profit de la version du serveur.
- Une synchro suspendue ne repart qu'après correction. Restaurer une sauvegarde valide la relance immédiatement.
- Les modifications en attente sont envoyées avant la comparaison avec le serveur. Si la fusion n'ajoute rien (par exemple un appareil synchronisé avant l'existence du marqueur), l'appareil s'aligne sans poser de question.
- Limite : un appareil resté longtemps hors ligne et jamais rattaché peut, s'il accepte la fusion, faire réapparaître une vente supprimée entre-temps sur un autre appareil.

## Alternatives écartées

- Remplacer après sauvegarde automatique — il faudrait réimporter à la main ce qui manquait.
- Demander à chaque conflit (fusionner ou remplacer) — question technique imposée à chaque fois.
- Écarter l'opération refusée et continuer — le `pull()` suivant faisait disparaître la donnée.
