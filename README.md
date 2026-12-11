# Carnet de ventes

Application web mobile (iPhone et PC) pour suivre des ventes de pièces de monnaie sur eBay, Leboncoin et Facebook. Elle couvre les ventes, le bénéfice net (commissions, port, virements), le stock acheté en lots (une pièce du stock pré-remplit la vente), un bilan détaillé avec graphiques d’évolution, et un onglet Compte (réglages, export Excel, sauvegardes JSON, déconnexion).

- **Frontend** : HTML/CSS/JS vanilla, sans étape de build (`public/`)
- **API** : [Hono](https://hono.dev) (`src/`), comptes multiples gérés par un admin
- **Chiffrement de bout en bout** : chaque carnet est chiffré dans le navigateur avec le mot de passe de son vendeur ; ni le serveur ni l'admin ne peuvent le lire
- **Base de données** : SQLite via [libSQL](https://github.com/tursodatabase/libsql-client-ts). C'est un fichier en local et [Turso](https://turso.tech) en production.
- **Hébergement visé** : Vercel (fichiers statiques et fonction `api/`)

## Démarrer en local

Prérequis : Node.js 22 (`nvm use`).

```bash
npm install
cp .env.example .env      # puis choisir SESSION_SECRET
npm run admin -- create ton@email.fr   # crée le compte admin
npm run dev               # http://localhost:3000
```

Connecte-toi avec le compte admin : tu arrives sur `/admin.html`, où tu ajoutes les vendeurs (toi compris, avec un autre e-mail). Chaque vendeur reçoit un mot de passe provisoire ; à sa première connexion, il choisit le sien et reçoit une **clé de secours**, seul moyen de retrouver son carnet s'il oublie son mot de passe.

La base `data/carnet.db` est créée et migrée automatiquement au démarrage.

Pour reprendre tes données existantes, exporte la sauvegarde JSON depuis l'ancienne version (onglet **Bilan** de l'ancienne version, **Compte** depuis la v0.6, puis **Télécharger une sauvegarde**), connecte-toi avec ton compte vendeur et utilise **Restaurer un fichier**. **Fais cet export avant d'ouvrir la nouvelle version** : elle efface au chargement le carnet gardé dans le navigateur.

## Commandes

| Commande                                   | Rôle                                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `npm run dev`                              | Serveur local, redémarre si `src/` ou `server.js` change                                 |
| `npm start`                                | Serveur local sans rechargement                                                          |
| `npm test`                                 | Tests (`node:test`)                                                                      |
| `npm test -- --test-name-pattern="import"` | Un seul test (par nom)                                                                   |
| `npm run lint` / `npm run format`          | ESLint / Prettier                                                                        |
| `npm run check`                            | Lint, format et tests (comme la CI)                                                      |
| `npm run db:migrate`                       | Applique les migrations SQL                                                              |
| `npm run admin -- create\|password e-mail` | Crée un admin / change son mot de passe                                                  |
| `npm run demo`                             | Sauvegarde fictive 2026 (`data/demo-2026.json`) à restaurer dans un compte de test local |

## Variables d'environnement

| Variable              | Rôle                                                         |
| --------------------- | ------------------------------------------------------------ |
| `SESSION_SECRET`      | Secret serveur (long et aléatoire)                           |
| `DATABASE_URL`        | `file:data/carnet.db` en local, `libsql://…` (Turso) en prod |
| `DATABASE_AUTH_TOKEN` | Jeton Turso (prod uniquement)                                |
| `PORT`                | Port du serveur local (3000 par défaut)                      |

## Où vivent les données

Le carnet vit uniquement sur le serveur, chiffré ([ADR-0015](projet/decisions/ADR-0015-carnet-uniquement-sur-le-serveur.md)). Le navigateur ne garde que la clé de chiffrement, effacée à la déconnexion. Chaque modification est envoyée tout de suite ; sans réseau, l'app affiche « Pas de connexion » et reprend au retour du réseau. Une sauvegarde JSON (onglet **Bilan**) reste le moyen de garder une copie chez soi.

## Déploiement (Vercel)

Cette partie est préparée mais pas encore testée en production.

1. Crée une base Turso et récupère son URL et son jeton.
2. Importe le repo GitHub dans Vercel (pas de build command, dossier de sortie `public`, voir `vercel.json`).
3. Renseigne `SESSION_SECRET`, `DATABASE_URL` et `DATABASE_AUTH_TOKEN` dans les variables d'environnement Vercel, puis crée l'admin depuis ta machine avec ces mêmes `DATABASE_URL` et `DATABASE_AUTH_TOKEN` (`npm run admin -- create …`).
4. Chaque PR obtient une URL de preview. Un merge sur `main` déploie en production.

## Structure

```
public/      app (index.html), admin (admin.html), base.css, validate.js (règles), sync.js, compte.js, crypto.js, api.js, exports.js
src/         API Hono : app.js (routes), store.js (données chiffrées), users.js (comptes), auth.js (sessions), db.js, runtime.js
api/         point d'entrée Vercel
migrations/  schéma SQL versionné
scripts/     migrate, admin, demo
tests/       tests API, validation et chiffrement
archive/     anciennes versions figées (référence, ne pas modifier)
projet/      coffre Obsidian : décisions (ADR), roadmap, tâches, journal, revues
```

Voir [CONTRIBUTING.md](CONTRIBUTING.md) pour la façon de travailler sur le projet.
