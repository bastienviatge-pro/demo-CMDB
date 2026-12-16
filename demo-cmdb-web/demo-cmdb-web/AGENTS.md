# AGENTS.md — conventions du repo

Ce fichier guide les développeurs et agents IA qui ajoutent des fonctionnalités à cette CMDB.

## Contraintes à respecter (importantes)

- **Aucune étape de build, aucune installation** : HTML, CSS et JavaScript « vanille » uniquement.
  Pas de TypeScript, de JSX, de bundler, ni de framework nécessitant une compilation.
- **Pas de CDN, pas de npm** dans l'appli. Une librairie tierce éventuelle est commitée telle quelle
  dans `vendor/` et chargée par `<script src="vendor/...">`.
- **L'appli doit continuer à fonctionner en ouvrant `index.html` par double-clic (`file://`)** :
  scripts classiques (`<script src>`), pas de `type="module"`, pas de `fetch` de fichiers locaux.
- Style de code : `var`/IIFE comme dans `js/` (compatible avec tout navigateur récent), un namespace
  global `window.CMDB`. Ne pas insérer de texte venant des données via `innerHTML` : utiliser
  `CMDB.h(...)` (js/dom.js) qui insère du texte.

## Architecture

| Fichier | Rôle |
|---|---|
| `js/model.js` | Vocabulaire (types, environnements, statuts, relations), validation, `serialize` / `parse` / `hash`. Sans DOM. |
| `js/store.js` | État et opérations (`addItem`, `updateItem`, `deleteItem`, `addRelation`, …), copie de travail (localStorage). Sans DOM. |
| `js/graph.js` | Vue graphe SVG. |
| `js/views.js` | Vues liste, fiche, formulaire modal. |
| `js/app.js` | Démarrage, en-tête, routage par `#`, import / export. |
| `data/cmdb.js` | Données (`window.CMDB_DATA`). Format produit par `CMDB.serialize` : ne pas le reformater à la main. |

L'ordre des `<script>` dans `index.html` compte : données, model, dom, store, graph, views, app.

## Ajouter une fonctionnalité

1. Logique métier et validation → `model.js` / `store.js` (testables sans navigateur).
2. Interface → `views.js` (ou un nouveau fichier `js/xxx.js` ajouté à `index.html`).
3. Si le vocabulaire change (nouveau type de CI, de relation…) : modifier les listes de `model.js` ;
   penser au CSS (`.env-*`, `.status-*`, `.edge-*`, `.swatch-*`) et à `COLUMN_ORDER` dans `graph.js`.
4. Tests dans `tests/tests.js` : au moins le cas nominal et un cas d'erreur.
5. Mettre à jour le `README.md` si le comportement visible change.

## Données

- Les identifiants de CI sont des slugs (`[a-z0-9][a-z0-9._-]*`), uniques. Les relations les référencent.
- Pas de numéros auto-incrémentés : ils provoquent des conflits de fusion.
- Si le format de `data/cmdb.js` évolue, `parse` doit rester capable de lire l'ancien format.

## Définition de « terminé »

- `tests/tests.html` affiche « ✓ N tests réussis » (ou `node tests/run.js` retourne 0).
- L'appli s'ouvre par double-clic sur `index.html`, sans erreur dans la console du navigateur.
- Aucun fichier généré ni dépendance ajoutés hors `vendor/`.
