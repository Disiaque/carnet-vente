---
statut: acceptée
date: 2026-12-11
tags: [decision, processus, github, deploiement]
---

# ADR-0016 — Repo GitHub sur le compte Disiaque

## Contexte

Le compte Vercel Hobby retenu pour le déploiement est connecté avec le GitHub **Disiaque** et ne pouvait pas déployer `comesaignol/carnet-vente`. Sur un repo privé, Vercel Hobby refuse aussi les commits dont l'auteur n'est pas le propriétaire du compte Vercel.

## Décision

- Le repo a été transféré le 2026-12-11 vers **`Disiaque/carnet-vente`** (privé). L'ancienne adresse redirige.
- L'authentification passe par `gh`, connecté en Disiaque avec les droits `repo` et `workflow`, via le helper git global. La configuration git locale de comesaignol (helper av-toiture et nom d'utilisateur) est supprimée.
- L'identité de commit locale devient `Disiaque <83474331+Disiaque@users.noreply.github.com>`. L'historique existant n'est pas réécrit.

## Conséquences

- `gh` est de nouveau autorisé pour les PR, les issues et l'API.
- Le projet ne dépend plus du token `~/.config/av-toiture/github-token`, ni de son expiration au 2026-12-30.
- Les commits sont attribués au propriétaire du compte Vercel : les previews et la production se déploient.

## Alternatives écartées

- Rester sur comesaignol — le compte Vercel ne voit pas le repo, et l'auteur des commits serait refusé.
- Compte Vercel séparé lié à comesaignol — un compte de plus à gérer pour un seul utilisateur.
- Déployer avec la CLI Vercel — perte des previews de PR et du déploiement automatique sur `main`.
