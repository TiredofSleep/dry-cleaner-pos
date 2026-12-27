'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'customers';
const TEXT_FIELDS = { first: 60, last: 60, business: 100, email: 300  , address: 200, route: 60, attn: 80, routeNotes: 500, pickupDate: 10, skipPickup: 10, bagOrderId: 64, billTo: 64, acctNum: 40, spotId: 40, cardHint: 40, noTextReason: 60, importNote: 200 };
TEXT_FIELDS.bagNo = 12;
const BOOL_FIELDS = ['isAccount', 'isBusiness', 'noText', 'alwaysPickup', 'needsPickup', 'bagPicked', 'noRushCharge', 'billMonthly', 'statementOnly', 'needsCard', 'imported', 'stmtMail', 'altVendor', 'noPhone'];
const NUM_FIELDS = ['feedbackRewardedAt', 'lastStatementSent', 'accountNo', 'routeRemindAt', 'routeYesAt', 'reviewedAt', 'routeYesReviewed'];


const PREF_KEYS = ['starch', 'starchSplit', 'pants', 'spotting', 'shirt', 'jeans'];
/* @customer @fact — a customer fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @customer @fact — refuses more than 10 phones, or one that is not 7 to 15 digits */
function phonesError(ph) {
  if (!Array.isArray(ph) || ph.length > 10) return 'phones is a list of up to 10';
  for (let i = 0; i < ph.length; i++) { const d = String((ph[i] && ph[i].number) || '').replace(/\D/g, ''); if (d.length < 7 || d.length > 15) return 'phone ' + (i + 1) + ' is not a phone number'; }
  return null;
}
/* @customer @sms @fact — the wrong-number flag is exactly {number, ts, why}, or null to clear it */
function phoneFixError(v) {
  if (v === null) return null;
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some(function (x) { return ['number', 'ts', 'why'].indexOf(x) < 0; })) return 'phoneFix is {number, ts, why}';
  if (!(typeof v.number === 'string' && /^\d{0,15}$/.test(v.number)) || !(Number.isInteger(v.ts) && v.ts >= 0) || !(typeof v.why === 'string' && v.why.length <= 80)) return 'phoneFix is a number, a time and a short why';
  return null;
}
const STMT_VIA = ['email', 'print'];
/* @customer @ar @fact — the statement records */
function stmtsError(v) {
  if (!Array.isArray(v) || v.length > 6) return 'stmts is a list of up to 6 statement records';
  for (let i = 0; i < v.length; i++) { const s = v[i];
    if (!s || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).some(function (x) { return ['at', 'cents', 'end', 'label', 'orderIds', 'via'].indexOf(x) < 0; })) return 'a statement record is {at, cents, end, label, orderIds, via}';
    if (s.via != null && STMT_VIA.indexOf(s.via) < 0) return 'a statement record went out by email or print';
    if (!(Number.isInteger(s.at) && s.at > 0) || !(Number.isInteger(s.cents) && Math.abs(s.cents) <= 1e9) || !(s.end == null || (Number.isInteger(s.end) && s.end > 0))) return 'a statement record has a time, an amount in cents and a period end (or none)';
    if (!(s.label == null || (typeof s.label === 'string' && s.label.length <= 60))) return 'a statement record\'s label is short text';
    if (!Array.isArray(s.orderIds) || s.orderIds.length > 300 || !s.orderIds.every(function (id) { return isStr(id, 64); })) return 'a statement record lists up to 300 order ids';
  }
  return null;
}
const STMT_LOG_VIA = { 'Statement printed': 'print', 'Statement emailed': 'email' }, STMT_HUB = 'hub-services';
/* @customer @ar @fold — a statement list as the fold keeps it */
function stmtsFold(was, list, e) {
  const p = (e && e.payload) || {}, held = Object.create(null), hub = !!e && e.station === STMT_HUB;
  (was || []).forEach(function (s) { if (s && s.at) held[s.at + '|' + s.end] = s; });
  const logVia = (p.log && STMT_LOG_VIA[p.log.type]) || null, own = function (v) { return STMT_VIA.indexOf(v) >= 0 ? v : null; };
  return (list || []).map(function (s) {
    const r = JSON.parse(JSON.stringify(s)), old = held[s.at + '|' + s.end]; delete r.via; delete r.by;
    const via = old ? (old.via || own(s.via)) : (own(s.via) || logVia || (hub ? 'email' : null)), by = old ? (old.by || null) : ((e && e.actor) || (hub ? 'hub' : null));
    if (via) r.via = via; if (by) r.by = String(by);
    return r;
  });
}
/* @customer @log @fact — the log line an edit carries */
function logError(l) { return (l == null || (l && typeof l === 'object' && !Array.isArray(l) && isStr(l.type, 60) && (l.detail == null || (typeof l.detail === 'string' && l.detail.length <= 300)))) ? null : 'log is {type, detail}'; }
/* @customer @fact — the one list of what each customer field may hold */
function fieldError(k, v) {
  if (TEXT_FIELDS[k]) return (v === '' || isStr(v, TEXT_FIELDS[k])) ? null : k + ' is text up to ' + TEXT_FIELDS[k];
  if (BOOL_FIELDS.indexOf(k) >= 0) return typeof v === 'boolean' ? null : k + ' is true or false';
  if (NUM_FIELDS.indexOf(k) >= 0) return (v === 0 || (Number.isInteger(v) && v > 0)) ? null : k + ' is a time';
  if (k === 'store') return isStr(String(v == null ? '' : v), 8) ? null : 'store names a store';
  if (k === 'stop') return (Number.isInteger(v) && v >= 0 && v <= 9999) ? null : 'stop is a whole number';
  if (k === 'phones') return phonesError(v);
  if (k === 'textsOk') return (Array.isArray(v) && v.length <= 20 && v.every(function (d) { return typeof d === 'string' && /^\d{10}$/.test(d); })) ? null : 'textsOk lists ten-digit numbers';
  if (k === 'prefs') { if (!v || typeof v !== 'object' || Array.isArray(v)) return 'prefs is a set of preferences'; const ks = Object.keys(v); for (let i = 0; i < ks.length; i++) { if (PREF_KEYS.indexOf(ks[i]) < 0) return 'not a preference: ' + ks[i]; if (typeof v[ks[i]] !== 'string' || v[ks[i]].length > 60) return ks[i] + ' is a short word'; } return null; }
  if (k === 'reminders') return (Array.isArray(v) && v.length <= 20 && v.every(function (t) { return typeof t === 'string' && t.length > 0 && t.length <= 500; })) ? null : 'reminders is a list of short notes';
  if (k === 'phoneFix') return phoneFixError(v);
  if (k === 'stmts') return stmtsError(v);
  return 'not a customer field: ' + k;
}
/* @customer @store */
function storeNeeded(s) { return (s == null || String(s).trim() === '' || !(Number(s) > 0)) ? 'a customer needs a main store' : null; }
registry.registerType('customer.created', { creates: ['custId'], aggregate: AGG, tier: 'immediate',
  admit: function (p) { return storeNeeded(p.store); },
  doc: 'A new customer. payload {custId, first?, last?, business?, phones: [{number, text?, label?, primary?}], store?, email?, address?, route?, stop?, isAccount?, isBusiness?, noText?, alwaysPickup?}. A name or a business is required.',
  validate: function (p) {
    if (!isStr(p.custId)) return 'custId is required';
    if (!isStr(String(p.first || '').trim(), 60) && !isStr(String(p.last || '').trim(), 60) && !isStr(String(p.business || '').trim(), 100)) return 'a customer needs a name or a business';
    if (p.src != null && !isStr(p.src, 120)) return 'src is a short provenance note';
    if (p.lines != null && !(Array.isArray(p.lines) && p.lines.length <= 300 && p.lines.every(function (x) { return /^[0-9a-z]{14}$/.test(x); }))) return 'lines are the marks of the other lines of the file this customer came from';
    if (p.textsOk != null) return 'textsOk is said by the owner, on a customer already on file';
    const keys = Object.keys(p).filter(function (k) { return k !== 'custId' && k !== 'src' && k !== 'lines'; });
    for (let i = 0; i < keys.length; i++) { if (p[keys[i]] == null) continue; const bad = fieldError(keys[i], p[keys[i]]); if (bad) return bad; }
    return null; } });
registry.registerType('customer.edited', { aggregate: AGG, tier: 'immediate',
  admit: function (p) { return (p.set && typeof p.set === 'object' && 'store' in p.set) ? storeNeeded(p.set.store) : null; },
  doc: 'Fields changed. payload {custId, set: {field: value}, log? {type, detail}}. Only the fields named change; the latest edit of each field wins.',
  validate: function (p) {
    if (!isStr(p.custId)) return 'custId is required'; if (!p.set || typeof p.set !== 'object' || Array.isArray(p.set) || !Object.keys(p.set).length) return 'set names at least one field';
    if (logError(p.log)) return logError(p.log);
    const keys = Object.keys(p.set); for (let i = 0; i < keys.length; i++) { const bad = fieldError(keys[i], p.set[keys[i]]); if (bad) return bad; } return null; } });
registry.registerType('customer.retired', { aggregate: AGG, tier: 'immediate',
  doc: 'No longer active — never deleted. payload {custId, reason, mergedInto?, back?}.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isStr(p.reason, 200)) return 'retiring needs a reason'; if (p.back != null && (p.back !== true || p.mergedInto != null)) return 'back is true, and never on a merge'; if (p.mergedInto != null && !isStr(p.mergedInto)) return 'mergedInto names a customer'; return null; } });

const INC = {
  /* @customer @fold — no customer held yet, no note */
  init: function () { return { customers: new Map(), notes: [] }; },
  /* @customer @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {}, customers = s.customers;
    if (e.type === 'customer.created') {
      if (customers.has(p.custId)) return;
      const c = { id: p.custId, retired: false, mergedInto: null, phones: [] };
      Object.keys(p).forEach(function (k) { if (k !== 'custId' && k !== 'src' && p[k] != null) c[k] = k === 'stmts' ? stmtsFold(null, p[k], e) : JSON.parse(JSON.stringify(p[k])); });
      customers.set(p.custId, c); return;
    }
    const c = customers.get(p.custId);
    if (!c) { s.notes.push({ kind: 'orphan', eventId: e.id, why: 'a ' + e.type + ' names customer ' + p.custId + ' that this copy does not hold' }); return; }
    if (e.type === 'customer.edited') { Object.keys(p.set).forEach(function (k) { c[k] = k === 'stmts' ? stmtsFold(c.stmts, p.set[k], e) : JSON.parse(JSON.stringify(p.set[k])); }); return; }
    if (e.type === 'customer.retired' && p.back === true) { if (c.retired && !c.mergedInto) { c.retired = false; delete c.retiredReason; } return; }
    if (e.type === 'customer.retired') { c.retired = true; c.retiredReason = p.reason; c.mergedInto = p.mergedInto || null; }
  },
  /* @customer @fold — every customer in the order first created, and the held notes, as fold() has always answered */
  view: function (s) { return { customers: Array.from(s.customers.values()), notes: s.notes.slice() }; }
};
/* @customer @fold — every customer in the one total order */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
/* @customer @fold — a customer's only conflict */
function detectConflicts(events) { return fold(events).notes; }
/* @customer — a held customer fact in words a person reads */
function describe(d) {
  if (d.kind === 'orphan') return { kind: 'customers-orphan', note: 'Held: ' + d.why + '. It applies once the customer arrives.' };
  return { kind: 'customers-' + String(d.kind || 'note'), note: String(d.why || 'a customer question') };
}
/* @customer — a phone number cut to its last 10 digits, so formatting and a leading 1 never make two numbers differ */
function digits(n) { return String(n || '').replace(/\D/g, '').slice(-10); }
/* @customer — the name a customer goes by, for the same-customer-twice rule */
function twinName(c) {
  const norm = function (s) { return String(s == null ? '' : s).replace(/[‘’ʼ]/g, '\'').trim().toLowerCase().replace(/\s+/g, ' '); };
  const biz = c && c.isBusiness ? norm(c.business) : '';
  return biz || norm(((c && c.first) || '') + ' ' + ((c && c.last) || ''));
}
/* @customer — every number a customer is reached at, cut to its last 10 digits */
function twinPhones(c) {
  const out = []; [c && c.phone].concat(((c && c.phones) || []).map(function (p) { return p && p.number; })).forEach(function (n) { const d = digits(n); if (d.length >= 7 && out.indexOf(d) < 0) out.push(d); });
  return out;
}
/* @customer — the active customers */
function twinsOf(list, cand, exceptId) {
  const nm = twinName(cand), ph = twinPhones(cand); if (!nm || !ph.length) return [];
  return (list || []).filter(function (x) { return x && x.id !== exceptId && !x.retired && !x.mergedInto && twinName(x) === nm && twinPhones(x).some(function (d) { return ph.indexOf(d) >= 0; }); });
}
/* @customer — the twins a change would MAKE */
function twinsMade(list, now, after, exceptId) {
  const had = now ? twinsOf(list, now, exceptId).map(function (x) { return x.id; }) : [];
  return twinsOf(list, after, exceptId).filter(function (x) { return had.indexOf(x.id) < 0; });
}
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: detectConflicts, describe: describe,
  doc: 'Who they are and how to reach them. Created once, edited field by field (latest wins), retired never deleted. A shared phone number is normal and never merged or flagged — but the same NAME with a shared phone is one customer twice: every form refuses to make it, and the hub tells the owner if one arrives.' });

module.exports = { fold: fold, detectConflicts: detectConflicts, describe: describe, digits: digits, twinName: twinName, twinPhones: twinPhones, twinsOf: twinsOf, twinsMade: twinsMade, AGG: AGG, TEXT_FIELDS: TEXT_FIELDS, BOOL_FIELDS: BOOL_FIELDS, NUM_FIELDS: NUM_FIELDS };
