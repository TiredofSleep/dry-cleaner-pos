'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'collections';
const STATUS = ['open', 'collected', 'void'];
/* @collections @fact — a chase record's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @collections @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
const KEYS = ['id', 'ts', 'customerId', 'storeId', 'orderId', 'orderNumber', 'pieces', 'cents', 'method', 'reason', 'detail', 'by', 'status', 'clearedBy', 'clearedAt', 'clearedHow', 'src', 'idem', 'cpOrder'];
registry.registerType('collection.set', { creates: ['id'], aggregate: AGG, tier: 'immediate',
  doc: 'A chase record, set whole. payload {id, ts, customerId, storeId?, orderId?, orderNumber?, pieces?, cents, method?, reason?, detail?, by?, status: open|collected|void, clearedBy?, clearedAt?, clearedHow?, src?, idem?, cpOrder?}.',
  validate: function (p) {
    if (!isStr(p.id, 64)) return 'id names the record'; if (!Number.isInteger(p.ts) || p.ts < 0) return 'ts is when it was raised';
    if (!optStr(p.customerId, 64) || !optStr(p.storeId, 8) || !optStr(p.orderId, 64) || !optStr(p.orderNumber, 40) || !optStr(p.method, 40) || !optStr(p.reason, 60) || !optStr(p.detail, 300) || !optStr(p.by, 60) || !optStr(p.clearedBy, 60) || !optStr(p.clearedHow, 120) || !optStr(p.src, 120) || !optStr(p.idem, 120) || !optStr(p.cpOrder, 24)) return 'a field is too long';
    if (!Number.isInteger(p.cents) || p.cents < 0 || p.cents > 10000000) return 'cents is whole cents';
    if (p.pieces != null && !(Number.isInteger(p.pieces) && p.pieces >= 0 && p.pieces <= 9999)) return 'pieces is a count';
    if (STATUS.indexOf(p.status) < 0) return 'status is ' + STATUS.join(', ');
    if (p.clearedAt != null && !(Number.isInteger(p.clearedAt) && p.clearedAt >= 0)) return 'clearedAt is a time';
    return null; } });
const INC = {
  /* @collections @fold — no chase record yet */
  init: function () { return { byId: new Map() }; },
  /* @collections @fold — one fact */
  step: function (s, e) { const p = e.payload || {}, r = {}; KEYS.forEach(function (k) { if (p[k] != null) r[k] = p[k]; }); s.byId.set(p.id, r); },
  /* @collections @fold — every record in the order first raised and the ones still open */
  view: function (s) {
    const list = Array.from(s.byId.values());
    return { list: list, byId: s.byId, open: list.filter(function (r) { return r.status === 'open'; }), notes: [] };
  }
};
/* @collections @fold — every chase record at its latest version, and the ones still open */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'collections-note', note: String((d && d.why) || 'a chase record') }; },
  doc: 'the older system\'s chase list: money owed that is being chased. Set whole, latest wins, never deleted.' });
module.exports = { fold: fold, AGG: AGG, KEYS: KEYS, STATUS: STATUS };
