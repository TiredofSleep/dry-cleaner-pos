'use strict';
const registry = require('../core/registry'), incfold = require('../core/incfold');
const AGG = 'timefix';
const isStr = function (v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); };
const isTime = function (v) { return Number.isInteger(v) && v > 0; };
const DAY_MS = 24 * 3600000;
/* @employee @clock — when a request or decision happened */
function happened(p, e) { return (Number.isInteger(p.happenedAt) && p.happenedAt > 0 && p.happenedAt <= e.at) ? p.happenedAt : e.at; }
registry.registerType('timefix.requested', { creates: ['id'], aggregate: AGG, tier: 'immediate', doc: 'An employee asked to fix one of their shifts, or to add one they missed (Employee Hub, their own PIN). payload {id, empId, shiftId?, wasIn?, wasOut?, in, out, reason, happenedAt?, src?}. Changes no time by itself.',
  validate: function (p) {
    if (!isStr(p.id)) return 'id names the request'; if (!isStr(p.empId)) return 'empId names the employee';
    if (p.shiftId != null && !isStr(p.shiftId, 80)) return 'shiftId names the shift';
    if (!isTime(p.in) || !isTime(p.out)) return 'in and out are times'; if (p.out <= p.in) return 'the clock-out comes after the clock-in';
    if (p.out - p.in > DAY_MS) return 'a shift of 24 hours or less';
    if (p.wasIn != null && !isTime(p.wasIn)) return 'wasIn is a time'; if (p.wasOut != null && !isTime(p.wasOut)) return 'wasOut is a time';
    if (typeof p.reason !== 'string' || !p.reason.trim()) return 'a reason'; if (p.reason.length > 300) return 'a short reason';
    return null;
  } });
registry.registerType('timefix.decided', { aggregate: AGG, tier: 'immediate', doc: 'Someone allowed payroll decided a time clock fix request; an approval is made by its own payroll edit. payload {id, status: approved|denied, by, note?, happenedAt?, src?}.',
  validate: function (p) { if (!isStr(p.id)) return 'id names the request'; if (p.status !== 'approved' && p.status !== 'denied') return 'status is approved or denied'; if (!isStr(p.by, 80)) return 'by names who decided'; if (p.note != null && (typeof p.note !== 'string' || p.note.length > 300)) return 'a short note'; return null; } });
const INC = {
  /* @employee @fold — no request held yet */
  init: function () { return { byId: new Map(), list: [], notes: [] }; },
  /* @employee @fold — one fact */
  step: function (s, e) { const p = e.payload || {}, byId = s.byId, notes = s.notes;
    if (e.type === 'timefix.requested') { if (byId.has(p.id)) return;
      const r = { id: p.id, empId: p.empId, shiftId: p.shiftId || null, wasIn: p.wasIn || null, wasOut: p.wasOut || null, in: p.in, out: p.out, reason: p.reason, status: 'pending', ts: happened(p, e) };
      byId.set(p.id, r); s.list.push(r); return; }
    if (e.type === 'timefix.decided') { const r = byId.get(p.id); if (!r) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a decision on time clock fix request ' + p.id + ' this copy does not hold' }); return; }
      if (r.status !== 'pending' && r.status !== p.status) notes.push({ kind: 'redecided', eventId: e.id, why: 'time clock fix request ' + p.id + ' decided again (' + r.status + ' → ' + p.status + ')' });
      r.status = p.status; r.decidedBy = p.by; r.decidedAt = happened(p, e); r.note = p.note || ''; }
  },
  /* @employee @fold — the requests in the order first asked, by id, and the notes */
  view: function (s) { return { list: s.list, byId: s.byId, notes: s.notes }; }
};
/* @employee @fold — each request once */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function (ev) { return fold(ev).notes; }, describe: function (d) { return { kind: 'timefix-' + d.kind, note: d.why }; },
  doc: 'Time clock fix requests (an employee asks; someone allowed payroll decides and makes the edit). Kept forever.' });
module.exports = { fold: fold, AGG: AGG };
