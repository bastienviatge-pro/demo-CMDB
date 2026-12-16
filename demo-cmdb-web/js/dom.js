/*
 * dom.js — mini helper pour construire du DOM sans innerHTML.
 * Tout texte est inséré comme texte : les données importées ne peuvent pas injecter de HTML.
 *
 *   h('button', { class: 'btn', onclick: fn }, 'Texte', h('span', {}, '…'))
 */
(function () {
  'use strict';

  var CMDB = (window.CMDB = window.CMDB || {});

  function appendAll(el, children) {
    children.forEach(function (child) {
      if (Array.isArray(child)) {
        appendAll(el, child);
      } else if (child === null || child === undefined || child === false) {
        return;
      } else if (child.nodeType) {
        el.appendChild(child);
      } else {
        el.appendChild(document.createTextNode(String(child)));
      }
    });
  }

  CMDB.h = function (tag, attrs) {
    var el = document.createElement(tag);
    var value;
    Object.keys(attrs || {}).forEach(function (name) {
      var v = attrs[name];
      if (v === null || v === undefined || v === false) return;
      if (name === 'class') el.className = v;
      else if (name === 'value') value = v; // appliqué après les enfants (utile pour <select>)
      else if (name.slice(0, 2) === 'on') el.addEventListener(name.slice(2), v);
      else el.setAttribute(name, v === true ? '' : v);
    });
    appendAll(el, Array.prototype.slice.call(arguments, 2));
    if (value !== undefined) el.value = value;
    return el;
  };
})();
