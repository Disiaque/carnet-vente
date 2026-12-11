## Quoi et pourquoi

<!-- Ce que change la PR et le besoin auquel elle répond. Lien vers l'issue : Closes #… -->

## Comment tester

<!-- Étapes pour vérifier à la main (npm run dev, écran concerné, données d'exemple…) -->

## Vérifications

- [ ] `npm run check` passe (lint, format, tests)
- [ ] Testé dans le navigateur, y compris sur mobile si l'interface change
- [ ] Données existantes compatibles : anciennes sauvegardes JSON toujours restaurables, aucune donnée du carnet écrite dans le navigateur
- [ ] Nouveau champ de vente ou de stock : règles mises à jour dans `public/validate.js`
- [ ] Changement de schéma SQL : nouvelle migration `migrations/NNN_*.sql` (jamais modifier une migration déjà jouée)
