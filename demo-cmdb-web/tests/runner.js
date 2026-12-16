/*
 * runner.js — mini framework de tests, sans dépendance.
 * Dans le navigateur : ouvrir tests/tests.html. Avec Node (optionnel) : node tests/run.js
 */
(function (root) {
  'use strict';

  var tests = [];
  var currentGroup = '';

  function group(name, fn) {
    currentGroup = name;
    fn();
    currentGroup = '';
  }

  function test(name, fn) {
    tests.push({ name: (currentGroup ? currentGroup + ' › ' : '') + name, fn: fn });
  }

  function format(value) {
    return JSON.stringify(value);
  }

  var assert = {
    ok: function (value, message) {
      if (!value) throw new Error(message || 'attendu : vrai');
    },
    equal: function (actual, expected, message) {
      if (actual !== expected) {
        throw new Error((message || 'valeurs différentes') + ' — obtenu ' + format(actual) + ', attendu ' + format(expected));
      }
    },
    deepEqual: function (actual, expected, message) {
      if (format(actual) !== format(expected)) {
        throw new Error((message || 'objets différents') + ' — obtenu ' + format(actual) + ', attendu ' + format(expected));
      }
    },
    throws: function (fn, pattern, message) {
      try {
        fn();
      } catch (e) {
        if (pattern && !pattern.test(e.message)) {
          throw new Error((message || 'mauvaise erreur') + ' — message : ' + e.message);
        }
        return;
      }
      throw new Error(message || "une erreur était attendue");
    },
  };

  function run() {
    var results = tests.map(function (t) {
      try {
        t.fn();
        return { name: t.name, ok: true };
      } catch (e) {
        return { name: t.name, ok: false, error: e.message };
      }
    });
    var failed = results.filter(function (r) {
      return !r.ok;
    });

    if (typeof document !== 'undefined') {
      var out = document.getElementById('results');
      var summary = document.createElement('h1');
      summary.textContent = failed.length
        ? failed.length + ' test(s) en échec sur ' + results.length
        : '✓ ' + results.length + ' tests réussis';
      summary.style.color = failed.length ? '#b42318' : '#166534';
      out.appendChild(summary);
      results.forEach(function (r) {
        var line = document.createElement('div');
        line.textContent = (r.ok ? '✓ ' : '✗ ') + r.name + (r.ok ? '' : ' — ' + r.error);
        line.style.color = r.ok ? '#374151' : '#b42318';
        line.style.margin = '2px 0';
        out.appendChild(line);
      });
      document.title = (failed.length ? '✗ ' : '✓ ') + 'Tests CMDB';
    } else {
      results.forEach(function (r) {
        console.log((r.ok ? '✓ ' : '✗ ') + r.name + (r.ok ? '' : ' — ' + r.error));
      });
      console.log('\n' + (results.length - failed.length) + '/' + results.length + ' tests réussis');
    }
    return failed.length;
  }

  root.T = { group: group, test: test, assert: assert, run: run };
})(typeof window !== 'undefined' ? window : globalThis);
