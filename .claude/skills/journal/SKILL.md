---
name: journal
description: Met à jour la note de session du jour dans projet/journal/ (fait, décidé, reste à faire) et le tableau projet/Tâches.md du Carnet de ventes. À utiliser en fin de session de travail ou quand l'utilisateur demande de faire le point.
---

# /journal

1. **Note du jour** : `projet/journal/AAAA-MM-JJ.md` (date via `date +%F`). Crée-la depuis `projet/modeles/journal.md` si elle n'existe pas ; sinon complète les sections existantes sans dupliquer.
2. **Contenu**, à partir de la conversation et de `git log` depuis la dernière note :
   - **Fait** : changements concrets (une ligne chacun, avec fichier ou commit si utile) ;
   - **Décidé** : liens `[[ADR-…]]` créés ou modifiés ; une décision importante sans ADR → propose `/decision` ;
   - **Reste à faire** : renvoie à [[Tâches]] plutôt que de répéter la liste.
3. **Tâches** (`projet/Tâches.md`) : déplace vers `## En cours` / `## Fait` (case cochée) ce qui a avancé ; ajoute les nouvelles tâches apparues dans `## À faire`.
4. **Roadmap** : si un jalon de `projet/Roadmap.md` est atteint, marque-le `✔`.
5. Résume les mises à jour en 2–3 lignes.
