/*
 * model.js — vocabulaire, validation et (dé)sérialisation de la CMDB.
 * Aucune dépendance au DOM : ce fichier est testable tel quel (tests/tests.html).
 */
(function () {
  'use strict';

  var CMDB = (window.CMDB = window.CMDB || {});

  // --- Vocabulaire ---------------------------------------------------------

  var TYPES = [
    { value: 'application', label: 'Application' },
    { value: 'service', label: 'Service' },
    { value: 'database', label: 'Base de données' },
    { value: 'server', label: 'Serveur' },
  ];

  var ENVIRONMENTS = [
    { value: 'prod', label: 'Production' },
    { value: 'staging', label: 'Préproduction' },
    { value: 'dev', label: 'Développement' },
  ];

  var STATUSES = [
    { value: 'planned', label: 'Prévu' },
    { value: 'active', label: 'Actif' },
    { value: 'retired', label: 'Retiré' },
  ];

  // label : « source <label> cible » ; inverse : « cible <inverse> source »
  var RELATION_TYPES = [
    { value: 'depends_on', label: 'dépend de', inverse: 'est utilisé par' },
    { value: 'hosted_on', label: 'est hébergé sur', inverse: 'héberge' },
    { value: 'connects_to', label: 'communique avec', inverse: 'reçoit des appels de' },
  ];

  var ID_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
  var ITEM_KEYS = ['id', 'type', 'environment', 'status', 'owner', 'description'];
  var RELATION_KEYS = ['source', 'type', 'target'];

  function isOneOf(list, value) {
    return list.some(function (o) {
      return o.value === value;
    });
  }

  function labelOf(list, value) {
    var found = list.filter(function (o) {
      return o.value === value;
    })[0];
    return found ? found.label : String(value);
  }

  // --- Normalisation -------------------------------------------------------

  function cleanText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function normalizeItem(raw) {
    raw = raw || {};
    var item = {
      id: cleanText(raw.id),
      type: raw.type,
      environment: raw.environment,
      status: raw.status || 'active',
    };
    var owner = cleanText(raw.owner);
    var description = cleanText(raw.description);
    if (owner) item.owner = owner;
    if (description) item.description = description;
    return item;
  }

  function normalizeRelation(raw) {
    raw = raw || {};
    return { source: cleanText(raw.source), type: raw.type, target: cleanText(raw.target) };
  }

  function normalizeData(raw) {
    raw = raw || {};
    return {
      items: Array.isArray(raw.items) ? raw.items.map(normalizeItem) : [],
      relations: Array.isArray(raw.relations) ? raw.relations.map(normalizeRelation) : [],
    };
  }

  function relationKey(rel) {
    return rel.source + '|' + rel.type + '|' + rel.target;
  }

  // --- Validation ----------------------------------------------------------

  function validateItem(item) {
    var errors = [];
    if (!item.id) {
      errors.push("L'identifiant est obligatoire.");
    } else if (item.id.length > 100) {
      errors.push("L'identifiant est trop long (100 caractères maximum).");
    } else if (!ID_PATTERN.test(item.id)) {
      errors.push(
        'Identifiant invalide : minuscules, chiffres, points, tirets et underscores uniquement (ex. srv-web-01).'
      );
    }
    if (!isOneOf(TYPES, item.type)) errors.push('Type invalide.');
    if (!isOneOf(ENVIRONMENTS, item.environment)) errors.push('Environnement invalide.');
    if (!isOneOf(STATUSES, item.status)) errors.push('Statut invalide.');
    if (item.owner && item.owner.length > 200) errors.push('Responsable trop long (200 caractères maximum).');
    if (item.description && item.description.length > 1000) {
      errors.push('Description trop longue (1000 caractères maximum).');
    }
    return errors;
  }

  function validateRelation(rel, hasItem) {
    var errors = [];
    if (!isOneOf(RELATION_TYPES, rel.type)) errors.push('Type de relation invalide.');
    if (!hasItem(rel.source)) errors.push('CI source introuvable : « ' + rel.source + ' ».');
    if (!hasItem(rel.target)) errors.push('CI cible introuvable : « ' + rel.target + ' ».');
    if (rel.source && rel.source === rel.target) errors.push('Un CI ne peut pas être lié à lui-même.');
    return errors;
  }

  /** Contrôle d'ensemble (unicité, références). Retourne la liste des erreurs. */
  function checkData(data) {
    var errors = [];
    var ids = {};
    data.items.forEach(function (item) {
      validateItem(item).forEach(function (e) {
        errors.push('CI « ' + item.id + ' » : ' + e);
      });
      if (ids[item.id]) errors.push('CI en double : « ' + item.id + ' ».');
      ids[item.id] = true;
    });
    var keys = {};
    data.relations.forEach(function (rel) {
      var key = relationKey(rel);
      validateRelation(rel, function (id) {
        return ids[id] === true;
      }).forEach(function (e) {
        errors.push('Relation ' + key + ' : ' + e);
      });
      if (keys[key]) errors.push('Relation en double : ' + key + '.');
      keys[key] = true;
    });
    return errors;
  }

  // --- Sérialisation (format stable pour des diffs git lisibles) -----------

  function compare(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  function formatObject(obj, keys) {
    return (
      '{' +
      keys
        .filter(function (k) {
          return obj[k] !== undefined;
        })
        .map(function (k) {
          return JSON.stringify(k) + ': ' + JSON.stringify(obj[k]);
        })
        .join(', ') +
      '}'
    );
  }

  function formatBlock(name, lines) {
    if (!lines.length) return '  "' + name + '": []';
    return (
      '  "' + name + '": [\n' +
      lines
        .map(function (l) {
          return '    ' + l;
        })
        .join(',\n') +
      '\n  ]'
    );
  }

  /** Texte du fichier data/cmdb.js : un CI ou une relation par ligne, triés. */
  function serialize(data) {
    var items = data.items
      .slice()
      .sort(function (a, b) {
        return compare(a.id, b.id);
      })
      .map(function (i) {
        return formatObject(normalizeItem(i), ITEM_KEYS);
      });
    var relations = data.relations
      .slice()
      .sort(function (a, b) {
        return compare(relationKey(a), relationKey(b));
      })
      .map(function (r) {
        return formatObject(normalizeRelation(r), RELATION_KEYS);
      });
    return (
      'window.CMDB_DATA = {\n' +
      formatBlock('items', items) + ',\n' +
      formatBlock('relations', relations) + '\n' +
      '};\n'
    );
  }

  /** Relit un fichier exporté (cmdb.js ou JSON pur). Lève une Error si invalide. */
  function parse(text) {
    var json = String(text)
      .replace(/^﻿/, '')
      .replace(/^\s*window\.CMDB_DATA\s*=\s*/, '')
      .replace(/;\s*$/, '');
    var raw;
    try {
      raw = JSON.parse(json);
    } catch (e) {
      throw new Error('Fichier illisible : ' + e.message);
    }
    var data = normalizeData(raw);
    var errors = checkData(data);
    if (errors.length) {
      var more = errors.length > 5 ? '\n… et ' + (errors.length - 5) + ' autre(s) erreur(s).' : '';
      throw new Error(errors.slice(0, 5).join('\n') + more);
    }
    return data;
  }

  /** Empreinte du contenu (indépendante de l'ordre des éléments). */
  function hash(data) {
    var text = serialize(data);
    var h = 5381;
    for (var i = 0; i < text.length; i++) {
      h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    }
    return (h >>> 0).toString(36) + ':' + text.length;
  }

  CMDB.TYPES = TYPES;
  CMDB.ENVIRONMENTS = ENVIRONMENTS;
  CMDB.STATUSES = STATUSES;
  CMDB.RELATION_TYPES = RELATION_TYPES;
  CMDB.labelOf = labelOf;
  CMDB.isOneOf = isOneOf;
  CMDB.normalizeItem = normalizeItem;
  CMDB.normalizeRelation = normalizeRelation;
  CMDB.normalizeData = normalizeData;
  CMDB.relationKey = relationKey;
  CMDB.validateItem = validateItem;
  CMDB.validateRelation = validateRelation;
  CMDB.checkData = checkData;
  CMDB.serialize = serialize;
  CMDB.parse = parse;
  CMDB.hash = hash;
})();
