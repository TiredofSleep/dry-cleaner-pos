'use strict';
const registry = require('../core/registry');
const incfold = require('../core/incfold');
const AGG = 'audit';
const KINDS = ['customers', 'orders', 'items', 'payments', 'ledger', 'facts'];
registry.registerType('audit.export', { aggregate: AGG, tier: 'immediate', doc: 'An owner exported data. payload {kind: customers|orders|items|payments|ledger|facts, rows?, by?}.',
  validate: function (p) { if (KINDS.indexOf(p.kind) < 0) return 'kind is what was exported'; if (p.rows != null && !(Number.isInteger(p.rows) && p.rows >= 0)) return 'rows is a count'; if (p.by != null && (typeof p.by !== 'string' || p.by.length > 80)) return 'by is a name'; return null; } });
const JOBS = ['billing', 'readycheck', 'digest', 'monthend'];
JOBS.push('assembly');
JOBS.push('station');
JOBS.push('route');
JOBS.push('archive');
JOBS.push('uncollected');
JOBS.push('door');
const DOOR_KEYS = { by: 80, ws: 64, custId: 64, sid: 64 };
/* @audit @log */
function doorBad(p) {
  const ks = Object.keys(DOOR_KEYS);
  for (let i = 0; i < ks.length; i++) { const v = p[ks[i]]; if (v != null && (typeof v !== 'string' || !v || v.length > DOOR_KEYS[ks[i]])) return ks[i] + ' is short text'; }
  if (p.twin != null && !(Array.isArray(p.twin) && p.twin.length <= 4 && p.twin.every(function (x) { return typeof x === 'string' && x && x.length <= 60; }))) return 'twin names up to 4 of the tablet\'s own line names';
  return null;
}
registry.registerType('audit.logged', { aggregate: AGG, tier: 'immediate', doc: 'A line the hub\'s automatic work (or a tablet\'s own machinery: job station) wrote in the activity log. payload {job: billing|readycheck|digest|monthend|assembly (a tablet\'s idle Assemble screen closing itself)|station|route|archive (the hub\'s monthly archive job)|uncollected (its daily uncollected-reminder run)|door (a door on the hub a person, a tablet or the operator opened — with by?, ws?, custId?, sid?, twin?), type, detail}.',
  validate: function (p) { if (JOBS.indexOf(p.job) < 0) return 'job names the hub\'s job'; if (typeof p.type !== 'string' || !p.type || p.type.length > 60) return 'type is the line\'s name'; if (typeof p.detail !== 'string' || p.detail.length > 600) return 'detail is the line, up to 600 characters'; return p.job === 'door' ? doorBad(p) : null; } });
/* @card @audit — THE CARD READER'S ANSWERS ON THE LOG */
function cardLineBad(p) {
  if (typeof p.type !== 'string' || !p.type || p.type.length > 60) return 'type is the line\'s name';
  if (typeof p.detail !== 'string' || p.detail.length > 600) return 'detail is the line, up to 600 characters';
  if (p.custId != null && !(typeof p.custId === 'string' && p.custId.length > 0 && p.custId.length <= 64)) return 'custId names a customer';
  if (p.orderId != null && !(typeof p.orderId === 'string' && p.orderId.length > 0 && p.orderId.length <= 64)) return 'orderId names an order';
  if (p.cents != null && !(Number.isInteger(p.cents) && p.cents >= 0 && p.cents <= 10000000)) return 'cents is whole cents';
  if (p.cp != null) { if (typeof p.cp !== 'object' || Array.isArray(p.cp)) return 'cp is {orderid, retref, auth}'; const ks = Object.keys(p.cp); for (let i = 0; i < ks.length; i++) { if (['orderid', 'retref', 'auth'].indexOf(ks[i]) < 0) return 'cp holds only the CardPointe order id, reference and auth code'; if (typeof p.cp[ks[i]] !== 'string' || p.cp[ks[i]].length > 40) return 'cp.' + ks[i] + ' is short text'; } }
  return null;
}
registry.registerType('audit.card', { aggregate: AGG, tier: 'immediate', doc: 'A card reader\'s answer on the activity log. payload {type, detail, custId?, orderId?, cents?, cp?: {orderid?, retref?, auth?}}.',
  validate: cardLineBad });
/* @card @audit — one card line as the log keeps it */
function cardLine(e) { const p = e.payload || {}; return { type: p.type, detail: p.detail, custId: p.custId || null, orderId: p.orderId || null, cents: p.cents == null ? null : p.cents, cp: p.cp || null, at: e.at || 0, station: e.station || '' }; }
/* @audit @log — a line a person's action wrote on the Activity log that changed no record */
registry.registerType('audit.noted', { aggregate: AGG, tier: 'immediate', doc: 'A line a person\'s action wrote on the activity log that changed no record. payload {type, detail}; the actor is the person.',
  validate: function (p) { if (typeof p.type !== 'string' || !p.type || p.type.length > 60) return 'type is the line\'s name'; if (typeof p.detail !== 'string' || p.detail.length > 600) return 'detail is the line, up to 600 characters'; if (Object.keys(p).some(function (k) { return k !== 'type' && k !== 'detail'; })) return 'a noted line carries only its name and detail'; return null; } });
/* @audit @log — one line a hub job wrote, as the log keeps it */
function logLine(e) { const p = e.payload || {}; return { job: p.job, type: p.type, detail: p.detail, at: e.at || 0 }; }
/* @audit — one owner's export as the log keeps it */
function exportLine(e) { const p = e.payload || {}; return { kind: p.kind, rows: p.rows || 0, by: p.by || '', at: e.at || 0 }; }
const INC = {
  /* @audit @fold — the facts the fold reads */
  accepts: function (e) { return !!e && e.aggregate === AGG && (e.type === 'audit.export' || e.type === 'audit.logged' || e.type === 'audit.card'); },
  /* @audit @fold — no export, job line or card line yet */
  init: function () { return { exports: [], logs: [], cards: [] }; },
  /* @audit @fold — one fact onto its own list */
  step: function (s, e) {
    if (e.type === 'audit.export') s.exports.push(exportLine(e));
    else if (e.type === 'audit.logged') s.logs.push(logLine(e));
    else if (e.type === 'audit.card') s.cards.push(cardLine(e));
  },
  /* @audit @fold — each list oldest first */
  view: function (s) { return { exports: s.exports.slice(), logs: s.logs.slice(), cards: s.cards.slice() }; }
};
/* @audit @fold — the owner's exports, the hub's own log lines and the card reader's lines */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'audit-note', note: String((d && d.why) || 'an audit question') }; },
  doc: 'The audit trail\'s own facts: data exports.' });
module.exports = { fold: fold, AGG: AGG, KINDS: KINDS };
