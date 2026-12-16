/*
 * views.js — vues « liste », « fiche CI » et formulaire d'édition.
 * Chaque vue reçoit un contexte { store, go(path), openItemForm(item) } et retourne un élément DOM.
 */
(function () {
  'use strict';

  var CMDB = window.CMDB;
  var h = CMDB.h;

  // Filtres de la liste, conservés quand on revient dessus
  var filters = { q: '', type: '', environment: '', status: '' };

  function badge(kind, list, value) {
    return h('span', { class: 'badge ' + kind + '-' + value }, CMDB.labelOf(list, value));
  }

  function itemLink(id) {
    return h('a', { href: '#/items/' + encodeURIComponent(id), class: 'item-link' }, id);
  }

  function optionList(list, selected, emptyLabel) {
    var options = list.map(function (o) {
      return h('option', { value: o.value }, o.label);
    });
    if (emptyLabel !== undefined) options.unshift(h('option', { value: '' }, emptyLabel));
    return options;
  }

  // --- Liste -----------------------------------------------------------------

  function itemsView(ctx) {
    var store = ctx.store;
    var tbody = h('tbody');
    var counter = h('span', { class: 'muted' });
    var empty = h('p', { class: 'empty' }, 'Aucun CI ne correspond aux filtres.');

    function refresh() {
      var all = store.items();
      var degree = {};
      store.relations().forEach(function (r) {
        degree[r.source] = (degree[r.source] || 0) + 1;
        degree[r.target] = (degree[r.target] || 0) + 1;
      });
      var q = filters.q.toLowerCase();
      var rows = all.filter(function (i) {
        if (filters.type && i.type !== filters.type) return false;
        if (filters.environment && i.environment !== filters.environment) return false;
        if (filters.status && i.status !== filters.status) return false;
        if (!q) return true;
        return (
          i.id.indexOf(q) !== -1 ||
          (i.owner || '').toLowerCase().indexOf(q) !== -1 ||
          (i.description || '').toLowerCase().indexOf(q) !== -1
        );
      });
      tbody.replaceChildren.apply(
        tbody,
        rows.map(function (i) {
          return h(
            'tr',
            {
              class: 'clickable',
              onclick: function (ev) {
                if (ev.target.tagName !== 'A') ctx.go('/items/' + encodeURIComponent(i.id));
              },
            },
            h('td', {}, itemLink(i.id), i.description ? h('div', { class: 'muted small' }, i.description) : null),
            h('td', {}, CMDB.labelOf(CMDB.TYPES, i.type)),
            h('td', {}, badge('env', CMDB.ENVIRONMENTS, i.environment)),
            h('td', {}, badge('status', CMDB.STATUSES, i.status)),
            h('td', {}, i.owner || h('span', { class: 'muted' }, '—')),
            h('td', { class: 'num' }, String(degree[i.id] || 0))
          );
        })
      );
      empty.hidden = rows.length > 0;
      counter.textContent = rows.length + ' CI affiché(s) sur ' + all.length;
    }

    function filterSelect(field, list, label) {
      return h(
        'select',
        {
          'aria-label': label,
          value: filters[field],
          onchange: function (ev) {
            filters[field] = ev.target.value;
            refresh();
          },
        },
        optionList(list, filters[field], label + ' : tous')
      );
    }

    var search = h('input', {
      type: 'search',
      placeholder: 'Rechercher un CI…',
      'aria-label': 'Rechercher',
      value: filters.q,
      oninput: function (ev) {
        filters.q = ev.target.value;
        refresh();
      },
    });

    var view = h(
      'section',
      {},
      h(
        'div',
        { class: 'toolbar' },
        search,
        filterSelect('type', CMDB.TYPES, 'Type'),
        filterSelect('environment', CMDB.ENVIRONMENTS, 'Environnement'),
        filterSelect('status', CMDB.STATUSES, 'Statut'),
        h('span', { class: 'spacer' }),
        h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: function () {
              ctx.openItemForm(null);
            },
          },
          '+ Nouveau CI'
        )
      ),
      h(
        'table',
        { class: 'table' },
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            h('th', {}, 'Nom'),
            h('th', {}, 'Type'),
            h('th', {}, 'Environnement'),
            h('th', {}, 'Statut'),
            h('th', {}, 'Responsable'),
            h('th', { class: 'num' }, 'Relations')
          )
        ),
        tbody
      ),
      empty,
      h('p', { class: 'small' }, counter)
    );
    refresh();
    return view;
  }

  // --- Fiche d'un CI ---------------------------------------------------------

  function detailView(ctx, id) {
    var store = ctx.store;
    var item = store.item(id);
    if (!item) {
      return h(
        'section',
        {},
        h('h1', {}, 'CI introuvable'),
        h('p', {}, 'Aucun CI nommé « ' + id + ' ».'),
        h('a', { href: '#/items' }, '← Retour à la liste')
      );
    }

    var rels = store.relationsOf(id);
    var error = h('p', { class: 'error', role: 'alert' });

    function relatedMeta(otherId) {
      var other = store.item(otherId);
      return other
        ? h('span', { class: 'muted small' }, CMDB.labelOf(CMDB.TYPES, other.type) + ' · ' + CMDB.labelOf(CMDB.ENVIRONMENTS, other.environment))
        : null;
    }

    function removeButton(rel) {
      return h(
        'button',
        {
          class: 'btn ghost small',
          type: 'button',
          title: 'Supprimer cette relation',
          'aria-label': 'Supprimer la relation ' + CMDB.relationKey(rel),
          onclick: function () {
            store.deleteRelation(rel);
          },
        },
        '✕'
      );
    }

    var outgoing = rels.outgoing.map(function (r) {
      return h(
        'li',
        {},
        h('span', { class: 'rel-label' }, CMDB.labelOf(CMDB.RELATION_TYPES, r.type)),
        itemLink(r.target),
        relatedMeta(r.target),
        h('span', { class: 'spacer' }),
        removeButton(r)
      );
    });

    var incoming = rels.incoming.map(function (r) {
      var inverse = CMDB.RELATION_TYPES.filter(function (t) {
        return t.value === r.type;
      })[0].inverse;
      return h(
        'li',
        {},
        h('span', { class: 'rel-label' }, inverse),
        itemLink(r.source),
        relatedMeta(r.source),
        h('span', { class: 'spacer' }),
        removeButton(r)
      );
    });

    // Formulaire d'ajout de relation (ce CI est la source)
    var typeSelect = h(
      'select',
      { 'aria-label': 'Type de relation' },
      CMDB.RELATION_TYPES.map(function (t) {
        return h('option', { value: t.value }, t.label);
      })
    );
    var targetSelect = h(
      'select',
      { 'aria-label': 'CI cible' },
      store
        .items()
        .filter(function (i) {
          return i.id !== id;
        })
        .map(function (i) {
          return h('option', { value: i.id }, i.id);
        })
    );
    var addForm = h(
      'form',
      {
        class: 'inline-form',
        onsubmit: function (ev) {
          ev.preventDefault();
          try {
            store.addRelation({ source: id, type: typeSelect.value, target: targetSelect.value });
          } catch (e) {
            error.textContent = e.message;
          }
        },
      },
      h('strong', {}, id),
      typeSelect,
      targetSelect,
      h('button', { class: 'btn', type: 'submit' }, 'Ajouter')
    );

    return h(
      'section',
      { class: 'detail' },
      h('p', { class: 'small' }, h('a', { href: '#/items' }, '← Tous les CI')),
      h(
        'div',
        { class: 'detail-head' },
        h('h1', {}, item.id),
        badge('env', CMDB.ENVIRONMENTS, item.environment),
        badge('status', CMDB.STATUSES, item.status),
        h('span', { class: 'spacer' }),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: function () {
              ctx.openItemForm(item);
            },
          },
          'Modifier'
        ),
        h(
          'button',
          {
            class: 'btn danger',
            type: 'button',
            onclick: function () {
              var n = rels.outgoing.length + rels.incoming.length;
              var msg = 'Supprimer « ' + id + ' » ?' + (n ? ' Ses ' + n + ' relation(s) seront supprimées aussi.' : '');
              if (window.confirm(msg)) {
                store.deleteItem(id);
                ctx.go('/items');
              }
            },
          },
          'Supprimer'
        )
      ),
      h(
        'dl',
        { class: 'facts' },
        h('dt', {}, 'Type'),
        h('dd', {}, CMDB.labelOf(CMDB.TYPES, item.type)),
        h('dt', {}, 'Responsable'),
        h('dd', {}, item.owner || '—'),
        h('dt', {}, 'Description'),
        h('dd', {}, item.description || '—')
      ),
      h('h2', {}, 'Relations sortantes ', h('span', { class: 'muted' }, '(' + rels.outgoing.length + ')')),
      outgoing.length ? h('ul', { class: 'rel-list' }, outgoing) : h('p', { class: 'muted' }, 'Aucune.'),
      h('h2', {}, 'Relations entrantes ', h('span', { class: 'muted' }, '(' + rels.incoming.length + ')')),
      incoming.length ? h('ul', { class: 'rel-list' }, incoming) : h('p', { class: 'muted' }, 'Aucune.'),
      h('h3', {}, 'Ajouter une relation'),
      targetSelect.options.length ? addForm : h('p', { class: 'muted' }, 'Crée un autre CI pour pouvoir les relier.'),
      error
    );
  }

  // --- Formulaire (création / édition) dans une fenêtre modale ---------------

  function openItemForm(ctx, item) {
    var store = ctx.store;
    var editing = !!item;
    var error = h('p', { class: 'error', role: 'alert' });

    var idInput = h('input', {
      type: 'text',
      required: true,
      autocomplete: 'off',
      spellcheck: 'false',
      placeholder: 'ex. srv-web-03',
      value: editing ? item.id : '',
    });
    var typeSelect = h('select', { value: editing ? item.type : 'server' }, optionList(CMDB.TYPES));
    var envSelect = h('select', { value: editing ? item.environment : 'dev' }, optionList(CMDB.ENVIRONMENTS));
    var statusSelect = h('select', { value: editing ? item.status : 'active' }, optionList(CMDB.STATUSES));
    var ownerInput = h('input', { type: 'text', autocomplete: 'off', value: editing ? item.owner || '' : '' });
    var descInput = h('textarea', { rows: '3' });
    descInput.value = editing ? item.description || '' : '';

    function field(label, control, hint) {
      return h('label', { class: 'field' }, h('span', {}, label), control, hint ? h('span', { class: 'muted small' }, hint) : null);
    }

    var dialog = h('dialog', { class: 'modal' });
    var form = h(
      'form',
      {
        onsubmit: function (ev) {
          ev.preventDefault();
          var values = {
            id: idInput.value,
            type: typeSelect.value,
            environment: envSelect.value,
            status: statusSelect.value,
            owner: ownerInput.value,
            description: descInput.value,
          };
          try {
            var saved = editing ? store.updateItem(item.id, values) : store.addItem(values);
            dialog.close();
            ctx.go('/items/' + encodeURIComponent(saved.id));
          } catch (e) {
            error.textContent = e.message;
          }
        },
      },
      h('h2', {}, editing ? 'Modifier « ' + item.id + ' »' : 'Nouveau CI'),
      field('Nom (identifiant)', idInput, editing ? 'Renommer met à jour les relations.' : 'Minuscules, chiffres, tirets.'),
      h('div', { class: 'grid3' }, field('Type', typeSelect), field('Environnement', envSelect), field('Statut', statusSelect)),
      field('Responsable', ownerInput),
      field('Description', descInput),
      error,
      h(
        'div',
        { class: 'actions' },
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: function () {
              dialog.close();
            },
          },
          'Annuler'
        ),
        h('button', { class: 'btn primary', type: 'submit' }, editing ? 'Enregistrer' : 'Créer')
      )
    );
    dialog.appendChild(form);
    dialog.addEventListener('close', function () {
      dialog.remove();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
    idInput.focus();
  }

  CMDB.views = {
    items: itemsView,
    detail: detailView,
    openItemForm: openItemForm,
  };
})();
