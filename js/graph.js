/*
 * graph.js — vue « graphe » des relations, en SVG pur (aucune librairie).
 * Colonnes par type de CI (application → service → base → serveur), flèches source → cible.
 */
(function () {
  'use strict';

  var CMDB = window.CMDB;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  var COLUMN_ORDER = ['application', 'service', 'database', 'server'];
  var NODE_W = 190;
  var NODE_H = 44;
  var GAP_X = 120;
  var GAP_Y = 16;
  var PAD = 24;
  var HEADER = 30;
  var SIDE_ROOM = 70; // marge à droite pour les liens entre CI d'une même colonne

  // Filtres conservés d'un affichage à l'autre
  var state = { environment: '', hideRetired: false };

  function s(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) {
      el.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      el.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return el;
  }

  function truncate(text, max) {
    return text.length > max ? text.slice(0, max - 1) + '…' : text;
  }

  function average(values) {
    return values.reduce(function (a, b) {
      return a + b;
    }, 0) / values.length;
  }

  /** Calcule la position de chaque CI. Retourne null s'il n'y a rien à afficher. */
  function layout(items, relations) {
    var columns = COLUMN_ORDER.map(function (type, index) {
      return {
        type: type,
        index: index,
        nodes: items
          .filter(function (i) {
            return i.type === type;
          })
          .map(function (item) {
            return { item: item, col: null, x: 0, y: 0 };
          }),
      };
    }).filter(function (c) {
      return c.nodes.length > 0;
    });
    if (!columns.length) return null;

    var byId = {};
    columns.forEach(function (col, ci) {
      col.nodes.forEach(function (node) {
        node.col = ci;
        node.x = PAD + ci * (NODE_W + GAP_X);
        byId[node.item.id] = node;
      });
    });

    var edges = relations.filter(function (r) {
      return byId[r.source] && byId[r.target];
    });

    var maxCount = Math.max.apply(
      null,
      columns.map(function (c) {
        return c.nodes.length;
      })
    );
    var innerHeight = maxCount * NODE_H + (maxCount - 1) * GAP_Y;

    function place(col) {
      var height = col.nodes.length * NODE_H + (col.nodes.length - 1) * GAP_Y;
      var offset = (innerHeight - height) / 2;
      col.nodes.forEach(function (node, i) {
        node.y = HEADER + PAD + offset + i * (NODE_H + GAP_Y);
      });
    }

    columns.forEach(function (col) {
      col.nodes.sort(function (a, b) {
        return a.item.id < b.item.id ? -1 : 1;
      });
      place(col);
    });

    // Quelques passes « barycentre » pour réduire les croisements de liens
    for (var pass = 0; pass < 4; pass++) {
      columns.forEach(function (col) {
        col.nodes.forEach(function (node) {
          var ys = [];
          edges.forEach(function (e) {
            var other = e.source === node.item.id ? byId[e.target] : e.target === node.item.id ? byId[e.source] : null;
            if (other && other.col !== node.col) ys.push(other.y);
          });
          node.bary = ys.length ? average(ys) : node.y;
        });
        col.nodes.sort(function (a, b) {
          return a.bary - b.bary || (a.item.id < b.item.id ? -1 : 1);
        });
        place(col);
      });
    }

    return {
      columns: columns,
      edges: edges,
      byId: byId,
      width: PAD * 2 + columns.length * NODE_W + (columns.length - 1) * GAP_X + SIDE_ROOM,
      height: HEADER + PAD * 2 + innerHeight,
    };
  }

  function edgePath(a, b) {
    var y1 = a.y + NODE_H / 2;
    var y2 = b.y + NODE_H / 2;
    if (a.col === b.col) {
      var x = a.x + NODE_W;
      var bulge = 40 + Math.min(40, Math.abs(y2 - y1) / 6);
      return 'M' + x + ',' + y1 + ' C' + (x + bulge) + ',' + y1 + ' ' + (x + bulge) + ',' + y2 + ' ' + x + ',' + y2;
    }
    var toRight = b.x > a.x;
    var x1 = toRight ? a.x + NODE_W : a.x;
    var x2 = toRight ? b.x : b.x + NODE_W;
    var dx = Math.max(40, Math.abs(x2 - x1) / 2);
    var c1 = toRight ? x1 + dx : x1 - dx;
    var c2 = toRight ? x2 - dx : x2 + dx;
    return 'M' + x1 + ',' + y1 + ' C' + c1 + ',' + y1 + ' ' + c2 + ',' + y2 + ' ' + x2 + ',' + y2;
  }

  function buildSvg(layoutResult, hooks) {
    var svg = s('svg', {
      class: 'graph-svg',
      viewBox: '0 0 ' + layoutResult.width + ' ' + layoutResult.height,
      role: 'img',
      'aria-label': 'Graphe des relations entre CI',
    });

    var defs = s('defs');
    CMDB.RELATION_TYPES.forEach(function (rt) {
      defs.appendChild(
        s(
          'marker',
          {
            id: 'cmdb-arrow-' + rt.value,
            viewBox: '0 0 10 10',
            refX: '9',
            refY: '5',
            markerWidth: '7',
            markerHeight: '7',
            orient: 'auto',
          },
          s('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrow arrow-' + rt.value })
        )
      );
    });
    svg.appendChild(defs);

    // En-têtes de colonnes
    layoutResult.columns.forEach(function (col) {
      svg.appendChild(
        s(
          'text',
          { x: col.nodes[0].x + NODE_W / 2, y: HEADER - 8, class: 'col-title', 'text-anchor': 'middle' },
          CMDB.labelOf(CMDB.TYPES, col.type)
        )
      );
    });

    // Liens (sous les nœuds)
    var edgeEls = layoutResult.edges.map(function (e) {
      var path = s('path', {
        d: edgePath(layoutResult.byId[e.source], layoutResult.byId[e.target]),
        class: 'edge edge-' + e.type,
        'marker-end': 'url(#cmdb-arrow-' + e.type + ')',
      });
      path.appendChild(s('title', {}, e.source + ' ' + CMDB.labelOf(CMDB.RELATION_TYPES, e.type) + ' ' + e.target));
      svg.appendChild(path);
      return { el: path, rel: e };
    });

    // Nœuds
    var nodeEls = [];
    layoutResult.columns.forEach(function (col) {
      col.nodes.forEach(function (node) {
        var item = node.item;
        var g = s(
          'g',
          {
            class: 'node status-' + item.status,
            transform: 'translate(' + node.x + ',' + node.y + ')',
            tabindex: '0',
            role: 'link',
            'aria-label': item.id,
          },
          s('title', {}, item.id + ' — ' + CMDB.labelOf(CMDB.ENVIRONMENTS, item.environment) + ', ' + CMDB.labelOf(CMDB.STATUSES, item.status)),
          s('rect', { width: NODE_W, height: NODE_H, rx: 8, class: 'node-box env-' + item.environment }),
          s('text', { x: 12, y: 19, class: 'node-id' }, truncate(item.id, 24)),
          s(
            'text',
            { x: 12, y: 35, class: 'node-sub' },
            CMDB.labelOf(CMDB.ENVIRONMENTS, item.environment) +
              (item.status === 'active' ? '' : ' · ' + CMDB.labelOf(CMDB.STATUSES, item.status))
          )
        );
        g.addEventListener('click', function () {
          hooks.open(item.id);
        });
        g.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') hooks.open(item.id);
        });
        g.addEventListener('mouseenter', function () {
          highlight(item.id);
        });
        g.addEventListener('focus', function () {
          highlight(item.id);
        });
        g.addEventListener('mouseleave', clear);
        g.addEventListener('blur', clear);
        svg.appendChild(g);
        nodeEls.push({ el: g, id: item.id });
      });
    });

    function highlight(id) {
      var linked = {};
      linked[id] = true;
      edgeEls.forEach(function (e) {
        var touches = e.rel.source === id || e.rel.target === id;
        e.el.classList.toggle('dim', !touches);
        if (touches) {
          linked[e.rel.source] = true;
          linked[e.rel.target] = true;
        }
      });
      nodeEls.forEach(function (n) {
        n.el.classList.toggle('dim', !linked[n.id]);
      });
    }

    function clear() {
      edgeEls.forEach(function (e) {
        e.el.classList.remove('dim');
      });
      nodeEls.forEach(function (n) {
        n.el.classList.remove('dim');
      });
    }

    return svg;
  }

  /** Construit la vue complète (filtres + légende + graphe). hooks.open(id) ouvre la fiche d'un CI. */
  CMDB.renderGraph = function (store, hooks) {
    var h = CMDB.h;
    var holder = h('div', { class: 'graph-scroll' });

    function draw() {
      var items = store.items().filter(function (i) {
        if (state.environment && i.environment !== state.environment) return false;
        if (state.hideRetired && i.status === 'retired') return false;
        return true;
      });
      var result = layout(items, store.relations());
      holder.replaceChildren(
        result ? buildSvg(result, hooks) : h('p', { class: 'empty' }, 'Aucun CI à afficher avec ces filtres.')
      );
    }

    var envSelect = h(
      'select',
      {
        'aria-label': 'Environnement',
        value: state.environment,
        onchange: function (ev) {
          state.environment = ev.target.value;
          draw();
        },
      },
      h('option', { value: '' }, 'Tous les environnements'),
      CMDB.ENVIRONMENTS.map(function (o) {
        return h('option', { value: o.value }, o.label);
      })
    );

    var retiredBox = h('input', {
      type: 'checkbox',
      checked: state.hideRetired,
      onchange: function (ev) {
        state.hideRetired = ev.target.checked;
        draw();
      },
    });
    retiredBox.checked = state.hideRetired;

    var legend = h(
      'ul',
      { class: 'legend' },
      CMDB.RELATION_TYPES.map(function (rt) {
        return h(
          'li',
          {},
          h('span', { class: 'swatch swatch-' + rt.value }),
          'A ' + rt.label + ' B'
        );
      })
    );

    draw();
    return h(
      'section',
      { class: 'graph-view' },
      h(
        'div',
        { class: 'toolbar' },
        envSelect,
        h('label', { class: 'check' }, retiredBox, ' Masquer les CI retirés'),
        h('span', { class: 'spacer' }),
        legend
      ),
      holder,
      h('p', { class: 'muted small' }, 'La flèche va de la source vers la cible. Clique sur un CI pour ouvrir sa fiche ; survole-le pour mettre ses liens en évidence.')
    );
  };
})();
