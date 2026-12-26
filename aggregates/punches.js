'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'punches';
/* @timeclock @fact — a punch fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @timeclock @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
/* @timeclock @fact — a time in ms */
function isMs(v) { return Number.isInteger(v) && v > 0 && v < 1e14; }
/* @timeclock @fact — an optional time */
function optMs(v) { return v == null || isMs(v); }

registry.registerType('punch.row', { aggregate: AGG, tier: 'immediate',
  doc: 'One of the older system\'s time clock entries, as history. payload {rowId, empId, in, out (null: still on the clock), voided?, voidBy?, voidAt?, edited?, editBy?, editAt?, manual?, src}. Set whole, latest wins.',
  validate: function (p) {
    if (!isStr(p.rowId) || !isStr(p.empId)) return 'rowId and empId are required';
    if (!isMs(p.in) || (p.out !== null && !isMs(p.out))) return 'in is a time, out is a time or null';
    for (const k of ['voided', 'edited', 'manual']) if (p[k] != null && typeof p[k] !== 'boolean') return k + ' is true or false';
    if (!optStr(p.voidBy, 80) || !optStr(p.editBy, 80) || !optMs(p.voidAt) || !optMs(p.editAt) || !optStr(p.src, 120)) return 'who and when are short';
    return null; } });
registry.registerType('punch.ack', { creates: ['ackId'], aggregate: AGG, tier: 'immediate',
  doc: 'One of the older system\'s time-change sign-offs, as history. payload {ackId, empId, kind (edit|add|delete), byId, byName, at, was, now, ackedBy, ackedAt, inWas?, outWas?, inNow?, outNow?, self?, src}. Set whole, latest wins.',
  validate: function (p) {
    if (!isStr(p.ackId) || !isStr(p.empId)) return 'ackId and empId are required';
    if (!optStr(p.kind, 16) || !optStr(p.byId) || !optStr(p.byName, 80) || !optStr(p.ackedBy, 80) || !optStr(p.was, 200) || !optStr(p.now, 200) || !optStr(p.src, 120)) return 'the words are short';
    for (const k of ['at', 'ackedAt', 'inWas', 'outWas', 'inNow', 'outNow']) if (!optMs(p[k])) return k + ' is a time or null';
    if (p.self != null && typeof p.self !== 'boolean') return 'self is true or false';
    return null; } });
registry.registerType('punch.payVac', { aggregate: AGG, tier: 'immediate',
  doc: 'the older system\'s older vacation record (DB.payVac: "employee|pay period start" → hours), set whole. payload {payVac, src}.',
  validate: function (p) {
    const m = p.payVac; if (!m || typeof m !== 'object' || Array.isArray(m) || Object.keys(m).length > 2000) return 'payVac is {"employee|period": hours}';
    if (!Object.keys(m).every(function (k) { return k.length <= 100 && typeof m[k] === 'number' && m[k] >= 0 && m[k] <= 1000; })) return 'payVac holds hours';
    return optStr(p.src, 120) ? null : 'src is a short note'; } });

registry.registerType('punch.store', { aggregate: AGG, tier: 'immediate',
  doc: 'a payroll edit moved a shift to a store (labor by store). payload {shiftId (a shift or a the older system entry), empId, store (a store number; null: back to the rules — its clock-in station (its home, else the store its name names), then the main store of the person, picked on their staff form)}. Latest wins per shift; never deleted. Moves no time and owes no sign-off.',
  validate: function (p) {
    if (!isStr(p.shiftId) || !isStr(p.empId)) return 'shiftId and empId are required';
    if (p.store != null && !(typeof p.store === 'string' && /^[A-Za-z0-9_-]{1,8}$/.test(p.store))) return 'store is a store number, or null';
    return null; } });
/* @timeclock @payroll @fold — a record set whole into its book */
function setWhole(byId, list, at, id, rec) { const i = at.get(id); if (i === undefined) { at.set(id, list.length); list.push(rec); } else list[i] = rec; byId.set(id, rec); }
const INC = {
  /* @timeclock @payroll @fold — no entry, no sign-off, no older vacation record yet */
  init: function () { return { rows: new Map(), rowList: [], rowAt: new Map(), acks: new Map(), ackList: [], ackAt: new Map(), payVac: {}, moves: new Map() }; },
  /* @timeclock @payroll @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {};
    if (e.type === 'punch.row') setWhole(s.rows, s.rowList, s.rowAt, p.rowId, JSON.parse(JSON.stringify(p)));
    else if (e.type === 'punch.ack') setWhole(s.acks, s.ackList, s.ackAt, p.ackId, JSON.parse(JSON.stringify(p)));
    else if (e.type === 'punch.payVac') s.payVac = JSON.parse(JSON.stringify(p.payVac));
    else if (e.type === 'punch.store') (s.moves || (s.moves = new Map())).set(p.shiftId, { shiftId: p.shiftId, empId: p.empId, store: p.store == null ? null : String(p.store), at: e.at || null, by: e.actor || null });
  },
  /* @timeclock @payroll @fold — the entries and sign-offs in the order first seen, the vacation record, and both books by id */
  view: function (s) { return { rows: s.rowList, acks: s.ackList, payVac: s.payVac, rowById: s.rows, ackById: s.acks, moves: s.moves || new Map() }; }
};
/* @timeclock @payroll @fold */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'punch-note', note: String((d && d.why) || 'a time clock question') }; },
  doc: 'the older system\'s time clock entries, sign-offs and older vacation record, kept as history for payroll.' });

module.exports = { fold: fold, AGG: AGG };
