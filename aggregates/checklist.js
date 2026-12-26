'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'checklist';
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/* @checklist @fact — a checklist fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @checklist @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
const TASK_KEYS = ['id', 'text', 'days', 'store', 'emp', 'off', 'retired', 'src'];
registry.registerType('checklist.task', { creates: ['id'], aggregate: AGG, tier: 'immediate',
  doc: 'A shift task, set whole. payload {id, text, days: daily|weekly|monthly|[weekday …], store?: all|a store id, emp?: ""|role:x|an employee id, off?: [weekday], retired?, src?}.',
  validate: function (p) {
    if (!isStr(p.id, 64)) return 'id names the task'; if (!isStr(p.text, 300)) return 'a task says what to do';
    const d = p.days; if (!(d === 'daily' || d === 'weekly' || d === 'monthly' || (Array.isArray(d) && d.length <= 7 && d.every(function (x) { return WD.indexOf(x) >= 0; })))) return 'days is daily, weekly, monthly or weekdays';
    if (p.store != null && !(p.store === 'all' || isStr(String(p.store), 8))) return 'store is all or a store';
    if (!optStr(p.emp, 64) || !optStr(p.src, 120)) return 'emp names who it is for';
    if (p.off != null && !(Array.isArray(p.off) && p.off.every(function (x) { return WD.indexOf(x) >= 0; }))) return 'off lists weekdays';
    if (p.retired != null && typeof p.retired !== 'boolean' && (typeof p.retired !== 'object' || Array.isArray(p.retired))) return 'retired is true/false or the older system\'s record';
    return null; } });
registry.registerType('checklist.mark', { aggregate: AGG, tier: 'immediate',
  doc: 'A tick, or taking one back. payload {bucket, taskId, done, by?, at?, incomplete?, comment?, src?}.',
  validate: function (p) {
    if (!isStr(p.bucket, 40) || !isStr(p.taskId, 64)) return 'bucket and taskId name the tick'; if (typeof p.done !== 'boolean') return 'done is true or false';
    if (!optStr(p.by, 60) || !optStr(p.comment, 300) || !optStr(p.src, 120)) return 'a field is too long';
    if (p.at != null && !(Number.isInteger(p.at) && p.at >= 0)) return 'at is a time'; if (p.incomplete != null && typeof p.incomplete !== 'boolean') return 'incomplete is true or false';
    return null; } });
/* @checklist @fold — a state's table with no prototype again, as fold() has always kept it */
function nullProto(o) { if (Object.getPrototypeOf(o) !== null) Object.setPrototypeOf(o, null); return o; }
const INC = {
  /* @checklist @fold — no task and no tick yet */
  init: function () { return { tasks: new Map(), done: Object.create(null) }; },
  /* @checklist @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {}, tasks = s.tasks, done = nullProto(s.done);
    if (e.type === 'checklist.task') { const t = {}; TASK_KEYS.forEach(function (k) { if (p[k] != null && k !== 'src') t[k] = JSON.parse(JSON.stringify(p[k])); }); tasks.set(p.id, t); return; }
    if (e.type === 'checklist.mark') {
      const m = done[p.bucket] = done[p.bucket] || {};
      if (!p.done) { delete m[p.taskId]; return; }
      const x = { by: p.by || '', at: p.at != null ? p.at : (e.at || 0) }; if (p.incomplete) { x.incomplete = true; x.comment = p.comment || ''; } m[p.taskId] = x;
    }
  },
  /* @checklist @fold — the tasks */
  view: function (s) { return { tasks: Array.from(s.tasks.values()), taskById: s.tasks, done: nullProto(s.done), notes: [] }; }
};
/* @checklist @fold — each task's latest version, and per period who ticked what */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'checklist-note', note: String((d && d.why) || 'a checklist question') }; },
  doc: 'The shop\'s shift tasks (set whole, never deleted) and the ticks on them, by period.' });
module.exports = { fold: fold, AGG: AGG, WD: WD, TASK_KEYS: TASK_KEYS };
