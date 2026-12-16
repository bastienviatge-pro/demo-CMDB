/*
 * Exécution des mêmes tests en ligne de commande, si Node est disponible : node tests/run.js
 * (Facultatif : la méthode de référence reste d'ouvrir tests/tests.html dans un navigateur.)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.window = global;
const root = path.join(__dirname, '..');

['data/cmdb.js', 'js/model.js', 'js/store.js', 'tests/runner.js', 'tests/tests.js'].forEach((file) => {
  vm.runInThisContext(fs.readFileSync(path.join(root, file), 'utf8'), { filename: file });
});

process.exitCode = global.T.run() ? 1 : 0;
