---
date: 2026-12-11
perimetre: diff feat/multi-utilisateurs...feat/stock-bilan-demo (stock → vente, Feuille retirée, graphiques du Bilan, démo 2026)
tags: [revue]
---

# Relecture du 2026-12-11

## Synthèse

Périmètre : 9 fichiers, +244 / −51 lignes, dont `public/index.html` (+109 / −51), `scripts/demo.js` (146 lignes, nouveau) et `public/validate.js` (+1). Quatre relecteurs : cohérence, concision, docs, sécurité.

Constats retenus : 0 bloquant, 1 important, 11 mineurs. 2 constats écartés.

La branche est sobre. La suppression de la Feuille est propre : aucun reste, et `S.notes` est conservé pour la compatibilité. Il n'y a pas de XSS : tout le texte du carnet passe par `esc()`. Le seul vrai risque vient du graphique, qui interprète les dates pour la première fois. Or `validate.js` ne vérifie que leur format.

## Constats retenus

### Bloquant

### Important

- **public/index.html:273** — `buckets()` plante sur une date au bon format mais qui n'existe pas (`2026-13-01`, `2026-01-32`). `isDate` l'accepte, ce qui casse `renderBilan`, donc `init()` et `applyState`. Le carnet ne se charge plus (« Erreur inattendue » à chaque essai). Preuve : `public/validate.js:13` ne teste que `^\d{4}-\d{2}-\d{2}$`. `isValidSale` accepte `2026-13-01` (vérifié). `new Date("2026-13-01T12:00:00Z")` est invalide, et `o[perKey(...)]` vaut `undefined` au moment de `b.pf+=`. L'ancien code (`mm[k]||0`) ne pouvait pas planter. Le déclencheur est une sauvegarde retouchée à la main. Suggestion : dans `isDate`, vérifier l'aller-retour `new Date(v+"T12:00:00Z").toISOString().slice(0,10)===v` et borner les années (2000–2100), avec un test. Dans `buckets`, ignorer une vente sans période au lieu de planter. (cohérence, sécurité)

### Mineur

- **public/index.html:275** — La boucle de `buckets` avance jour par jour sur tout l'écart entre la première et la dernière vente. Elle tourne à chaque `renderAll` (`:228`), même quand le Bilan est caché. Une année mal tapée (`0202`) donne environ 670 000 itérations et des dizaines de milliers de barres. Preuve : `for(let d=new Date(ds[0]…);d<=end;d.setUTCDate(d.getUTCDate()+1))`. Suggestion : la borne d'années ci-dessus suffit en grande partie. Sinon, avancer d'une période et non d'un jour, ou ne calculer `evoCard` que si `#v-bilan` est visible. (cohérence, sécurité)
- **public/index.html:313** — Changer la période (`#per`) ne remet pas `evoSel` à zéro. Le point sélectionné désigne alors une autre période, et le défilement vers la fin ne se fait plus. Preuve : seul le clic sur une granularité fait `evoSel=-1` (`:312`). Suggestion : remettre `evoSel=-1` dans le gestionnaire de `#per`. (cohérence)
- **public/index.html:265** — Dans `lotCalc`, quand on change de pièce du stock, le site est remplacé mais la qualité ne l'est pas. La vente garde la qualité de la première pièce choisie. Preuve : la qualité n'est remplie que si `!qualitySelect.value`, alors que le site l'est tant que `dataset.touched` est absent. Suggestion : un drapeau `touched` sur `#quality`, comme pour `#site` (`:171`). (cohérence)
- **public/index.html:262** — « Vendre cette pièce » ferme la fiche d'achat sans enregistrer ce qui a été modifié, et sans prévenir. Preuve : `$("#ssell").onclick` ferme `#smodal` puis appelle `openForm()`, sans passer par `#ssave`. Suggestion : enregistrer d'abord (même chemin que `#ssave`), ou ne proposer le bouton que si la fiche n'a pas été modifiée. (cohérence)
- **public/sync.js:229** (et `:64`, `:246`, `CLAUDE.md:26`) — Ces commentaires justifient le regroupement des envois et la validation de la méta par « une note en cours de frappe ». Il n'y a plus d'éditeur de notes. Preuve : plus aucune écriture de `S.notes` dans index.html. `pushMeta` est appelé par les commissions (`oninput`), l'arrondi et le pays. Suggestion : « les commissions changent à chaque frappe » ; « ne doit pas bloquer les réglages » ; retirer « including a note being typed ». (concision, docs, cohérence)
- **README.md:71** — La section Structure indique `scripts/     migrate, admin`, sans `demo`. Suggestion : `migrate, admin, demo`. (docs)
- **public/index.html:265** — `lotCalc` répète dans ses deux branches (stock, lot saisi à la main) le calcul du coût unitaire, du prix d'achat et du texte. Suggestion : calculer `u` une fois, écrire achat et texte une fois, et ne garder dans `if(kk)` que la partie propre au stock. Gain : environ 200 caractères, et une seule formule. (concision)
- **public/index.html:93** et **:106** — Les options eBay / LBC / Facebook sont écrites deux fois (`#site`, `#ssite`), alors que les qualités viennent d'une seule source (`qualityOptions`). Suggestion : les générer depuis une constante. (concision)
- **public/index.html:280** — `fmtV` ne sert qu'une fois et répète le cas `qte` de `tick`. Suggestion : écrire l'expression directement dans le `<title>`. (concision)
- **public/index.html:304** et **:269** — La classe `cha` n'est utilisée nulle part. Le tableau `MOIS` reproduit `toLocaleDateString("fr-FR",{month:"short"})`. Suggestion : retirer `cha`. Ne remplacer `MOIS` que si `perLabel` est retouché de toute façon. (concision)
- **scripts/demo.js:71** — Le champ temporaire `_base` est ajouté aux achats puis retiré par `delete` (`:132`). Suggestion : une `Map` à part, comme `left`. Gain : environ 4 lignes. (concision)

## Constats écartés

- `projet/Tâches.md` et le journal ne parlent pas encore de la branche ni de l'ADR-0016 (docs, classé important). C'est la mise à jour prévue en fin de session (`/journal`), pas un défaut du diff.
- `projet/Tâches.md:25` mentionne encore `comesaignol/carnet-vente` (docs). C'est une tâche terminée, donc de l'historique, et l'ADR-0011 renvoie bien à l'ADR-0016.
