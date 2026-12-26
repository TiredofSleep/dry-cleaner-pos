'use strict';
const registry = require('../core/registry'), hlc = require('../core/hlc');
const incfold = require('../core/incfold');
const AGG = 'production';
const isStr = function (v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); };
const isDay = function (v) { return typeof v === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v); };
const KEYS = ['id', 'counter', 'storeId', 'label', 'seq', 'closedAt', 'expectedDay', 'rush', 'closedBy', 'ws', 'counts', 'countsByStore', 'orderIds', 'auto', 'name', 'status', 'mergedInto'];
/* @assemble @fact — a set's piece counts by station */
function countsErr(c) { if (c == null) return null; if (typeof c !== 'object' || Array.isArray(c)) return 'counts are numbers by station'; for (const k of Object.keys(c)) if (!(Number.isInteger(c[k]) && c[k] >= 0 && c[k] <= 100000)) return 'counts are whole numbers'; return null; }
const logErr = function (l) { return l == null || (l && typeof l === 'object' && !Array.isArray(l) && typeof l.type === 'string' && l.type.length > 0 && l.type.length <= 60 && typeof l.detail === 'string' && l.detail.length <= 600) ? null : 'log is the older system\'s line {type, detail}'; };
registry.registerType('batch.set', { creates: ['id'], aggregate: AGG, tier: 'immediate', doc: 'A closed set of bags, set whole. payload {id, counter, storeId, label, seq, closedAt, expectedDay, rush?, closedBy, ws?, counts, countsByStore?, orderIds, auto?, name?, status?: merged, mergedInto?, src?}.',
  validate: function (p) {
    if (logErr(p.log)) return logErr(p.log);
    if (!isStr(p.id)) return 'id names the set'; if (!Number.isInteger(p.closedAt) || p.closedAt <= 0) return 'closedAt is when it closed';
    if (p.expectedDay != null && p.expectedDay !== '' && !isDay(p.expectedDay)) return 'expectedDay is a day';
    if (!Array.isArray(p.orderIds) || p.orderIds.length > 2000 || !p.orderIds.every(function (x) { return isStr(x); })) return 'orderIds lists the orders';
    const ce = countsErr(p.counts); if (ce) return ce;
    if (p.countsByStore != null) { if (typeof p.countsByStore !== 'object') return 'countsByStore is counts by store'; for (const k of Object.keys(p.countsByStore)) { const e = countsErr(p.countsByStore[k]); if (e) return e; } }
    if (p.name != null && typeof p.name !== 'string') return 'name is words'; if (p.name && p.name.length > 40) return 'a short name';
    if (p.status != null && p.status !== 'merged') return 'status is merged or nothing'; if (p.status === 'merged' && !isStr(p.mergedInto)) return 'a merged set names the set it went into';
    return null; } });
registry.registerType('batch.dayOpen', { aggregate: AGG, tier: 'immediate', doc: 'A counter logged its day and left the bags open. payload {counter, day, src?}.',
  validate: function (p) { if (logErr(p.log)) return logErr(p.log); if (!Number.isInteger(p.counter) || p.counter < 1 || p.counter > 99) return 'counter is the store'; return isDay(p.day) ? null : 'day is a day'; } });
/* @assemble @press @fold — the order the sets are listed in */
function bySet(a, b) { return (a.closedAt || 0) - (b.closedAt || 0) || (a.id < b.id ? -1 : 1); }
/* @assemble @fold — where a set sits in the sorted list */
function setPlace(list, b) { let lo = 0, hi = list.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (bySet(list[mid], b) < 0) lo = mid + 1; else hi = mid; } return lo; }
/* @assemble @fold — a set noted as listing an order */
function addLister(s, k, id) { const v = s.listers.get(k); if (v === undefined) s.listers.set(k, id); else if (Array.isArray(v)) { if (v.indexOf(id) < 0) v.push(id); } else if (v !== id) s.listers.set(k, [v, id]); }
/* @assemble @fold — a set no longer noted as listing an order */
function dropLister(s, k, id) { const v = s.listers.get(k); if (v === undefined) return; if (Array.isArray(v)) { const i = v.indexOf(id); if (i >= 0) v.splice(i, 1); if (v.length === 1) s.listers.set(k, v[0]); else if (!v.length) s.listers.delete(k); } else if (v === id) s.listers.delete(k); }
/* @assemble @fold — an order's live set worked out again from the sets that list it */
function ownerOf(s, k) {
  const v = s.listers.get(k), ids = v === undefined ? [] : (Array.isArray(v) ? v : [v]); let best = null;
  ids.forEach(function (id) { const b = s.byId.get(id); if (b && b.status !== 'merged' && (!best || bySet(best, b) < 0)) best = b; });
  if (best) s.batchOf[k] = best.id; else delete s.batchOf[k];
}
/* @assemble @fold — a state's table with no prototype again, as fold() has always kept it */
function nullProto(o) { if (Object.getPrototypeOf(o) !== null) Object.setPrototypeOf(o, null); return o; }
const INC = {
  /* @assemble @press @fold — no set and no open day yet */
  init: function () { return { byId: new Map(), list: [], listers: new Map(), batchOf: Object.create(null), dayOpen: Object.create(null) }; },
  /* @assemble @press @fold — one fact */
  step: function (s, e) { const p = e.payload || {}, byId = s.byId, dayOpen = nullProto(s.dayOpen); nullProto(s.batchOf);
    if (e.type === 'batch.set') { const b = {}; KEYS.forEach(function (k) { if (p[k] != null) b[k] = JSON.parse(JSON.stringify(p[k])); });
      const was = byId.get(p.id); byId.set(p.id, b);
      if (was) { let i = setPlace(s.list, was); if (s.list[i] !== was) i = s.list.indexOf(was); if (i >= 0) s.list.splice(i, 1); }
      s.list.splice(setPlace(s.list, b), 0, b);
      const touched = [];
      if (was) (was.orderIds || []).forEach(function (oid) { const k = String(oid); dropLister(s, k, p.id); touched.push(k); });
      (b.orderIds || []).forEach(function (oid) { const k = String(oid);
        if (!was && s.listers.get(k) === undefined) { s.listers.set(k, p.id); if (b.status !== 'merged') s.batchOf[k] = b.id; return; }
        addLister(s, k, p.id); touched.push(k); });
      touched.forEach(function (k) { ownerOf(s, k); });
      return; }
    if (e.type === 'batch.dayOpen') dayOpen[p.counter + '|' + p.day] = 1; },
  /* @assemble @press @fold — every set oldest closed first */
  view: function (s) { return { list: s.list.slice(), byId: s.byId, dayOpen: nullProto(s.dayOpen), batchOf: nullProto(s.batchOf) }; }
};
/* @assemble @press @fold — every set at its latest version, oldest closed first */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'production-note', note: String((d && d.why) || 'a production question') }; },
  doc: 'The production commitment: every closed set of bags, whole, and the days a counter left its bags open. Never deleted.' });
module.exports = { fold: fold, AGG: AGG, KEYS: KEYS };
