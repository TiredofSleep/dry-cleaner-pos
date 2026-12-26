'use strict';
const SHOP = require('../core/shop'), STORES = require('../core/stores');

/* @render — a detail as HTML words */
function html(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
/* @render — a detail inside a script's '…' string */
function inScript(s) { return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ').replace(/</g, '\\x3c').replace(/\u2028|\u2029/g, ' '); }
/* @render — a detail inside a JSON "…" string */
function inJson(s) { return JSON.stringify(String(s)).slice(1, -1); }
/* @portal @store — a phone for a link */
function dial(phone) { return '+1' + String(phone).replace(/\D/g, '').slice(-10); }

/* @portal @card @settings — the pages' words for one shop */
function wordsOf(shop, stores, saved) {
  if (saved) { const file = stores, shut = function (id) { return !!(saved[id] && saved[id].retired); };
    stores = { counterIds: file.counterIds.filter(function (id) { return !shut(id); }), routeStoreId: file.routeStoreId != null && shut(file.routeStoreId) ? null : file.routeStoreId, routeCounter: file.routeCounter, plantId: file.plantId, name: file.name, phone: function (id) { return file.phoneIn(saved, id); } }; }
  const words = { BRAND: shop.FULL_NAME.replace(' and ', ' & '), AREA: (/^\(\d{3}\)/.exec(stores.phone(stores.routeCounter || stores.plantId)) || ['(555)'])[0] };
  Object.keys(shop).forEach(function (k) { if (typeof shop[k] === 'string') words[k] = shop[k]; });
  const counters = stores.counterIds, link = function (id) { return '<a href="tel:' + dial(stores.phone(id)) + '">' + html(stores.phone(id)) + '</a>' + (counters.length > 1 ? ' (' + html(stores.name(id)) + ')' : ''); };
  const listed = counters.map(function (id) { return html(stores.name(id)) + ' ' + html(stores.phone(id)).replace(' ', '&nbsp;'); });
  if (stores.routeStoreId != null) listed.push('Pickup &amp; Delivery ' + html(stores.phone(stores.routeStoreId)).replace(' ', '&nbsp;'));
  return { words: words, blocks: { PHONES: listed.join(' &nbsp;·&nbsp; '), CALL: counters.map(link).reduce(function (all, one, i) { return i === 0 ? one : all + (i === counters.length - 1 ? ' or ' : ', ') + one; }, '') } };
}

/* @portal @render — a page's text with the shop's words written in */
function fillWith(set, text, missing) {
  return String(text).replace(/\[\[(?:(js|json):)?([A-Z_]+)\]\]/g, function (m, how, name) {
    if (Object.prototype.hasOwnProperty.call(set.words, name)) return how === 'js' ? inScript(set.words[name]) : how === 'json' ? inJson(set.words[name]) : html(set.words[name]);
    if (!how && Object.prototype.hasOwnProperty.call(set.blocks, name)) return set.blocks[name];
    return missing(m);
  });
}
const OURS = wordsOf(SHOP, STORES);
let last = { key: '', set: OURS };
/* @portal @store */
function wordsNow(saved) {
  const key = Object.keys(saved || {}).map(function (k) { const s = saved[k] || {}; return s.phone || s.retired ? k + ':' + (s.phone || '') + (s.retired ? ' closed' : '') : ''; }).filter(Boolean).join('|'); if (!key) return OURS;
  if (last.key !== key) last = { key: key, set: wordsOf(SHOP, STORES, saved) }; return last.set;
}
/* @portal @station @render — a page read from disk */
function fill(buf, saved) { return Buffer.from(fillWith(wordsNow(saved), buf.toString('utf8'), function (m) { console.error('a web page asks for ' + m + ', which core/shop.js does not give'); return ''; }), 'utf8'); }
/* @portal @station @startup — every one of these files can be filled, or this throws and names the word */
function check(files) { const fs = require('fs'); files.forEach(function (f) { fillWith(OURS, fs.readFileSync(f, 'utf8'), function (m) { throw new Error(String(f).split(/[\\/]/).pop() + ' asks for ' + m + ', which core/shop.js does not give'); }); }); return files.length; }

module.exports = { fill: fill, check: check, fillWith: fillWith, wordsOf: wordsOf };
