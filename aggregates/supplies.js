'use strict';
const registry = require('../core/registry'), hlc = require('../core/hlc');
const incfold = require('../core/incfold');
const AGG = 'supplies';
const isStr = function (v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); };
const ITEM = ['id', 'name', 'par', 'supplier', 'sort', 'gone'], ORDER = ['id', 'ts', 'supplier', 'to', 'by', 'ws', 'store', 'items', 'count', 'pieces', 'body', 'via', 'resends'];
const logErr = function (l) { return l == null || (l && typeof l === 'object' && !Array.isArray(l) && typeof l.type === 'string' && l.type.length > 0 && l.type.length <= 60 && typeof l.detail === 'string' && l.detail.length <= 600) ? null : 'log is the older system\'s line {type, detail}'; };
registry.registerType('supply.item', { creates: ['id'], aggregate: AGG, tier: 'immediate', doc: 'A supply item, set whole. payload {id, name, par, supplier, sort?, gone?, src?}.',
  validate: function (p) { if (logErr(p.log)) return logErr(p.log); if (!isStr(p.id)) return 'id names the item'; if (!isStr(p.name, 120)) return 'an item has a name'; if (!(Number.isFinite(p.par) && p.par >= 0 && p.par <= 100000)) return 'par is a count'; if (typeof p.supplier !== 'string' || p.supplier.length > 80) return 'supplier names who sells it';
    if (p.sort != null && !Number.isInteger(p.sort)) return 'sort is its place'; if (p.gone != null && typeof p.gone !== 'boolean') return 'gone is true or false'; return null; } });
registry.registerType('supply.suppliers', { aggregate: AGG, tier: 'immediate', doc: 'The suppliers and their text numbers, set whole. payload {list: [{name, phone}], src?}.',
  validate: function (p) { if (logErr(p.log)) return logErr(p.log); if (!Array.isArray(p.list) || p.list.length > 30) return 'list names the suppliers'; for (const s of p.list) { if (!s || !isStr(s.name, 80)) return 'a supplier has a name'; if (s.phone != null && !/^[0-9]{0,15}$/.test(String(s.phone))) return 'a phone is digits'; } return null; } });
registry.registerType('supply.order', { creates: ['id'], aggregate: AGG, tier: 'immediate', doc: 'An order placed with a supplier, kept forever, set whole — a copy re-sent adds to resends. payload {id, ts, supplier, to, by, ws?, store?, items: [{id, name, qty, par}], count, pieces, body, via, resends?, src?}.',
  validate: function (p) { if (logErr(p.log)) return logErr(p.log); if (!isStr(p.id)) return 'id names the order'; if (!Number.isInteger(p.ts) || p.ts <= 0) return 'ts is when'; if (!isStr(p.supplier, 80)) return 'supplier names who it went to';
    if (!Array.isArray(p.items) || p.items.length > 500) return 'items lists what was ordered'; if (typeof p.body !== 'string' || p.body.length > 5000) return 'body is the words that went out'; return null; } });
/* @supplies @fold — only the named fields of a record, deep-copied, so the fold never shares an object with a fact */
function keep(p, keys) { const o = {}; keys.forEach(function (k) { if (p[k] != null) o[k] = JSON.parse(JSON.stringify(p[k])); }); return o; }
const INC = {
  /* @supplies @inventory @fold — no item, supplier or order yet */
  init: function () { return { items: new Map(), orders: new Map(), suppliers: [] }; },
  /* @supplies @inventory @fold — one fact */
  step: function (s, e) { const p = e.payload || {};
    if (e.type === 'supply.item') s.items.set(p.id, keep(p, ITEM));
    else if (e.type === 'supply.suppliers') s.suppliers = (p.list || []).map(function (x) { return { name: x.name, phone: String(x.phone || '') }; });
    else if (e.type === 'supply.order') s.orders.set(p.id, keep(p, ORDER)); },
  /* @supplies @inventory @fold — the items and orders in the order first set, the suppliers as last set */
  view: function (s) { return { items: Array.from(s.items.values()), suppliers: s.suppliers.slice(), orders: Array.from(s.orders.values()), itemById: s.items, orderById: s.orders }; }
};
/* @supplies @inventory @fold — each item and order at its latest setting, and the supplier list as last set */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'supplies-note', note: String((d && d.why) || 'a supplies question') }; },
  doc: 'Supplies: the items by supplier, the suppliers\' numbers, and every order placed. Nothing deleted.' });
module.exports = { fold: fold, AGG: AGG, ITEM: ITEM, ORDER: ORDER };
