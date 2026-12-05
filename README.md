# Carnet de ventes

Application web mobile (iPhone et PC) pour suivre des ventes de pièces de monnaie sur eBay, Leboncoin et Facebook. Elle couvre les ventes, le bénéfice net (commissions, port, virements), le stock acheté en lots, une feuille de brouillon, un bilan détaillé, l'export Excel et les sauvegardes JSON.

- **Frontend** : HTML/CSS/JS vanilla, sans étape de build (`public/`)
- **API** : [Hono](https://hono.dev) (`src/`), protégée par un mot de passe unique
- **Base de données** : SQLite via [libSQL](https://github.com/tursodatabase/libsql-client-ts). C'est un fichier en local et [Turso](https://turso.tech) en production.
- **Hébergement visé** : Vercel (fichiers statiques et fonction `api/`)

## Démarrer en local

Prérequis : Node.js 22 (`nvm use`).

```bash
npm install
cp .env.example .env      # puis choisir APP_PASSWORD et SESSION_SECRET
npm run dev               # http://localhost:3000
```

La base `data/carnet.db` est créée et migrée automatiquement au démarrage.

Pour reprendre tes données existantes, exporte la sauvegarde JSON depuis l'ancienne version (onglet **Bilan**, puis **Télécharger une sauvegarde**). Ensuite, au choix :

- ouvre le carnet local et utilise **Restaurer un fichier** ;
- ou importe-la en ligne de commande : `npm run db:import -- sauvegarde-carnet-AAAA-MM-JJ.json`.

Au premier lancement, si le serveur est vide et que le navigateur contient déjà des ventes, l'app propose de les envoyer.

## Commandes

| Commande                                   | Rôle                                                     |
| ------------------------------------------ | -------------------------------------------------------- |
| `npm run dev`                              | Serveur local, redémarre si `src/` ou `server.js` change |
| `npm start`                                | Serveur local sans rechargement                          |
| `npm test`                                 | Tests (`node:test`)                                      |
| `npm test -- --test-name-pattern="import"` | Un seul test (par nom)                                   |
| `npm run lint` / `npm run format`          | ESLint / Prettier                                        |
| `npm run check`                            | Lint, format et tests (comme la CI)                      |
| `npm run db:migrate`                       | Applique les migrations SQL                              |
| `npm run db:import -- fichier.json`        | Remplace la base par une sauvegarde JSON                 |

## Variables d'environnement

| Variable              | Rôle                                                          |
| --------------------- | ------------------------------------------------------------- |
| `APP_PASSWORD`        | Mot de passe d'accès au carnet                                |
| `SESSION_SECRET`      | Clé de signature des cookies de session (longue et aléatoire) |
| `DATABASE_URL`        | `file:data/carnet.db` en local, `libsql://…` (Turso) en prod  |
| `DATABASE_AUTH_TOKEN` | Jeton Turso (prod uniquement)                                 |
| `PORT`                | Port du serveur local (3000 par défaut)                       |

## Fonctionnement de la synchronisation

L'app reste utilisable hors ligne : le `localStorage` garde une copie du carnet. Chaque modification part dans une file d'attente, envoyée à l'API dès que le réseau et la session le permettent. À l'ouverture et au retour sur l'app, l'état du serveur est rechargé, ce qui permet de passer de l'iPhone au PC.

## Déploiement (Vercel)

Cette partie est préparée mais pas encore testée en production.

1. Crée une base Turso et récupère son URL et son jeton.
2. Importe le repo GitHub dans Vercel (pas de build command, dossier de sortie `public`, voir `vercel.json`).
3. Renseigne `APP_PASSWORD`, `SESSION_SECRET`, `DATABASE_URL` et `DATABASE_AUTH_TOKEN` dans les variables d'environnement Vercel.
4. Chaque PR obtient une URL de preview. Un merge sur `main` déploie en production.

## Structure

```
public/      app (index.html), validate.js (règles partagées), sync.js, exports.js
src/         API Hono : app.js (routes), store.js (SQL), auth.js, db.js (connexion + migrations), runtime.js (démarrage commun)
api/         point d'entrée Vercel
migrations/  schéma SQL versionné
scripts/     migrate, import
tests/       tests API et validation
archive/     anciennes versions figées (référence, ne pas modifier)
projet/      coffre Obsidian : décisions (ADR), roadmap, tâches, journal, revues
```

Voir [CONTRIBUTING.md](CONTRIBUTING.md) pour la façon de travailler sur le projet.
