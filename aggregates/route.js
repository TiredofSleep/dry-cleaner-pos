'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'route';
/* @route @fact — a route fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
registry.registerType('route.logged', { aggregate: AGG, tier: 'immediate',
  doc: 'Something happened at a stop: payload {type (nopickup, pickup, delivered, …), custId, orderId?, by?, route?, happenedAt?, src?}.',
  validate: function (p) {
    if (!isStr(p.type, 32) || !isStr(p.custId)) return 'type and custId are required';
    if (p.orderId != null && p.orderId !== '' && !isStr(p.orderId)) return 'orderId names an order';
    if ((p.by != null && typeof p.by !== 'string') || (p.route != null && typeof p.route !== 'string') || (p.src != null && !isStr(p.src, 120))) return 'a route field is not text';
    if (p.happenedAt != null && !(Number.isInteger(p.happenedAt) && p.happenedAt > 0)) return 'happenedAt is a time (ms)';
    return null; } });
/* @route @clock — when it happened at the door */
function happened(p, e) { return (Number.isInteger(p.happenedAt) && p.happenedAt > 0 && p.happenedAt <= e.at) ? p.happenedAt : e.at; }
const INC = {
  /* @route @stop @fold — nothing has happened at a door yet */
  init: function () { return { log: [] }; },
  /* @route @stop @fold — one fact */
  step: function (s, e) { const p = e.payload || {}; s.log.push({ id: e.id, type: p.type, custId: p.custId, orderId: p.orderId || '', by: p.by || '', route: p.route || '', ts: happened(p, e), actor: e.actor || '' }); },
  /* @route @stop @fold — the stop log oldest first */
  view: function (s) { return { log: s.log.slice(), notes: [] }; }
};
/* @route @stop @fold — the stop log, oldest first, each row with who did it */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'route-note', note: String((d && d.why) || 'a route question') }; },
  doc: 'What happened at each stop: a bag picked up, no pickup, a delivery.' });
module.exports = { fold: fold, AGG: AGG };
