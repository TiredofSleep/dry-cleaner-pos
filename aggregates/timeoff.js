'use strict';
const registry = require('../core/registry'), hlc = require('../core/hlc'), incfold = require('../core/incfold');
const AGG = 'timeoff';
const isStr = function (v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); };
const isDay = function (v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v); };
/* @employee @clock — when a request or decision happened */
function happened(p, e) { return (Number.isInteger(p.happenedAt) && p.happenedAt > 0 && p.happenedAt <= e.at) ? p.happenedAt : e.at; }
registry.registerType('timeoff.requested', { creates: ['id'], aggregate: AGG, tier: 'immediate', doc: 'An employee asked for time off. payload {id, empId, from, to, reason?, by?, happenedAt?, src?}.',
  validate: function (p) { if (!isStr(p.id)) return 'id names the request'; if (!isStr(p.empId)) return 'empId names the employee'; if (!isDay(p.from) || !isDay(p.to)) return 'from and to are days'; if (p.to < p.from) return 'the last day comes after the first'; if (p.reason != null && typeof p.reason !== 'string') return 'reason is words'; if (p.reason && p.reason.length > 300) return 'a short reason'; if (p.by != null && !isStr(p.by, 80)) return 'by names who entered it'; return null; } });
registry.registerType('timeoff.decided', { aggregate: AGG, tier: 'immediate', doc: 'A manager decided a time-off request. payload {id, status: approved|denied, by, from? + to?, note? (why, the person sees it), was? (the answer it changes), log? (its Activity line), happenedAt?, src?}.',
  validate: function (p) { if (!isStr(p.id)) return 'id names the request'; if (p.status !== 'approved' && p.status !== 'denied') return 'status is approved or denied'; if (!isStr(p.by, 80)) return 'by names who decided';
    if (p.from != null || p.to != null) { if (!isDay(p.from) || !isDay(p.to)) return 'from and to are days'; if (p.to < p.from) return 'the last day comes after the first'; }
    if (p.note != null && !isStr(p.note, 300)) return 'a short note'; if (p.was != null && ['pending', 'approved', 'denied'].indexOf(p.was) < 0) return 'was is the answer it changes'; if (p.log != null && !(typeof p.log === 'object' && isStr(p.log.type, 60) && isStr(p.log.detail, 600))) return 'log is {type, detail}';
    return null; } });
const INC = {
  /* @employee @fold — no request held yet */
  init: function () { return { byId: new Map(), list: [], notes: [] }; },
  /* @employee @fold — one fact */
  step: function (s, e) { const p = e.payload || {}, byId = s.byId, notes = s.notes;
    if (e.type === 'timeoff.requested') { if (byId.has(p.id)) return; const r = { id: p.id, empId: p.empId, from: p.from, to: p.to, reason: p.reason || '', status: 'pending', ts: happened(p, e) }; byId.set(p.id, r); s.list.push(r); return; }
    if (e.type === 'timeoff.decided') { const r = byId.get(p.id); if (!r) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a decision on time-off request ' + p.id + ' this copy does not hold' }); return; }
      if (r.status !== 'pending' && r.status !== p.status && p.was !== r.status) notes.push({ kind: 'redecided', eventId: e.id, why: 'time-off request ' + p.id + ' decided again (' + r.status + ' → ' + p.status + ')' });
      r.status = p.status; r.decidedBy = p.by; r.decidedAt = happened(p, e); if (p.from) { r.from = p.from; r.to = p.to; } if (p.note) r.note = p.note; else delete r.note; }
  },
  /* @employee @fold — the requests in the order first asked, by id, and the notes */
  view: function (s) { return { list: s.list, byId: s.byId, notes: s.notes }; }
};
/* @employee @fold — each request once */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function (ev) { return fold(ev).notes; }, describe: function (d) { return { kind: 'timeoff-' + d.kind, note: d.why }; },
  doc: 'Time-off requests and how each was decided. Kept forever.' });
module.exports = { fold: fold, AGG: AGG };
