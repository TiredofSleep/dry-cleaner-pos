'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'inbox';
/* @fact — an inbox fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
/* @sms @fact — a phone field is digits only, lo to hi of them */
function digits(v, lo, hi) { return typeof v === 'string' && /^\d+$/.test(v) && v.length >= lo && v.length <= hi; }
/* @fact — every inbox fact says when it arrived */
function when(p) { return Number.isInteger(p.ts) && p.ts >= 0; }
registry.registerType('inbox.message', { creates: ['id'], aggregate: AGG, tier: 'immediate', doc: 'A text from a customer (or the older system\'s internal call note). payload {id, ts, from, body, internal?, custId?, order?, src?}.',
  validate: function (p) { if (!isStr(p.id, 64) || !when(p)) return 'id and ts'; if (!(p.from === '' || digits(p.from, 7, 15))) return 'from is a phone number'; if (!isStr(p.body, 600)) return 'body is the text';
    if (p.internal != null && typeof p.internal !== 'boolean') return 'internal is true or false'; if (!optStr(p.custId, 64) || !optStr(p.order, 40) || !optStr(p.src, 120)) return 'a field is too long'; return null; } });
registry.registerType('inbox.request', { creates: ['id'], aggregate: AGG, tier: 'immediate', doc: 'A pickup request from the website. payload {id, ts, name, phone, address?, day?, notes?, src?}.',
  validate: function (p) { if (!isStr(p.id, 64) || !when(p)) return 'id and ts'; if (!isStr(p.name, 80) || !digits(p.phone, 7, 15)) return 'a name and a phone number';
    if (!optStr(p.address, 160) || !optStr(p.day, 40) || !optStr(p.notes, 400) || !optStr(p.src, 120)) return 'a field is too long'; return null; } });
registry.registerType('inbox.feedback', { creates: ['id'], aggregate: AGG, tier: 'immediate', doc: 'A review from the feedback page. payload {id, ts, name, phone, stars (1..5), comment?, src?}.',
  validate: function (p) { if (!isStr(p.id, 64) || !when(p)) return 'id and ts'; if (!isStr(p.name, 80) || !digits(p.phone, 7, 15)) return 'a name and a phone number';
    if (!(Number.isInteger(p.stars) && p.stars >= 1 && p.stars <= 5)) return 'stars is 1 to 5'; if (!optStr(p.comment, 600) || !optStr(p.src, 120)) return 'a field is too long'; return null; } });
registry.registerType('inbox.resolved', { aggregate: AGG, tier: 'immediate', doc: 'Handled. payload {id, kind: message|request|feedback, by?, credited? (a review that earned the credit), at?}.',
  validate: function (p) { if (!isStr(p.id, 64)) return 'id names what was handled'; if (['message', 'request', 'feedback'].indexOf(p.kind) < 0) return 'kind is message, request or feedback';
    if (!optStr(p.by, 60)) return 'by is a name'; if (p.credited != null && typeof p.credited !== 'boolean') return 'credited is true or false'; return null; } });
registry.registerType('inbox.optout', { aggregate: AGG, tier: 'immediate', doc: 'A number that asked not to be texted (STOP). payload {phone, ts, reason, src?}.',
  validate: function (p) { if (!digits(p.phone, 7, 15) || !when(p)) return 'phone and ts'; if (!optStr(p.reason, 120) || !optStr(p.src, 120)) return 'reason is short'; return null; } });
registry.registerType('inbox.optin', { aggregate: AGG, tier: 'immediate', doc: 'A number that asked to be texted again (START / YES). payload {phone, ts, src?}.',
  validate: function (p) { if (!digits(p.phone, 7, 15) || !when(p)) return 'phone and ts'; return optStr(p.src, 120) ? null : 'src is short'; } });
registry.registerType('inbox.deliverySeen', { aggregate: AGG, tier: 'immediate', doc: 'Texts that did not arrive, seen. payload {sid? (none = all so far), by?}.',
  validate: function (p) { if (p.sid != null && !isStr(p.sid, 64)) return 'sid names the text'; if (!optStr(p.by, 60)) return 'by is a name'; return null; } });
registry.registerType('inbox.delivery', { aggregate: AGG, tier: 'immediate', doc: 'What Twilio said about a text we sent. payload {sid, status, errorCode?, to?, ts}.',
  validate: function (p) { if (!isStr(p.sid, 64) || !isStr(p.status, 30) || !when(p)) return 'sid, status and ts'; if (!optStr(p.errorCode, 12) || !optStr(p.to, 20)) return 'a field is too long'; return null; } });
const KIND_OF = { 'inbox.message': 'message', 'inbox.request': 'request', 'inbox.feedback': 'feedback' };
/* @fold — a state's table with no prototype again, as fold() has always kept it */
function nullProto(o) { if (Object.getPrototypeOf(o) !== null) Object.setPrototypeOf(o, null); return o; }
/* @sms @portal @feedback @fold */
function placeByTs(list, x) { const t = x.ts || 0; let lo = 0, hi = list.length; while (lo < hi) { const mid = (lo + hi) >> 1; if ((list[mid].ts || 0) <= t) lo = mid + 1; else hi = mid; } list.splice(lo, 0, x); }
const REACT_VERB = '(?:Loved|Liked|Disliked|Laughed at|Emphasi[sz]ed|Questioned|Reacted(?: with)? [^\\s\\w]{1,16} to|[^\\s\\w"“”]{1,16} to|Removed (?:an? )?\\S{1,20}(?: mark)? from)';
const REACT_QUOTED = new RegExp('^' + REACT_VERB + ' [“"][\\s\\S]*[”"]$', 'i');
const REACT_MEDIA = /^(?:Loved|Liked|Disliked|Laughed at|Emphasi[sz]ed|Questioned) (?:an image|a photo|a video|a movie|a GIF|a sticker|an attachment|an audio message)$/i;
/* @sms — is this text a phone's reaction to one of ours */
function isReaction(body) { const t = String(body == null ? '' : body).trim(); return t.length > 0 && (REACT_QUOTED.test(t) || REACT_MEDIA.test(t)); }
const FINAL = /^(delivered|undelivered|failed)$/;
const INC = {
  /* @sms @portal @feedback @fold — nothing in yet */
  init: function () { return { items: { message: new Map(), request: new Map(), feedback: new Map() }, byTs: { message: [], request: [], feedback: [] }, optout: Object.create(null), delivery: Object.create(null), failOpen: new Set() }; },
  /* @sms @portal @feedback @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {}, kind = KIND_OF[e.type], items = s.items, optout = nullProto(s.optout), delivery = nullProto(s.delivery);
    if (kind) { if (!items[kind].has(p.id)) { const x = JSON.parse(JSON.stringify(p)); delete x.src; x.status = 'new'; if (kind === 'message' && !p.internal && isReaction(p.body)) { x.status = 'done'; x.reaction = true; x.resolvedBy = 'automatic (a reaction)'; x.resolvedAt = p.ts || 0; } items[kind].set(p.id, x); placeByTs(s.byTs[kind], x); } return; }
    if (e.type === 'inbox.resolved') { const x = items[p.kind].get(p.id); if (x) { x.status = 'done'; x.resolvedBy = p.by || ''; x.resolvedAt = p.at || e.at || 0; if (p.kind === 'feedback') x.credited = !!p.credited; } return; }
    if (e.type === 'inbox.optout') { optout[p.phone] = { ts: p.ts, reason: p.reason || '' }; return; }
    if (e.type === 'inbox.optin') { delete optout[p.phone]; return; }
    if (e.type === 'inbox.delivery') { const was = delivery[p.sid]; if (was && FINAL.test(was.status) && !FINAL.test(p.status)) return;
      delivery[p.sid] = { status: p.status, errorCode: p.errorCode || '', to: p.to || '', ts: p.ts }; if (/failed|undelivered/.test(p.status)) s.failOpen.add(p.sid); else s.failOpen.delete(p.sid); }
    if (e.type === 'inbox.deliverySeen') { const seen = function (sid) { const d = delivery[sid]; if (d && /failed|undelivered/.test(d.status) && !d.ackAt) { d.ackAt = e.at; d.ackBy = p.by || ''; } if (d && d.ackAt) s.failOpen.delete(sid); }; if (p.sid) seen(p.sid); else s.failOpen.forEach(seen); }
  },
  /* @sms @portal @feedback @fold — the texts, requests and reviews oldest first */
  view: function (s) {
    const list = function (k) { return s.byTs[k].slice(); }, at = { message: list('message'), request: list('request'), feedback: list('feedback') };
    const open = function (k) { return at[k].filter(function (x) { return x.status !== 'done'; }); };
    return { messages: list('message'), requests: list('request'), feedback: list('feedback'), open: open, byId: s.items, optout: nullProto(s.optout), delivery: nullProto(s.delivery), notes: [] };
  }
};
/* @sms @portal @feedback @fold */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'inbox-note', note: String((d && d.why) || 'an inbox question') }; },
  doc: 'What comes in from outside: customer texts, website pickup requests, reviews, STOP/START, delivery reports.' });
module.exports = { fold: fold, AGG: AGG, isReaction: isReaction };
