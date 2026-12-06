# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"Carnet de ventes" is a mobile-first (iPhone) sales log for someone reselling coins (pièces) on eBay, Leboncoin (LBC) and Facebook. All UI text, identifiers and data fields are in French; keep new UI strings in French and use the same informal "tu" tone. CONTRIBUTING.md (in French) covers the workflow: branches, Conventional Commits, tags `vX.Y.Z` instead of copied version folders.

## Commands

The full list is in README.md. What matters when coding:

- `npm run dev` serves `public/` and `/api` at http://localhost:3000, with SQLite in `data/carnet.db`. It needs `.env` (`SESSION_SECRET`) and an admin account (`npm run admin -- create e-mail`).
- `npm run check` (lint, format check, tests) is what CI runs. Run a single test with `npm test -- --test-name-pattern="import"`.

## Architecture

- **No build step.** `public/` is served as-is, locally by `server.js` (`@hono/node-server` serveStatic) and on Vercel as the static output dir. Don't introduce a bundler or `import` npm packages from `public/`.
- **`public/index.html`** is the original app: dense, minified-looking inline script with one-letter helpers. It is excluded from Prettier and ESLint on purpose, like the compact `public/exports.js` (Excel export); make surgical edits there.
  - State is one global `S = {sales, stock, notes, fees, lastCountry, round}`, held in memory only.
  - Renderers (`renderList`, `renderStock`, `renderBilan`, `renderNotes`) rebuild their DOM from `S`.
  - Profit is `net(s) − achat − port`. `net` is `virmt` if a payout was recorded, otherwise `vente` minus the site fee %.
- **Sync layer.** Every mutation in index.html calls `sync("pushSale"|"dropSale"|"pushStock"|"dropStock"|"pushMeta"|"importAll", …)`. When you add a new mutation path, add the matching `sync(...)` call or the change is lost at the next reload.
  - `sync()` forwards to `window.carnetSync`, which is defined by `public/sync.js` (an ES module).
  - Ops are keyed per object, coalesced in an in-memory queue, encrypted (ADR-0013) and sent immediately. When nothing is pending, sync.js pulls `GET /api/state`, decrypts and validates it, and replaces `S` through `window.carnet.applyState`.
  - Until the carnet is loaded, or without the server, the app is blocked (`#omodal`: loading, or "Réessayer" / "Se déconnecter"). Pending ops (including a note being typed) stay in memory and are retried when the network comes back or after re-login to the same account. A rejected op (4xx) is dropped with a toast and the carnet is reloaded from the server.
  - The carnet lives only on the server (ADR-0015): never store carnet data in the browser; only the DEK is kept (IndexedDB). Legacy `carnet-ventes-*` localStorage keys are wiped on load.
  - index.html exposes `window.carnet = {getState, applyState, toast}` for this.
- **Accounts and end-to-end encryption** (ADR-0012, ADR-0013).
  - Key scheme: see ADR-0013 and the header of `public/crypto.js` (WebCrypto, also runs in Node). The server never receives a password, a key or plaintext.
  - `public/compte.js` handles login, first-login setup, recovery, the "Mon compte" panel, and the DEK, kept non-extractable in IndexedDB. `public/api.js` is the shared fetch wrapper.
  - Logout clears the DEK, the in-memory queue and the screen.
  - The admin (`public/admin.html`/`admin.js`) manages vendeurs and never sees data. Admins are created only via `scripts/admin.js`.
  - Never add a server-side feature that needs record contents.
  - `public/base.css` holds the styles shared by index.html, admin.html and compte.js's modals.
- **`public/validate.js`** is the single source of validation rules. It runs in the browser only, before encryption (and in tests). sync.js also exposes it as `window.carnetValidate`, which index.html uses to check a sale or stock item before saving it, and in `restoreBackup`.
  - A new sale or stock field must be accepted here (text fields are capped at 1000 characters), or the form refuses to save it and the restore fails; server rows that fail validation are skipped at load. Setting defaults (`SETTINGS`) also live only here.
  - Keep it dependency-free.
- **API.** `src/app.js` builds a Hono app under `/api`.
  - `createApp({db, secret})` is injectable for tests. The server validates only the envelope: ids, base64 and size.
  - `src/store.js` reads and writes encrypted rows in `records(user_id, kind, id, blob)`, always filtered by `user_id`. `src/users.js` handles accounts.
  - `src/auth.js` stores sessions in the DB (random cookie token, hashed) and rate-limits login and recovery attempts (`login_attempts`).
  - Guards: a session is required, then `vendor` (role vendeur and setup done) for data, and the admin role for `/admin/*`.
  - `hono/csrf` rejects unsafe requests with a form-like or missing content type (e.g. body-less `POST /auth/logout`) unless `Origin` or `Sec-Fetch-Site` is same-origin. JSON requests pass; tests always send `Origin`.
  - Entry points are `server.js` (local) and `api/index.js` (Vercel). Both go through `src/runtime.js`, which opens the DB and runs migrations.
- **DB.** libSQL client: `file:` URL locally, Turso `libsql://` in production, `:memory:` in tests.
  - Use `db.batch(...)` for atomic multi-statement writes, not `db.transaction()`, which opens a separate connection and breaks `:memory:`.
  - Schema changes go in a new `migrations/NNN_*.sql`. Never edit an applied migration.
- **`archive/`** holds frozen pre-git snapshots, and git history replays them as tags v0.1.0–v0.4.0. Don't modify them.

## Data compatibility

Real user data lives in the DB (encrypted) and in exported JSON backups; the rule and its two assumed exceptions are in CONTRIBUTING.md. When coding:

- New fields are optional with fallbacks; see `qualityOf()` in index.html.
- The backup envelope `{format:"carnet-ventes",version:1,data}` stays as it is.

## GitHub

The repo is `comesaignol/carnet-vente` (private). **Never use `gh` here**: it is logged in as another account (Disiaque). Use `git` (credentials come from the repo-local helper) or the GitHub API with `curl` and the token in `~/.config/av-toiture/github-token`; never print the token. See ADR-0011.

## Project management (`projet/`)

`projet/` is an Obsidian vault and the source of truth for decisions, roadmap and tasks; keep it in French.

- Before a structural change, read the accepted ADRs in `projet/decisions/`. Don't contradict one silently; propose a new ADR that replaces it.
- A new structural decision becomes an ADR (`/decision`); an ADR is never rewritten, only superseded.
- At the end of a work session, update `projet/Tâches.md` (Kanban format: keep the `## …` columns and the `%% kanban:settings %%` footer) and the day's journal (`/journal`).
- Reviews: `/relecture [diff]` runs the read-only agents in `.claude/agents/` (shared rules in `.claude/skills/relecture/regles.md`) and writes `projet/revues/`. Findings become tasks; nothing is fixed automatically.
- Don't duplicate information: docs link to the vault, the vault links to code and docs.
