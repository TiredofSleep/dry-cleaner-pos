'use strict';
const registry = require('../core/registry'), hlc = require('../core/hlc');
const incfold = require('../core/incfold');
const AGG = 'inventory';
const KEYS = ['id', 'ts', 'by', 'storeId', 'expected', 'found', 'missing', 'unexpected'];
registry.registerType('inventory.count', { creates: ['id'], aggregate: AGG, tier: 'immediate', doc: 'A finished rack count. payload {id, ts, by, storeId, expected, found, missing: [{orderId, number, cust, loc, pieces, bagOf, status}], unexpected: [{code, reason, number}], src?}.',
  validate: function (p) { if (typeof p.id !== 'string' || !p.id || p.id.length > 64) return 'id names the count'; if (!Number.isInteger(p.ts) || p.ts <= 0) return 'ts is when';
    if (!Number.isInteger(p.expected) || p.expected < 0 || !Number.isInteger(p.found) || p.found < 0) return 'expected and found are counts';
    if (!Array.isArray(p.missing) || p.missing.length > 5000 || !Array.isArray(p.unexpected) || p.unexpected.length > 5000) return 'missing and unexpected are lists'; return null; } });
const INC = {
  /* @inventory @rack @fold — no rack count yet */
  init: function () { return { byId: new Map() }; },
  /* @inventory @rack @fold — one fact */
  step: function (s, e) { const p = e.payload || {}; if (e.type !== 'inventory.count') return; const x = {}; KEYS.forEach(function (k) { if (p[k] != null) x[k] = JSON.parse(JSON.stringify(p[k])); }); s.byId.set(p.id, x); },
  /* @inventory @rack @fold — every count newest first */
  view: function (s) { return { list: Array.from(s.byId.values()).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); }), byId: s.byId }; }
};
/* @inventory @rack @fold */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'inventory-note', note: String((d && d.why) || 'an inventory question') }; },
  doc: 'Rack counts: every finished count with what was missing. Kept forever.' });
module.exports = { fold: fold, AGG: AGG, KEYS: KEYS };
