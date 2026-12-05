# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"Carnet de ventes" is a mobile-first (iPhone) sales log for someone reselling coins (pièces) on eBay, Leboncoin (LBC) and Facebook. All UI text, identifiers and data fields are in French; keep new UI strings in French and use the same informal "tu" tone. CONTRIBUTING.md (in French) covers the workflow: branches, Conventional Commits, tags `vX.Y.Z` instead of copied version folders.

## Commands

The full list is in README.md. What matters when coding:

- `npm run dev` serves `public/` and `/api` at http://localhost:3000, with SQLite in `data/carnet.db`. It needs `.env`.
- `npm run check` (lint, format check, tests) is what CI runs. Run a single test with `npm test -- --test-name-pattern="import"`.

## Architecture

- **No build step.** `public/` is served as-is, locally by `server.js` (`@hono/node-server` serveStatic) and on Vercel as the static output dir. Don't introduce a bundler or `import` npm packages from `public/`.
- **`public/index.html`** is the original app: dense, minified-looking inline script with one-letter helpers. It is excluded from Prettier and ESLint on purpose, like the compact `public/exports.js` (Excel export); make surgical edits there.
  - State is one global `S = {sales, stock, notes, fees, lastCountry, round}`, persisted to localStorage key `carnet-ventes-v1` via `save()`.
  - Renderers (`renderList`, `renderStock`, `renderBilan`, `renderNotes`) rebuild their DOM from `S`.
  - Profit is `net(s) − achat − port`. `net` is `virmt` if a payout was recorded, otherwise `vente` minus the site fee %.
- **Sync layer.** Every mutation in index.html calls `save()` and then `sync("pushSale"|"dropSale"|"pushStock"|"dropStock"|"pushMeta"|"importAll", …)`. When you add a new mutation path, add the matching `sync(...)` call or it won't reach the server.
  - `sync()` forwards to `window.carnetSync`, which is defined by `public/sync.js` (an ES module).
  - sync.js keeps a persisted offline queue in localStorage `carnet-ventes-queue`. Ops are keyed per object and coalesced, then flushed to the API.
  - When nothing is pending, sync.js pulls `GET /api/state` and replaces `S` through `window.carnet.applyState`.
  - A non-empty local carnet is never replaced without consent: upload to an empty server, or merge on a device's first sync (`mergeStates`, ADR-0010). A rejected op (4xx) or invalid local data suspends sync instead of dropping anything.
  - index.html exposes `window.carnet = {getState, applyState, toast}` for this.
- **`public/validate.js`** is the single source of validation rules. It is an ES module imported by both the API (`src/app.js`, `scripts/import.js`) and the browser. sync.js also exposes it as `window.carnetValidate`, which index.html's `restoreBackup` uses.
  - A new sale or stock field must be accepted here, or the server will reject it with 400 and the restore will fail. Setting defaults (`SETTINGS`) also live only here.
  - Keep it dependency-free.
- **API.** `src/app.js` builds a Hono app under `/api`, and `createApp({db, password, secret})` is injectable for tests.
  - `src/store.js` maps state to SQL. Rows keep the full object as JSON in a `data` column, with `id` and `date` extracted.
  - `src/auth.js` handles single-password login and an HMAC-signed session cookie.
  - `hono/csrf` rejects unsafe requests with a form-like or missing content type (e.g. body-less `POST /logout`) unless `Origin` or `Sec-Fetch-Site` is same-origin. JSON requests pass; tests always send `Origin`.
  - Entry points are `server.js` (local) and `api/index.js` (Vercel). Both go through `src/runtime.js`, which opens the DB and runs migrations.
- **DB.** libSQL client: `file:` URL locally, Turso `libsql://` in production, `:memory:` in tests.
  - Use `db.batch(...)` for atomic multi-statement writes, not `db.transaction()`, which opens a separate connection and breaks `:memory:`.
  - Schema changes go in a new `migrations/NNN_*.sql`. Never edit an applied migration.
- **`archive/`** holds frozen pre-git snapshots, and git history replays them as tags v0.1.0–v0.4.0. Don't modify them.

## Data compatibility

Real user data lives in browsers' localStorage, in exported JSON backups, and in the DB. Changes must keep old data loadable:

- New fields are optional with fallbacks; see `qualityOf()` in index.html.
- The `carnet-ventes-v1` key and the backup envelope `{format:"carnet-ventes",version:1,data}` stay as they are.

## GitHub

The repo is `comesaignol/carnet-vente` (private). **Never use `gh` here**: it is logged in as another account (Disiaque). Use `git` (credentials come from the repo-local helper) or the GitHub API with `curl` and the token in `~/.config/av-toiture/github-token`; never print the token. See ADR-0011.

## Project management (`projet/`)

`projet/` is an Obsidian vault and the source of truth for decisions, roadmap and tasks; keep it in French.

- Before a structural change, read the accepted ADRs in `projet/decisions/`. Don't contradict one silently; propose a new ADR that replaces it.
- A new structural decision becomes an ADR (`/decision`); an ADR is never rewritten, only superseded.
- At the end of a work session, update `projet/Tâches.md` (Kanban format: keep the `## …` columns and the `%% kanban:settings %%` footer) and the day's journal (`/journal`).
- Reviews: `/relecture [diff]` runs the read-only agents in `.claude/agents/` (shared rules in `.claude/skills/relecture/regles.md`) and writes `projet/revues/`. Findings become tasks; nothing is fixed automatically.
- Don't duplicate information: docs link to the vault, the vault links to code and docs.
