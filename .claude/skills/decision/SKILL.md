---
name: decision
description: Crée une nouvelle ADR numérotée dans projet/decisions/ pour le Carnet de ventes et la référence dans projet/Accueil.md. À utiliser quand une décision structurante est prise (architecture, données, outillage, processus), y compris pour remplacer une décision existante.
argument-hint: '<sujet de la décision>'
---

# /decision

Sujet : `$ARGUMENTS`

1. **Numéro** : prochain numéro libre après le plus grand `projet/decisions/ADR-NNNN-*.md`.
2. **Contenu** : à partir de la conversation et du code, rédige l'ADR avec `projet/modeles/decision.md` (frontmatter `statut`, `date` du jour, `tags`). Contexte, Décision, Conséquences : quelques lignes chacun ; Alternatives écartées : une ligne chacune. Si un point essentiel manque (le choix lui-même, une alternative sérieuse), demande-le avant d'écrire.
   - Statut `acceptée` si l'utilisateur a tranché, sinon `proposée`.
3. **Fichier** : `projet/decisions/ADR-NNNN-titre-court-en-kebab-case.md`.
4. **Remplacement** : si elle remplace une ADR, passe l'ancienne en `statut: remplacée` et ajoute en tête de son corps `Remplacée par [[ADR-NNNN-…]].` Ne réécris jamais le reste d'une ancienne ADR.
5. **Index** : ajoute une ligne au tableau « Décisions » de `projet/Accueil.md` (et mets à jour le statut d'une ADR remplacée).
6. **Cohérence** : si la décision change ce que disent `CLAUDE.md`, `README.md` ou `CONTRIBUTING.md`, signale-le à l'utilisateur et propose la modification (ne la fais pas sans accord).
