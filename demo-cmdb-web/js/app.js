/*
 * app.js — démarrage : en-tête, routage par « # », import / export.
 */
(function () {
  'use strict';

  var CMDB = window.CMDB;
  var h = CMDB.h;

  function getStorage() {
    try {
      var s = window.localStorage;
      s.setItem('demo-cmdb:probe', '1');
      s.removeItem('demo-cmdb:probe');
      return s;
    } catch (e) {
      return null; // stockage indisponible ou bloqué : l'appli fonctionne, sans copie de travail
    }
  }

  var store = CMDB.createStore({
    fileData: window.CMDB_DATA || { items: [], relations: [] },
    storage: getStorage(),
  });

  var ctx = {
    store: store,
    go: function (path) {
      window.location.hash = '#' + path;
    },
    openItemForm: function (item) {
      CMDB.views.openItemForm(ctx, item);
    },
  };

  // --- Export / import ---------------------------------------------------------

  function showDialog(title, body) {
    var dialog = h('dialog', { class: 'modal' });
    dialog.appendChild(
      h(
        'div',
        {},
        h('h2', {}, title),
        body,
        h(
          'div',
          { class: 'actions' },
          h(
            'button',
            {
              class: 'btn primary',
              type: 'button',
              onclick: function () {
                dialog.close();
              },
            },
            'Compris'
          )
        )
      )
    );
    dialog.addEventListener('close', function () {
      dialog.remove();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function exportFile() {
    var blob = new Blob([store.exportText()], { type: 'text/javascript;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = h('a', { href: url, download: 'cmdb.js' });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    showDialog(
      'Fichier cmdb.js téléchargé',
      h(
        'div',
        {},
        h('p', {}, 'Pour partager tes modifications, remplace data/cmdb.js dans ton repo git :'),
        h(
          'ol',
          {},
          h('li', {}, 'Dans l’interface web du repo, ouvre le dossier data/.'),
          h('li', {}, 'Ajoute le fichier (GitHub : « Add file » → « Upload files » ; GitLab : « + » → « Upload file »).'),
          h('li', {}, 'Dépose cmdb.js : il remplace l’existant. S’il s’appelle « cmdb (1).js », renomme-le d’abord.'),
          h('li', {}, 'Valide le commit (idéalement sur une branche, puis une demande de fusion).')
        ),
        h('p', { class: 'muted small' }, 'Les autres récupèrent le repo à jour (Download ZIP) et ouvrent index.html.')
      )
    );
  }

  function importFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = CMDB.parse(reader.result);
        var ok = window.confirm(
          'Remplacer les données actuelles par « ' + file.name + ' » (' + data.items.length + ' CI, ' + data.relations.length + ' relation(s)) ?'
        );
        if (ok) store.replaceAll(data);
      } catch (e) {
        window.alert('Import impossible :\n' + e.message);
      }
    };
    reader.onerror = function () {
      window.alert('Import impossible : lecture du fichier échouée.');
    };
    reader.readAsText(file);
  }

  // --- Structure de la page ----------------------------------------------------

  var statusEl = h('span', { class: 'sync' });
  var banners = h('div', { class: 'banners' });
  var main = h('main', { id: 'main' });
  var navItems = h('a', { href: '#/items' }, 'Éléments');
  var navGraph = h('a', { href: '#/graph' }, 'Graphe');
  var exportBtn = h('button', { class: 'btn', type: 'button', onclick: exportFile }, 'Exporter');
  var revertBtn = h(
    'button',
    {
      class: 'btn ghost',
      type: 'button',
      onclick: function () {
        if (window.confirm('Abandonner toutes tes modifications locales et revenir au contenu de data/cmdb.js ?')) {
          store.revert();
        }
      },
    },
    'Annuler mes modifications'
  );
  var fileInput = h('input', {
    type: 'file',
    accept: '.js,.json',
    hidden: true,
    onchange: function (ev) {
      var file = ev.target.files[0];
      ev.target.value = '';
      if (file) importFile(file);
    },
  });
  var importBtn = h(
    'button',
    {
      class: 'btn',
      type: 'button',
      onclick: function () {
        fileInput.click();
      },
    },
    'Importer'
  );

  var header = h(
    'header',
    { class: 'topbar' },
    h('span', { class: 'brand' }, 'Demo CMDB'),
    h('nav', {}, navItems, navGraph),
    h('span', { class: 'spacer' }),
    statusEl,
    revertBtn,
    importBtn,
    exportBtn,
    fileInput
  );

  // En-tête et bandeaux restent collés en haut : un avertissement ne doit pas pouvoir passer inaperçu.
  document.getElementById('app').append(h('div', { class: 'chrome' }, header, banners), main);

  function banner(kind, text, buttons) {
    return h('div', { class: 'banner ' + kind, role: 'status' }, h('span', {}, text), buttons || null);
  }

  function renderChrome(route) {
    var dirty = store.isDirty();
    var sum = store.summary();
    statusEl.className = 'sync ' + (dirty ? 'dirty' : 'clean');
    statusEl.textContent = dirty
      ? '● ' + sum.total + ' modification(s) non publiée(s)'
      : '✓ Identique à data/cmdb.js';
    statusEl.title = dirty
      ? 'CI : +' + sum.items.added + ' −' + sum.items.removed + ' ~' + sum.items.modified +
        ' · relations : +' + sum.relations.added + ' −' + sum.relations.removed
      : '';
    revertBtn.hidden = !dirty;
    exportBtn.className = 'btn' + (dirty ? ' primary' : '');
    navItems.className = route.name === 'items' || route.name === 'detail' ? 'active' : '';
    navGraph.className = route.name === 'graph' ? 'active' : '';

    var list = [];
    if (store.hasConflict()) {
      list.push(
        banner(
          'warn',
          'Le fichier data/cmdb.js a changé depuis tes dernières modifications locales. Que faire ?',
          h(
            'span',
            { class: 'banner-actions' },
            h('button', { class: 'btn', type: 'button', onclick: store.keepLocal }, 'Garder mes modifications'),
            h(
              'button',
              {
                class: 'btn danger',
                type: 'button',
                onclick: function () {
                  if (window.confirm('Perdre tes modifications locales et charger le fichier ?')) store.adoptFile();
                },
              },
              'Charger le fichier'
            )
          )
        )
      );
    }
    if (!store.isPersistent()) {
      list.push(
        banner(
          'warn',
          'Le stockage du navigateur est indisponible : tes modifications seront perdues à la fermeture de la page. Pense à exporter.'
        )
      );
    }
    banners.replaceChildren.apply(banners, list);
  }

  // --- Routage -----------------------------------------------------------------

  function parseRoute() {
    var path = window.location.hash.replace(/^#/, '') || '/items';
    var parts = path.split('/').filter(Boolean);
    if (parts[0] === 'graph') return { name: 'graph' };
    if (parts[0] === 'items' && parts[1]) return { name: 'detail', id: decodeURIComponent(parts[1]) };
    return { name: 'items' };
  }

  var lastPath = null;

  function render() {
    var route = parseRoute();
    var path = window.location.hash;
    renderChrome(route);

    var view;
    if (route.name === 'graph') {
      view = CMDB.renderGraph(store, {
        open: function (id) {
          ctx.go('/items/' + encodeURIComponent(id));
        },
      });
    } else if (route.name === 'detail') {
      view = CMDB.views.detail(ctx, route.id);
    } else {
      view = CMDB.views.items(ctx);
    }
    main.replaceChildren(view);

    if (path !== lastPath) window.scrollTo(0, 0);
    lastPath = path;
  }

  window.addEventListener('hashchange', render);
  store.subscribe(render);
  render();

  CMDB.store = store; // pratique pour explorer depuis la console du navigateur
})();
