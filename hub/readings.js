'use strict';
const registry = require('../core/registry');

/* @hub @fact @proof — readings over a list the caller holds */
function listReadings(list) {
  const memo = new Map(), at = function (p) { return p > 0 ? list.slice(p) : list; };
  return { inMemory: true, head: function () { return list.length; }, gen: function () { return 0; }, has: function (id) { return list.some(function (e) { return e && e.id === id; }); },
    view: function (agg) { if (!memo.has(agg)) memo.set(agg, require('../aggregates/' + agg).fold(list)); return memo.get(agg); },
    each: function (p, q, fn) { for (let i = p; i < list.length && (q == null || i < q); i++) if (list[i]) fn(list[i], i + 1); },
    eachOf: function (aggs, types, p, fn) { for (let i = p; i < list.length; i++) { const e = list[i]; if (e && (aggs.indexOf(e.aggregate) >= 0 || types.indexOf(e.type) >= 0)) fn(e, i + 1); } },
    ofAgg: function (agg, p) { return at(p).filter(function (e) { return e && e.aggregate === agg; }); }, ofTypes: function (types, p) { return at(p).filter(function (e) { return e && types.indexOf(e.type) >= 0; }); },
    back: function (fn, max) { for (let i = list.length - 1, n = 0; i >= 0 && n < (max == null ? Infinity : max); i--, n++) if (fn(list[i])) return true; return false; },
    naming: function (type, dotted, v) { return list.filter(function (e) { return e && e.type === type && registry.atPath(e.payload, dotted) === v; }); } };
}
/* @hub @fact — what a job was handed, as readings */
function readingsOf(x) { return x && typeof x.eachOf === 'function' ? x : listReadings(x || []); }
/* @hub @fold — an aggregate's fold over what a job was handed */
function foldNow(x, agg) { return readingsOf(x).view(agg); }
/* @hub @fold — the folds of these aggregates as they stand NOW, whatever arrives while the caller works */
function foldsHeld(x, aggs) { const r = readingsOf(x), got = Object.create(null); if (!r.inMemory) aggs.forEach(function (a) { got[a] = r.view(a); }); return function (agg) { return got[agg] || (got[agg] = r.view(agg)); }; }

module.exports = { listReadings: listReadings, readingsOf: readingsOf, foldNow: foldNow, foldsHeld: foldsHeld };
