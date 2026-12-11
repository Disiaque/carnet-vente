# Contribuer

## Flux de travail

1. Partir de `main` à jour et créer une branche : `feat/…` (fonctionnalité), `fix/…` (correction) ou `chore/…` (outillage, dépendances).
2. Garder des commits petits, au format [Conventional Commits](https://www.conventionalcommits.org/fr/) :
   `feat: export du stock en CSV`, `fix: bénéfice faux pour les lots`, `docs: …`, `test: …`, `refactor: …`, `chore: …`.
3. Lancer `npm run check` avant de pousser.
4. Ouvrir une Pull Request vers `main`. La CI (lint, format, tests) doit être verte. Une fois le déploiement Vercel en place (v0.6), chaque PR aura une URL de preview pour tester sur téléphone.
5. Merger en « squash » ; la branche est ensuite supprimée.

`main` doit toujours être déployable.

## Versions

Les versions sont des **tags git** (`vX.Y.Z`, [SemVer](https://semver.org/lang/fr/)), pas des dossiers copiés. Les dossiers de `archive/` sont l'historique d'avant git ; on ne les modifie plus.

```bash
npm version minor   # met à jour package.json et crée le tag
git push --follow-tags
```

## Règles du projet

- **Compatibilité des données** : les sauvegardes JSON et la base doivent toujours s'ouvrir. Exceptions assumées : la migration 002 ([ADR-0013](projet/decisions/ADR-0013-chiffrement-bout-en-bout.md)) et l'abandon du `localStorage` ([ADR-0015](projet/decisions/ADR-0015-carnet-uniquement-sur-le-serveur.md)).
- **Règles techniques** (validation, migrations, synchro) : voir les ADR 0002, 0007 et 0015 dans [`projet/decisions/`](projet/decisions/), et la liste de vérification du modèle de PR.
- **Décisions** : les décisions structurantes sont des ADR dans `projet/decisions/` (coffre Obsidian `projet/`, qui porte aussi la roadmap et les tâches). Une PR qui change une décision ajoute une ADR qui remplace l'ancienne (`/decision`).
- **Langue** : interface en français, tutoiement.
- **Secrets** : uniquement dans `.env` (local) ou dans les variables Vercel, jamais commités.
