'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'dropbox';
/* @intake @fact — a drop fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @intake @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
registry.registerType('dropbox.checkin', { creates: ['id'], aggregate: AGG, tier: 'immediate',
  doc: 'A drop at the 24/7 box. payload {id, ts, store, phone?, bags, known, first?, customerIds?, hb?, claim, guest}.',
  validate: function (p) {
    if (!isStr(p.id, 40) || !isStr(p.claim, 20)) return 'id and claim name the drop';
    if (!Number.isInteger(p.ts) || !Number.isInteger(p.bags) || p.bags < 1 || p.bags > 20) return 'when, and 1..20 bags';
    if (!optStr(p.phone, 15) || !optStr(p.first, 30) || !optStr(p.hb, 20)) return 'a field is too long';
    if (p.customerIds != null && !(Array.isArray(p.customerIds) && p.customerIds.length <= 10 && p.customerIds.every(function (x) { return isStr(x); }))) return 'customerIds lists customers';
    return null; } });
registry.registerType('dropbox.resolved', { aggregate: AGG, tier: 'immediate', doc: 'A drop logged in. payload {id, by?}.',
  validate: function (p) { if (!isStr(p.id, 40)) return 'id names the drop'; if (!optStr(p.by, 40)) return 'by is a name'; return null; } });
const INC = {
  /* @intake @fold — no drop yet */
  init: function () { return { byId: new Map() }; },
  /* @intake @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {}, byId = s.byId;
    if (e.type === 'dropbox.checkin' && !byId.has(p.id)) byId.set(p.id, Object.assign({ status: 'new' }, JSON.parse(JSON.stringify(p))));
    if (e.type === 'dropbox.resolved' && byId.has(p.id)) { const d = byId.get(p.id); d.status = 'done'; d.resolvedBy = p.by || ''; d.resolvedAt = e.at; }
  },
  /* @intake @fold — every drop, and the open ones newest first */
  view: function (s) {
    const list = Array.from(s.byId.values());
    return { list: list, open: list.filter(function (d) { return d.status !== 'done'; }).sort(function (a, b) { return b.ts - a.ts; }), notes: [] };
  }
};
/* @intake @fold — every drop once */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'dropbox-note', note: String((d && d.why) || 'a drop-box question') }; },
  doc: 'The 24/7 drop box: each check-in, then logged in.' });
module.exports = { fold: fold, AGG: AGG };
