---
statut: remplacée
date: 2026-12-05
tags: [decision, processus, github]
---

# ADR-0011 — Repo GitHub sur le compte comesaignol

Remplacée par [[ADR-0016-compte-github-disiaque]].

## Contexte

La CLI `gh` de la machine est connectée au compte **Disiaque**. L'utilisateur veut héberger le projet sur le compte **comesaignol**, comme av-toiture, en réutilisant le même token.

## Décision

- Repo **privé** `comesaignol/carnet-vente`, créé via l'API GitHub.
- Authentification limitée à ce repo par la **configuration git locale** :
  - helper `~/.config/av-toiture/git-credential.sh` ;
  - nom d'utilisateur `comesaignol` ;
  - le token reste hors du repo, dans `~/.config/av-toiture/github-token`, partagé avec av-toiture.
- Identité de commit locale : `Côme Saignol <saignol.c@gmail.com>`. L'historique d'avant le premier push a été réécrit à ce nom ; les tags v0.1.0 à v0.5.0 ont été conservés.
- Le token est un token classic avec les droits `repo` et `workflow`. `workflow` est nécessaire pour pousser `.github/workflows/`.

## Conséquences

- Ne pas utiliser `gh` pour ce repo (PR, issues, API) : il agirait en tant que Disiaque. Passer par `git` ou par l'API avec `curl` et le token.
- **Le token expire le 2026-12-30** ; son renouvellement vaut pour les deux projets. La procédure est dans la note `vault/Campagnes/C03 - Mise en production.md` d'av-toiture.
- Le projet dépend d'un fichier rangé sous `~/.config/av-toiture/` : déplacer ou renommer ce dossier casse le push.

## Alternatives écartées

- Compte Disiaque via `gh` — ce n'est pas le compte voulu.
- Token dédié à carnet-vente — un renouvellement de plus à gérer, sans gain pour un seul utilisateur.
- Pousser sans la CI pour se passer du droit `workflow` — perte de la vérification automatique des PR.
