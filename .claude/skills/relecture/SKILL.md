---
name: relecture
description: Relecture du Carnet de ventes par quatre agents en lecture seule (cohérence, concision, docs, sécurité), vérification des constats, rapport daté dans projet/revues/ et tâches ajoutées à projet/Tâches.md. Ne corrige rien.
argument-hint: '[diff | chemin…]  (défaut : toute la codebase)'
disable-model-invocation: true
---

# /relecture

Périmètre demandé : `$ARGUMENTS`

- vide → toute la codebase (code, doc, coffre `projet/`) ;
- `diff` → les changements de la branche courante depuis `main` (`git diff main...HEAD` et fichiers non commités) ;
- sinon → les chemins indiqués.

## Étapes

1. **Préparer** : détermine la liste des fichiers du périmètre et la date du jour (`date +%F`).
2. **Lancer en parallèle** (un seul message, quatre appels Agent) `relecteur-coherence`, `relecteur-concision`, `relecteur-docs` et `relecteur-securite`. Donne à chacun le périmètre exact (liste de fichiers ou commande de diff). Rappelle-leur `.claude/skills/relecture/regles.md`.
3. **Vérifier chaque constat** toi-même dans le code avant de le retenir :
   - l'emplacement `fichier:ligne` existe et dit bien ce qui est affirmé ;
   - le constat ne contredit pas une ADR acceptée de `projet/decisions/` ;
   - fusionne les doublons entre agents.
     Les autres vont dans « Constats écartés » avec la raison en une ligne.
4. **Écrire le rapport** `projet/revues/AAAA-MM-JJ-relecture.md` à partir de `projet/modeles/revue.md` (si le fichier existe déjà ce jour-là, suffixe `-2`, `-3`…). Renseigne `perimetre` dans le frontmatter. Chaque constat : `**fichier:ligne** — constat. Preuve : … Suggestion : … (agent)`.
5. **Créer les tâches** : pour chaque constat retenu **bloquant ou important**, ajoute une ligne dans la colonne `## À faire` de `projet/Tâches.md` :
   `- [ ] [gravité] constat court — [[AAAA-MM-JJ-relecture]]`
   Les mineurs restent seulement dans le rapport. N'ajoute pas une tâche qui existe déjà.
6. **Résumer** à l'utilisateur, en français : nombre de constats par gravité, les 3 à 5 plus importants, le lien vers le rapport. **Ne corrige rien** : l'utilisateur choisit ensuite ce qu'on traite.
