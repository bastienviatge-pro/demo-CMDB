/*
 * tests.js — tests du modèle et du store (hors interface).
 * Prérequis : data/cmdb.js, js/model.js, js/store.js et tests/runner.js déjà chargés.
 */
(function () {
  'use strict';

  var CMDB = window.CMDB;
  var group = T.group;
  var test = T.test;
  var assert = T.assert;

  // Faux localStorage en mémoire
  function memoryStorage(initial) {
    var map = Object.assign({}, initial);
    return {
      getItem: function (k) {
        return k in map ? map[k] : null;
      },
      setItem: function (k, v) {
        map[k] = String(v);
      },
      removeItem: function (k) {
        delete map[k];
      },
      dump: function () {
        return map;
      },
    };
  }

  function sample() {
    return {
      items: [
        { id: 'app-a', type: 'application', environment: 'prod', status: 'active' },
        { id: 'srv-1', type: 'server', environment: 'prod', status: 'active', owner: 'infra' },
        { id: 'db-1', type: 'database', environment: 'prod', status: 'active' },
      ],
      relations: [
        { source: 'app-a', type: 'hosted_on', target: 'srv-1' },
        { source: 'app-a', type: 'depends_on', target: 'db-1' },
      ],
    };
  }

  function newStore(storage, fileData) {
    return CMDB.createStore({ fileData: fileData || sample(), storage: storage || memoryStorage() });
  }

  // --- Modèle ------------------------------------------------------------------

  group('modèle', function () {
    test('les données livrées dans data/cmdb.js sont valides', function () {
      var data = CMDB.normalizeData(window.CMDB_DATA);
      assert.deepEqual(CMDB.checkData(data), []);
      assert.ok(data.items.length > 0, 'aucun CI');
    });

    test('validateItem accepte un CI correct', function () {
      var item = CMDB.normalizeItem({ id: 'srv-web-01', type: 'server', environment: 'prod' });
      assert.deepEqual(CMDB.validateItem(item), []);
      assert.equal(item.status, 'active', 'statut par défaut');
    });

    test('validateItem refuse un identifiant ou un type invalide', function () {
      assert.ok(CMDB.validateItem(CMDB.normalizeItem({ id: '', type: 'server', environment: 'prod' })).length > 0);
      assert.ok(CMDB.validateItem(CMDB.normalizeItem({ id: 'Srv Web', type: 'server', environment: 'prod' })).length > 0);
      assert.ok(CMDB.validateItem(CMDB.normalizeItem({ id: 'x', type: 'toaster', environment: 'prod' })).length > 0);
      assert.ok(CMDB.validateItem(CMDB.normalizeItem({ id: 'x', type: 'server', environment: 'lune' })).length > 0);
    });

    test('normalizeItem retire les champs vides et les espaces', function () {
      var item = CMDB.normalizeItem({ id: ' a ', type: 'server', environment: 'dev', owner: '  ', description: ' d ' });
      assert.deepEqual(item, { id: 'a', type: 'server', environment: 'dev', status: 'active', description: 'd' });
    });

    test('serialize puis parse redonne les mêmes données', function () {
      var data = CMDB.normalizeData(sample());
      var again = CMDB.parse(CMDB.serialize(data));
      assert.equal(CMDB.hash(again), CMDB.hash(data));
      assert.equal(again.items.length, 3);
      assert.equal(again.relations.length, 2);
    });

    test('serialize est stable : trié et indépendant de l’ordre', function () {
      var a = sample();
      var b = sample();
      b.items.reverse();
      b.relations.reverse();
      assert.equal(CMDB.serialize(a), CMDB.serialize(b));
    });

    test('serialize gère les listes vides', function () {
      var text = CMDB.serialize({ items: [], relations: [] });
      var data = CMDB.parse(text);
      assert.equal(data.items.length, 0);
    });

    test('parse accepte du JSON pur', function () {
      var data = CMDB.parse(JSON.stringify(sample()));
      assert.equal(data.items.length, 3);
    });

    test('parse refuse un fichier illisible', function () {
      assert.throws(function () {
        CMDB.parse('pas du json');
      }, /illisible/);
    });

    test('parse refuse une relation vers un CI inconnu', function () {
      var bad = sample();
      bad.relations.push({ source: 'app-a', type: 'depends_on', target: 'fantome' });
      assert.throws(function () {
        CMDB.parse(JSON.stringify(bad));
      }, /introuvable/);
    });

    test('parse refuse un identifiant en double', function () {
      var bad = sample();
      bad.items.push({ id: 'srv-1', type: 'server', environment: 'dev' });
      assert.throws(function () {
        CMDB.parse(JSON.stringify(bad));
      }, /double/);
    });

    test('les caractères spéciaux survivent au aller-retour', function () {
      var data = CMDB.normalizeData(sample());
      data.items[0].description = 'Relais d\'e-mails "prod" — équipe été <b>';
      var again = CMDB.parse(CMDB.serialize(data));
      assert.equal(again.items[0].description, data.items[0].description);
    });
  });

  // --- Store -------------------------------------------------------------------

  group('store', function () {
    test('addItem ajoute et refuse les doublons', function () {
      var store = newStore();
      store.addItem({ id: 'svc-new', type: 'service', environment: 'dev' });
      assert.equal(store.items().length, 4);
      assert.throws(function () {
        store.addItem({ id: 'svc-new', type: 'service', environment: 'dev' });
      }, /existe déjà/);
    });

    test('addItem refuse les données invalides', function () {
      var store = newStore();
      assert.throws(function () {
        store.addItem({ id: 'MAJ', type: 'service', environment: 'dev' });
      }, /invalide/);
    });

    test('updateItem modifie partiellement et peut vider un champ', function () {
      var store = newStore();
      store.updateItem('srv-1', { status: 'retired', owner: '' });
      var item = store.item('srv-1');
      assert.equal(item.status, 'retired');
      assert.equal(item.owner, undefined);
    });

    test('updateItem : renommer met à jour les relations', function () {
      var store = newStore();
      store.updateItem('srv-1', { id: 'srv-renamed' });
      assert.equal(store.item('srv-1'), null);
      assert.equal(store.relationsOf('srv-renamed').incoming.length, 1);
      assert.deepEqual(CMDB.checkData(CMDB.parse(store.exportText())), []);
    });

    test('updateItem refuse un renommage vers un nom existant', function () {
      var store = newStore();
      assert.throws(function () {
        store.updateItem('srv-1', { id: 'db-1' });
      }, /existe déjà/);
    });

    test('deleteItem supprime aussi ses relations', function () {
      var store = newStore();
      store.deleteItem('srv-1');
      assert.equal(store.item('srv-1'), null);
      assert.equal(store.relations().length, 1);
    });

    test('addRelation : cas nominal, doublon, boucle, CI inconnu', function () {
      var store = newStore();
      store.addRelation({ source: 'db-1', type: 'hosted_on', target: 'srv-1' });
      assert.equal(store.relations().length, 3);
      assert.throws(function () {
        store.addRelation({ source: 'db-1', type: 'hosted_on', target: 'srv-1' });
      }, /existe déjà/);
      assert.throws(function () {
        store.addRelation({ source: 'db-1', type: 'depends_on', target: 'db-1' });
      }, /lui-même/);
      assert.throws(function () {
        store.addRelation({ source: 'db-1', type: 'depends_on', target: 'inconnu' });
      }, /introuvable/);
    });

    test('un autre type de relation entre les mêmes CI est permis', function () {
      var store = newStore();
      store.addRelation({ source: 'app-a', type: 'connects_to', target: 'srv-1' });
      assert.equal(store.relationsOf('app-a').outgoing.length, 3);
    });

    test('relationsOf sépare sortantes et entrantes', function () {
      var store = newStore();
      var rels = store.relationsOf('srv-1');
      assert.equal(rels.outgoing.length, 0);
      assert.equal(rels.incoming.length, 1);
      assert.equal(rels.incoming[0].source, 'app-a');
    });

    test('deleteRelation supprime, puis refuse une relation absente', function () {
      var store = newStore();
      store.deleteRelation({ source: 'app-a', type: 'hosted_on', target: 'srv-1' });
      assert.equal(store.relations().length, 1);
      assert.throws(function () {
        store.deleteRelation({ source: 'app-a', type: 'hosted_on', target: 'srv-1' });
      }, /introuvable/);
    });

    test('subscribe est notifié à chaque modification', function () {
      var store = newStore();
      var calls = 0;
      store.subscribe(function () {
        calls++;
      });
      store.addItem({ id: 'x', type: 'service', environment: 'dev' });
      store.deleteItem('x');
      assert.equal(calls, 2);
    });
  });

  // --- Copie de travail ------------------------------------------------------------

  group('copie de travail', function () {
    test('propre au départ, sale après une modification, propre après annulation', function () {
      var store = newStore();
      assert.equal(store.isDirty(), false);
      store.addItem({ id: 'x', type: 'service', environment: 'dev' });
      assert.equal(store.isDirty(), true);
      assert.equal(store.summary().total, 1);
      store.revert();
      assert.equal(store.isDirty(), false);
      assert.equal(store.items().length, 3);
    });

    test('revenir à l’état du fichier par suppression manuelle = propre', function () {
      var store = newStore();
      store.addItem({ id: 'x', type: 'service', environment: 'dev' });
      store.deleteItem('x');
      assert.equal(store.isDirty(), false);
    });

    test('summary compte ajouts, suppressions et modifications', function () {
      var store = newStore();
      store.addItem({ id: 'x', type: 'service', environment: 'dev' });
      store.updateItem('srv-1', { owner: 'autre' });
      store.deleteItem('db-1'); // supprime aussi 1 relation
      var s = store.summary();
      assert.deepEqual(s.items, { added: 1, removed: 1, modified: 1 });
      assert.deepEqual(s.relations, { added: 0, removed: 1, modified: 0 });
      assert.equal(s.total, 4);
    });

    test('la copie de travail est restaurée au rechargement', function () {
      var storage = memoryStorage();
      var first = newStore(storage);
      first.addItem({ id: 'x', type: 'service', environment: 'dev' });
      var second = newStore(storage);
      assert.ok(second.item('x'), 'le CI ajouté doit être restauré');
      assert.equal(second.hasConflict(), false);
    });

    test('fichier mis à jour sans modification locale : on prend le fichier', function () {
      var storage = memoryStorage();
      var v1 = newStore(storage);
      v1.addItem({ id: 'tmp', type: 'service', environment: 'dev' });
      v1.deleteItem('tmp'); // la copie de travail est enregistrée, mais identique au fichier v1
      var v2File = sample();
      v2File.items.push({ id: 'nouveau', type: 'service', environment: 'prod', status: 'active' });
      var reloaded = newStore(storage, v2File);
      assert.ok(reloaded.item('nouveau'), 'le nouveau fichier doit être pris');
      assert.equal(reloaded.hasConflict(), false);
    });

    test('fichier mis à jour avec modifications locales : conflit signalé', function () {
      var storage = memoryStorage();
      newStore(storage).addItem({ id: 'local', type: 'service', environment: 'dev' });
      var v2File = sample();
      v2File.items.push({ id: 'distant', type: 'service', environment: 'prod', status: 'active' });
      var store = newStore(storage, v2File);
      assert.equal(store.hasConflict(), true);
      assert.ok(store.item('local'), 'les modifications locales sont conservées');
      assert.equal(store.item('distant'), null);
    });

    test('conflit : « garder les miennes » lève le conflit, « charger le fichier » aussi', function () {
      var make = function () {
        var storage = memoryStorage();
        newStore(storage).addItem({ id: 'local', type: 'service', environment: 'dev' });
        var v2File = sample();
        v2File.items.push({ id: 'distant', type: 'service', environment: 'prod', status: 'active' });
        return newStore(storage, v2File);
      };
      var keep = make();
      keep.keepLocal();
      assert.equal(keep.hasConflict(), false);
      assert.ok(keep.item('local'));

      var adopt = make();
      adopt.adoptFile();
      assert.equal(adopt.hasConflict(), false);
      assert.equal(adopt.item('local'), null);
      assert.ok(adopt.item('distant'));
    });

    test('une copie de travail corrompue est ignorée', function () {
      var storage = memoryStorage({ 'demo-cmdb:working-copy': '{pas du json' });
      var store = newStore(storage);
      assert.equal(store.items().length, 3);
    });

    test('sans stockage disponible, l’appli fonctionne mais le signale', function () {
      var store = CMDB.createStore({ fileData: sample(), storage: null });
      assert.equal(store.isPersistent(), false);
      store.addItem({ id: 'x', type: 'service', environment: 'dev' });
      assert.equal(store.items().length, 4);
    });

    test('replaceAll remplace les données (import) et refuse un contenu invalide', function () {
      var store = newStore();
      store.replaceAll({ items: [{ id: 'seul', type: 'server', environment: 'dev' }], relations: [] });
      assert.equal(store.items().length, 1);
      assert.throws(function () {
        store.replaceAll({ items: [{ id: 'BAD', type: 'server', environment: 'dev' }], relations: [] });
      }, /invalide/);
      assert.equal(store.items().length, 1);
    });
  });
})();
