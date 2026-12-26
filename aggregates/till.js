'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'till';
const MAX = 10000000;
/* @drawer @fact — a till fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @drawer @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
/* @drawer @fact — a time in ms */
function isMs(v) { return Number.isInteger(v) && v >= 0; }
/* @drawer @store @fact */
function isStore(v) { return v == null || (Number.isInteger(v) && v >= 0 && v < 1000) || (typeof v === 'string' && v.length <= 8); }

registry.registerType('till.row', { aggregate: AGG, tier: 'immediate',
  doc: 'One of the older system\'s payment rows, as history. payload {rowId, cents (signed: a refund is negative), method, at (ms), store, takenStore (the station that took it), orderId?, custId?, route?, prepay?, collected?, arCollect?, mailed?, ref? (a check\'s number), src}. Set whole, latest wins; never money.',
  validate: function (p) {
    if (!isStr(p.rowId)) return 'rowId names the older system\'s row';
    if (!(Number.isInteger(p.cents) && Math.abs(p.cents) <= MAX)) return 'cents is whole cents (a refund is negative)';
    if (typeof p.method !== 'string' || p.method.length > 40) return 'method is the older system\'s label (as the older system wrote it, even blank)';
    if (!isMs(p.at)) return 'at is when (ms)';
    if (!isStore(p.store) || !isStore(p.takenStore)) return 'a store is a store number';
    if (!optStr(p.orderId) || !optStr(p.custId) || !optStr(p.ref, 60) || !optStr(p.src, 120)) return 'orderId, custId, ref and src are short text';
    for (const k of ['route', 'prepay', 'collected', 'arCollect', 'mailed']) if (p[k] != null && typeof p[k] !== 'boolean') return k + ' is true or false';
    return null; } });
/* @drawer @fact — a drawer's bill-and-coin count */
function tillCountsBad(m) { if (m == null) return null; if (typeof m !== 'object' || Array.isArray(m)) return 'counts is {bill or coin: how many}'; const ks = Object.keys(m); if (ks.length > 10) return 'counts holds the ten bills and coins'; for (let i = 0; i < ks.length; i++) { if (['100', '50', '20', '10', '5', '1', 'q', 'd', 'n', 'p'].indexOf(ks[i]) < 0) return 'counts: ' + String(ks[i]).slice(0, 12) + ' is not a bill or coin'; const n = m[ks[i]]; if (typeof n !== 'number' || !isFinite(n) || n < 0 || n > 100000) return 'counts: how many ' + ks[i] + ' is 0..100000'; } return null; }
registry.registerType('till.drawer', { aggregate: AGG, tier: 'immediate',
  doc: 'One of the older system\'s drawers, as history. payload {key, store, status: open|closed, open: {at, by, total (cents), counted? (cents, the morning count), counts? (the bills and coins)}, close?: {at, by, total, cashSales, checksCount, checkTotal, cardTotal, expected, overShort, pullCash (cents), openedAt, counts?}, src}. Set whole, latest wins.',
  validate: function (p) {
    if (!isStr(p.key, 60)) return 'key is the older system\'s drawer key';
    if (!isStore(p.store)) return 'store is a store number';
    if (p.status !== 'open' && p.status !== 'closed') return 'status is open or closed';
    if (!p.open || !isMs(p.open.at) || !Number.isInteger(p.open.total) || !optStr(p.open.by, 80)) return 'open is {at, by, total}';
    if (p.open.counted != null && !(Number.isInteger(p.open.counted) && Math.abs(p.open.counted) <= MAX)) return 'open.counted is whole cents';
    const cb = tillCountsBad(p.open.counts) || (p.close ? tillCountsBad(p.close.counts) : null); if (cb) return cb;
    if (p.close != null) {
      const c = p.close; if (!isMs(c.at) || !optStr(c.by, 80)) return 'close is {at, by, …}';
      for (const k of ['total', 'cashSales', 'checksCount', 'checkTotal', 'cardTotal', 'expected', 'overShort', 'pullCash']) if (c[k] != null && !(Number.isInteger(c[k]) && Math.abs(c[k]) <= MAX)) return 'close.' + k + ' is whole cents';
    }
    if (!optStr(p.src, 120)) return 'src is a short note';
    return null; } });

const INC = {
  /* @drawer @report @fold */
  init: function () { return { rows: new Map(), drawers: new Map() }; },
  /* @drawer @report @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {};
    if (e.type === 'till.row') s.rows.set(p.rowId, JSON.parse(JSON.stringify(p)));
    else if (e.type === 'till.drawer') s.drawers.set(p.key, JSON.parse(JSON.stringify(p)));
  },
  /* @drawer @report @fold — the rows and drawers in the order first copied */
  view: function (s) { return { rows: Array.from(s.rows.values()), drawers: Array.from(s.drawers.values()), rowById: s.rows, drawerByKey: s.drawers }; }
};
/* @drawer @report @fold */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'till-note', note: String((d && d.why) || 'a till question') }; },
  doc: 'the older system\'s payment rows and drawers, kept as history for the reports. Never money: balances come from the money facts.' });

module.exports = { fold: fold, AGG: AGG };
