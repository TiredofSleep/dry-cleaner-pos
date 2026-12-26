'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'support';
const SHOT = /^(ph_[a-z0-9]+|[0-9a-f]{6,64})\.(png|jpg|jpeg|webp)$/i;
const FILE = /^fl_[a-z0-9]{6,40}\.(pdf|png|jpg)$/;
const TO = /^(owner|all|store:\d{1,3}|claude(:[a-z0-9-]{1,30})?)$/;
const DESK = /^[a-z0-9-]{1,30}$/;
const WITH_MAX = 30;
const TEXT_MAX = 2000;
/* @admin @fact @employee — a thread's people */
function withBad(w, to) {
  if (w == null) return null;
  if (!Array.isArray(w) || !w.length || w.length > WITH_MAX) return 'with is 1 to ' + WITH_MAX + ' people';
  for (let i = 0; i < w.length; i++) if (!isStr(w[i], 64) || w[i] === '__proto__' || w.indexOf(w[i]) !== i) return 'with names each person once, by their id';
  if (to === 'all') return 'everyone is already in a thread for all';
  return null;
}
/* @admin @fact — a ticket's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @admin @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
/* @admin @fact — a post's files */
function filesBad(f) {
  if (f == null) return null; if (!Array.isArray(f) || f.length > 8) return 'files are up to eight';
  for (let i = 0; i < f.length; i++) { const x = f[i]; if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !FILE.test(x.id)) return 'a file names a file the hub keeps'; if (!isStr(x.name, 120)) return 'a file has a name'; if (x.copies != null && !(Number.isInteger(x.copies) && x.copies >= 1 && x.copies <= 20)) return 'copies are 1 to 20'; }
  return null;
}
/* @admin @fact — the parts every post shares */
function postBad(p) {
  if (p.shots != null && !(Array.isArray(p.shots) && p.shots.length <= 4 && p.shots.every(function (x) { return typeof x === 'string' && SHOT.test(x); }))) return 'shots are up to four photo ids';
  const fb = filesBad(p.files); if (fb) return fb;
  if (!optStr(p.ws, 60) || !optStr(p.by, 60) || !optStr(p.store, 8)) return 'a field is too long';
  if (p.desk != null && !(typeof p.desk === 'string' && DESK.test(p.desk))) return 'desk is a Claude desk\'s name';
  return null;
}
registry.registerType('support.opened', { creates: ['id'], aggregate: AGG, tier: 'immediate',
  doc: 'A thread started: a problem reported or a message. payload {id, text, shots?: [photo ids], ws?, by?, store?, screen?, to? (owner — the default — | all | store:<id> | claude[:<desk>]), with?: [employee ids], files?: [{id, name, copies?}], desk? (a Claude desk posting)}.',
  validate: function (p) {
    if (!isStr(p.id, 40)) return 'id names the ticket'; if (!isStr(p.text, TEXT_MAX)) return 'the problem, in words';
    const pb = postBad(p); if (pb) return pb;
    if (!optStr(p.screen, 40)) return 'a field is too long';
    if (p.to != null && !(typeof p.to === 'string' && TO.test(p.to))) return 'to is the owner, everyone, a store or Claude';
    return withBad(p.with, p.to); } });
registry.registerType('support.replied', { aggregate: AGG, tier: 'immediate',
  doc: 'A reply on a thread. payload {id (the thread), replyId, text, shots?, files?, ws?, by?, store?, desk?}. A reply to a thread marked done opens it again.',
  validate: function (p) {
    if (!isStr(p.id, 40)) return 'id names the thread'; if (!isStr(p.replyId, 40)) return 'replyId names the reply'; if (!isStr(p.text, TEXT_MAX)) return 'the reply, in words';
    return postBad(p); } });
registry.registerType('support.resolved', { aggregate: AGG, tier: 'immediate',
  doc: 'A ticket marked fixed. payload {id, by?}.',
  validate: function (p) { if (!isStr(p.id, 40)) return 'id names the ticket'; if (!optStr(p.by, 60)) return 'by is a name'; return null; } });
registry.registerType('support.printed', { aggregate: AGG, tier: 'immediate',
  doc: 'A file on a thread printed. payload {id (the thread), fileId, by?, ws?, store?}. The hub deletes the file once it is printed.',
  validate: function (p) { if (!isStr(p.id, 40)) return 'id names the thread'; if (!(typeof p.fileId === 'string' && FILE.test(p.fileId))) return 'fileId names a file'; if (!optStr(p.by, 60) || !optStr(p.ws, 60) || !optStr(p.store, 8)) return 'a field is too long'; return null; } });
/* @admin @fold — a fact's stamp, copied */
function stampOf(h) { return h ? { t: h.t, c: h.c, id: h.id } : h; }
const SAYS_WS = { 'hub-services': 1, 'v1-shadow': 1 };
/* @admin @fold @station — the tablet a post came from */
function wsOf(e, p) { const st = e.station == null ? '' : String(e.station); return Object.prototype.hasOwnProperty.call(SAYS_WS, st) ? (p.ws || '') : st; }
/* @admin @fold — one post of a thread as the board shows it */
function postOf(kind, e, p) { return { kind: kind, at: e.at, replyId: p.replyId || null, text: p.text, shots: (p.shots || []).slice(), files: (p.files || []).map(function (f) { return { id: f.id, name: f.name, copies: f.copies || 1 }; }), ws: wsOf(e, p), by: p.by || '', store: p.store || '', desk: p.desk || '', actor: e.actor == null ? '' : String(e.actor), hlc: stampOf(e.hlc) }; }
const INC = {
  /* @admin @error @fold — no ticket yet */
  init: function () { return { byId: new Map() }; },
  /* @admin @error @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {}, byId = s.byId;
    const step = function (t) { t.n = (t.n || 1) + 1; t.lastSt = e.station || ''; t.lastAct = e.actor == null ? '' : String(e.actor); };
    const seen = function (t) { if (!t.lastHlc || hlc.compare(e.hlc, t.lastHlc) > 0) t.lastHlc = stampOf(e.hlc); };
    if (e.type === 'support.opened' && !byId.has(p.id)) byId.set(p.id, { id: p.id, ts: e.at, status: 'open', text: p.text, shots: (p.shots || []).slice(), ws: wsOf(e, p), by: p.by || '', store: p.store || '', screen: p.screen || '',
      to: p.to || 'owner', desk: p.desk || '', lastAt: e.at, lastHlc: stampOf(e.hlc), posts: [postOf('open', e, p)], printed: {}, actor: e.actor == null ? '' : String(e.actor), n: 1, lastSt: e.station || '', with: (p.with || []).map(String), lastAct: e.actor == null ? '' : String(e.actor) });
    if (e.type === 'support.replied' && byId.has(p.id)) { const t = byId.get(p.id); if (t.posts.some(function (x) { return x.replyId === p.replyId; })) return; seen(t); step(t); if (t.status === 'done') { t.status = 'open'; t.reopenedAt = e.at; t.posts.forEach(function (x) { x.gone = true; }); } t.posts.push(postOf('reply', e, p)); if (e.at > t.lastAt) t.lastAt = e.at; }
    if (e.type === 'support.printed' && byId.has(p.id)) { const t = byId.get(p.id); seen(t); if (!t.printed[p.fileId]) { t.printed[p.fileId] = { at: e.at, by: p.by || '', ws: wsOf(e, p), store: p.store || '' }; step(t); } }
    if (e.type === 'support.resolved' && byId.has(p.id)) { const t = byId.get(p.id); seen(t); if (t.status !== 'done') step(t); t.status = 'done'; t.resolvedBy = p.by || ''; t.resolvedAt = e.at; if (e.at > t.lastAt) t.lastAt = e.at; }
  },
  /* @admin @error @fold — every ticket, and the open ones newest first */
  view: function (s) {
    const list = Array.from(s.byId.values());
    return { list: list, open: list.filter(function (t) { return t.status === 'open'; }).sort(function (a, b) { return b.ts - a.ts; }), notes: [] };
  }
};
/* @admin @error @fold — each ticket once as first reported, marked done when fixed */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'support-note', note: String((d && d.why) || 'a support question') }; },
  doc: 'Support tickets: reported, then fixed. Never deleted.' });
/* @admin @storage — the file ids a thread still holds on the hub */
function liveFiles(t) { if (!t || t.status === 'done') return []; const out = []; (t.posts || []).forEach(function (x) { if (fileGone(t, x)) return; (x.files || []).forEach(function (f) { if (!t.printed[f.id] && out.indexOf(f.id) < 0) out.push(f.id); }); }); return out; }
/* @admin @storage — did a post's files leave the hub when its thread was marked done */
function fileGone(t, x) { return !!(x && x.gone); }
/* @admin @error — a 🆘 support ticket */
function isReport(t) { return !!t && (t.to || 'owner') === 'owner' && !t.desk && !(t.with || []).length; }
/* @admin @error @permission */
function anonOk(p) { const x = p || {}; return (x.to == null || x.to === 'owner') && !(x.with || []).length && !(x.files || []).length && x.desk == null; }
/* @admin @employee */
function isPrivate(t) { return !!t && (t.to || 'owner') === 'owner' && !t.desk && (t.with || []).length > 0; }
/* @admin @employee */
function members(t) { const out = []; if (!t) return out; [t.actor].concat(t.with || [], (t.posts || []).map(function (x) { return x.actor; })).forEach(function (id) { if (id && out.indexOf(String(id)) < 0) out.push(String(id)); }); return out; }
/* @admin @employee */
function inThread(t, empId) { const me = empId == null ? '' : String(empId); if (!t || !me) return false; return (t.with || []).indexOf(me) >= 0 || t.actor === me || (t.posts || []).some(function (x) { return x.actor === me; }); }
module.exports = { fold: fold, AGG: AGG, SHOT: SHOT, FILE: FILE, TO: TO, WITH_MAX: WITH_MAX, TEXT_MAX: TEXT_MAX, liveFiles: liveFiles, fileGone: fileGone, isReport: isReport, isPrivate: isPrivate, inThread: inThread, members: members,
  anonOk: anonOk, SAYS_WS: Object.keys(SAYS_WS) };
