/*
 * store.js — état de la CMDB, opérations (CRUD) et copie de travail.
 *
 * Le fichier data/cmdb.js (versionné dans git) est la référence. Les modifications faites
 * dans le navigateur vivent dans une « copie de travail » (localStorage) jusqu'à ce qu'on
 * exporte le fichier et qu'on le publie dans git.
 */
(function () {
  'use strict';

  var CMDB = window.CMDB;
  var DEFAULT_KEY = 'demo-cmdb:working-copy';

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * options.fileData : contenu de data/cmdb.js
   * options.storage  : objet { getItem, setItem, removeItem } (localStorage) ou null
   * options.key      : clé de stockage (optionnel)
   */
  CMDB.createStore = function (options) {
    var key = options.key || DEFAULT_KEY;
    var storage = options.storage || null;
    var fileData = CMDB.normalizeData(options.fileData);
    var fileHash = CMDB.hash(fileData);
    var listeners = [];

    var base = fileHash; // empreinte du fichier sur lequel la copie de travail s'appuie
    var data = clone(fileData);
    var conflict = false; // le fichier a changé alors qu'il y avait des modifications locales
    var persistent = !!storage;

    // --- Restauration de la copie de travail ---
    if (storage) {
      var stored = null;
      try {
        stored = storage.getItem(key);
      } catch (e) {
        persistent = false;
      }
      if (stored) {
        var saved = null;
        try {
          saved = JSON.parse(stored);
        } catch (e) {
          saved = null; // entrée corrompue : on l'ignore
        }
        if (saved && saved.base && saved.data) {
          var local = CMDB.normalizeData(saved.data);
          if (CMDB.checkData(local).length === 0) {
            if (saved.base === fileHash) {
              data = local; // copie de travail à jour
            } else if (CMDB.hash(local) !== saved.base) {
              data = local; // modifications locales ET fichier modifié depuis
              base = saved.base;
              conflict = true;
            }
            // sinon : copie intacte mais fichier plus récent → on prend le fichier
          }
        }
      }
    }

    // --- Utilitaires internes ---
    function persist() {
      if (!storage) return;
      try {
        storage.setItem(key, JSON.stringify({ base: base, data: data }));
        persistent = true;
      } catch (e) {
        persistent = false;
      }
    }

    function changed() {
      persist();
      listeners.slice().forEach(function (fn) {
        fn();
      });
    }

    function findItem(id) {
      for (var i = 0; i < data.items.length; i++) {
        if (data.items[i].id === id) return data.items[i];
      }
      return null;
    }

    function fail(errors) {
      throw new Error(errors.join('\n'));
    }

    function byId(a, b) {
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    }

    function byRelation(a, b) {
      var ka = CMDB.relationKey(a);
      var kb = CMDB.relationKey(b);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    }

    // --- Lecture ---
    function items() {
      return data.items.slice().sort(byId);
    }

    function relations() {
      return data.relations.slice().sort(byRelation);
    }

    function relationsOf(id) {
      return {
        outgoing: data.relations
          .filter(function (r) {
            return r.source === id;
          })
          .sort(byRelation),
        incoming: data.relations
          .filter(function (r) {
            return r.target === id;
          })
          .sort(byRelation),
      };
    }

    // --- Écriture ---
    function addItem(raw) {
      var item = CMDB.normalizeItem(raw);
      var errors = CMDB.validateItem(item);
      if (findItem(item.id)) errors.push('Un CI « ' + item.id + ' » existe déjà.');
      if (errors.length) fail(errors);
      data.items.push(item);
      changed();
      return item;
    }

    function updateItem(id, patch) {
      var current = findItem(id);
      if (!current) fail(['CI « ' + id + ' » introuvable.']);
      var next = CMDB.normalizeItem(Object.assign({}, current, patch));
      var errors = CMDB.validateItem(next);
      if (next.id !== id && findItem(next.id)) errors.push('Un CI « ' + next.id + ' » existe déjà.');
      if (errors.length) fail(errors);
      data.items[data.items.indexOf(current)] = next;
      if (next.id !== id) {
        // renommage : les relations suivent
        data.relations.forEach(function (r) {
          if (r.source === id) r.source = next.id;
          if (r.target === id) r.target = next.id;
        });
      }
      changed();
      return next;
    }

    function deleteItem(id) {
      var current = findItem(id);
      if (!current) fail(['CI « ' + id + ' » introuvable.']);
      data.items = data.items.filter(function (i) {
        return i !== current;
      });
      data.relations = data.relations.filter(function (r) {
        return r.source !== id && r.target !== id;
      });
      changed();
    }

    function addRelation(raw) {
      var rel = CMDB.normalizeRelation(raw);
      var errors = CMDB.validateRelation(rel, function (id) {
        return !!findItem(id);
      });
      var k = CMDB.relationKey(rel);
      var duplicate = data.relations.some(function (r) {
        return CMDB.relationKey(r) === k;
      });
      if (duplicate) errors.push('Cette relation existe déjà.');
      if (errors.length) fail(errors);
      data.relations.push(rel);
      changed();
      return rel;
    }

    function deleteRelation(raw) {
      var k = CMDB.relationKey(CMDB.normalizeRelation(raw));
      var before = data.relations.length;
      data.relations = data.relations.filter(function (r) {
        return CMDB.relationKey(r) !== k;
      });
      if (data.relations.length === before) fail(['Relation introuvable.']);
      changed();
    }

    // --- Copie de travail / fichier ---
    function isDirty() {
      return CMDB.hash(data) !== fileHash;
    }

    /** Nombre de différences entre la copie de travail et data/cmdb.js. */
    function summary() {
      function index(list, keyFn) {
        var map = {};
        list.forEach(function (x) {
          map[keyFn(x)] = JSON.stringify(x);
        });
        return map;
      }
      function diff(a, b) {
        var added = 0;
        var removed = 0;
        var modified = 0;
        Object.keys(b).forEach(function (k) {
          if (!(k in a)) added++;
          else if (a[k] !== b[k]) modified++;
        });
        Object.keys(a).forEach(function (k) {
          if (!(k in b)) removed++;
        });
        return { added: added, removed: removed, modified: modified };
      }
      var itemKey = function (i) {
        return i.id;
      };
      var itemDiff = diff(index(fileData.items, itemKey), index(data.items, itemKey));
      var relDiff = diff(index(fileData.relations, CMDB.relationKey), index(data.relations, CMDB.relationKey));
      return {
        items: itemDiff,
        relations: relDiff,
        total:
          itemDiff.added + itemDiff.removed + itemDiff.modified + relDiff.added + relDiff.removed,
      };
    }

    function revert() {
      data = clone(fileData);
      base = fileHash;
      conflict = false;
      if (storage) {
        try {
          storage.removeItem(key);
        } catch (e) {
          persistent = false;
        }
      }
      listeners.slice().forEach(function (fn) {
        fn();
      });
    }

    function keepLocal() {
      base = fileHash;
      conflict = false;
      changed();
    }

    function replaceAll(raw) {
      var next = CMDB.normalizeData(raw);
      var errors = CMDB.checkData(next);
      if (errors.length) fail(errors);
      data = next;
      base = fileHash;
      conflict = false;
      changed();
    }

    return {
      // lecture
      items: items,
      item: function (id) {
        return findItem(id);
      },
      relations: relations,
      relationsOf: relationsOf,
      // écriture
      addItem: addItem,
      updateItem: updateItem,
      deleteItem: deleteItem,
      addRelation: addRelation,
      deleteRelation: deleteRelation,
      // copie de travail
      isDirty: isDirty,
      summary: summary,
      hasConflict: function () {
        return conflict;
      },
      isPersistent: function () {
        return persistent;
      },
      keepLocal: keepLocal,
      adoptFile: revert,
      revert: revert,
      replaceAll: replaceAll,
      exportText: function () {
        return CMDB.serialize(data);
      },
      subscribe: function (fn) {
        listeners.push(fn);
      },
    };
  };
})();
