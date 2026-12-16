# demo-cmdb

Mini CMDB fictive pour démos : des **éléments de configuration (CI)** — applications, services,
bases de données, serveurs — et les **relations** entre eux (dépend de, est hébergé sur,
communique avec). Volontairement petite, pour être enrichie pas à pas.

**100 % client léger** : HTML + CSS + JavaScript, sans serveur, sans installation, sans compilation,
sans dépendance. Il suffit d'un navigateur.

## Utiliser l'appli

Télécharge le repo (sur GitHub : *Code → Download ZIP*), dézippe, puis **double-clique sur
`index.html`**. C'est tout.

- **Éléments** : liste avec recherche et filtres, création, fiche détaillée, modification, suppression.
- **Fiche d'un CI** : relations sortantes et entrantes, ajout et suppression de relations.
- **Graphe** : vue des relations par colonnes (application → service → base → serveur).
  Survole un CI pour mettre ses liens en évidence, clique pour ouvrir sa fiche.

Les modifications faites dans l'appli sont gardées dans le navigateur (copie de travail) et
signalées par le bandeau « modification(s) non publiée(s) ». Elles ne touchent pas le repo tant que
tu ne les as pas publiées (voir ci-dessous).

## Partager via git avec l'interface web uniquement

La source de vérité est **un seul fichier : `data/cmdb.js`** (un CI ou une relation par ligne, trié,
pour des diffs lisibles). Pas besoin de client git.

### 1. Créer le repo (une seule fois)

1. Crée un repo vide sur GitHub ou GitLab (interface web).
2. Dézippe l'archive sur ton poste et envoie **le contenu du dossier** dans le repo :
   GitHub : *Add file → Upload files* (tu peux glisser-déposer tous les fichiers et dossiers) ;
   GitLab : *+ → Upload file* (un fichier à la fois, ou crée le repo par import).
3. Valide le commit.

### 2. Publier tes modifications

1. Dans l'appli, clique sur **Exporter** : le navigateur télécharge `cmdb.js`.
2. Dans le repo, ouvre le dossier `data/`, puis *Add file → Upload files*, dépose `cmdb.js` :
   il **remplace** l'existant. (S'il s'appelle `cmdb (1).js`, renomme-le d'abord en `cmdb.js`.)
3. Valide le commit, idéalement sur une **nouvelle branche** puis une demande de fusion (PR/MR).

Variante : sur GitHub, ouvre `data/cmdb.js` → icône crayon → colle le contenu du fichier exporté.

### 3. Récupérer les modifications des autres

Re-télécharge le repo (*Download ZIP*) et ouvre `index.html`. Si tu avais des modifications locales
non publiées pendant que le fichier changeait, l'appli te le signale et te laisse choisir entre
**garder tes modifications** ou **charger le fichier**.

> Astuce : tu peux aussi activer **GitHub Pages / GitLab Pages** si ton organisation l'autorise ;
> l'appli est alors utilisable par simple lien, sans rien télécharger.

### Importer un fichier

Le bouton **Importer** remplace les données par un fichier `cmdb.js` (ou un JSON de même forme),
après validation et confirmation. Utile pour tester une version reçue d'un collègue.

## Structure du repo

```
index.html          page unique
css/style.css       styles
js/
  model.js          vocabulaire (types, environnements…), validation, (dé)sérialisation
  dom.js            helper pour construire du DOM (sans innerHTML)
  store.js          état, opérations (CRUD), copie de travail dans le navigateur
  graph.js          vue graphe en SVG
  views.js          liste, fiche, formulaire
  app.js            démarrage, routage, import / export
data/cmdb.js        les données (versionnées dans git)
tests/              tests.html (à ouvrir dans le navigateur), runner.js, tests.js
AGENTS.md           conventions pour ajouter une fonctionnalité
```

## Tests

Ouvre `tests/tests.html` dans le navigateur : la page affiche « ✓ N tests réussis » ou la liste
des échecs. (Facultatif, si Node est disponible : `node tests/run.js`.)

## Pourquoi ce choix technique

- **Scripts classiques, pas de modules ES** : les navigateurs bloquent les modules et le `fetch` de
  fichiers locaux en `file://`. Avec des scripts classiques, l'appli marche par double-clic.
- **Données dans un `.js`** (`window.CMDB_DATA = {…}`) pour la même raison.
- **Pas de CDN ni de npm** : rien à installer ; si une librairie est un jour nécessaire,
  on commite son fichier dans un dossier `vendor/`.
- **Identifiants lisibles** (`srv-web-01`) plutôt que des numéros : pas de conflits de fusion quand
  deux personnes ajoutent chacune un CI, et les diffs sont parlants.

## Limites

Pas de multi-utilisateur simultané (la synchronisation passe par git), pas d'authentification.
La copie de travail utilise le stockage du navigateur : elle est propre à ce navigateur et à ce
dossier, et peut être effacée avec les données de navigation. Exporte régulièrement.

## Pistes d'enrichissement

- **Analyse d'impact** : « que casse l'arrêt de `srv-db-01` ? » (parcours des relations entrantes)
- Champs libres par type de CI, nouveaux types et nouvelles relations
- Export CSV, historique des modifications
- Enregistrement direct dans le fichier du repo (API *File System Access*, Edge/Chrome) si un client
  git est un jour disponible
- Mise à jour directe via l'API GitHub / GitLab avec un jeton d'accès
