'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'cards';
/* @card — the public face */
const TEXT = { brand: 20, last4: 4, exp: 7, label: 60, zip: 10, addedBy: 80, store: 8, via: 20, lastVerifyWhy: 80, verifiedBy: 60, lastDeclineWhy: 80, lastDeclineRef: 24 };
const TIMES = ['addedAt', 'verifiedAt', 'consentAt', 'lastDeclineAt'];
const BOOLS = ['default', 'unverified', 'noExp'];
const COUNTS = ['declines'];
const FACE_KEYS = Object.keys(TEXT).concat(TIMES, BOOLS, COUNTS);
/* @card — words that name a secret */
const SECRET_KEY = /token|account|pan$|^pan|cvv|cvc|cardnumber|^number$|secret|track/i;
/* @card @fact — a card fact's text field */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @card @fact — a card id is short plain text */
function isId(v) { return isStr(v, 64) && /^[A-Za-z0-9_.:-]+$/.test(v); }
/* @card — does anything in this payload look like a token or a card number? */
const REF_KEYS = ['lastDeclineRef'];
/* @card @fact — refuses a token or a card number anywhere in a payload */
function secretIn(x, depth) {
  if (depth > 4 || x == null) return null;
  if (typeof x === 'string') return /\d{12,}/.test(x.replace(/[\s-]/g, '')) ? 'a run of 12 or more digits (a card number or a token) is never written to the log' : null;
  if (typeof x !== 'object') return null;
  const ks = Object.keys(x);
  for (let i = 0; i < ks.length; i++) {
    if (SECRET_KEY.test(ks[i])) return '"' + ks[i] + '" is never written to the log — a card fact carries only the card\'s public face (the token lives in the hub\'s vault)';
    if (REF_KEYS.indexOf(ks[i]) >= 0) continue;
    const bad = secretIn(x[ks[i]], (depth || 0) + 1); if (bad) return bad;
  }
  return null;
}
/* @card — one public-face field */
function faceError(k, v, allowNull) {
  if (v == null) return allowNull ? null : k + ' is missing';
  if (TEXT[k]) { if (typeof v !== 'string' || v.length > TEXT[k]) return k + ' is text up to ' + TEXT[k]; if (k === 'last4' && !/^\d{0,4}$/.test(v)) return 'last4 is the last four digits'; return null; }
  if (TIMES.indexOf(k) >= 0) return (Number.isInteger(v) && v >= 0) ? null : k + ' is a time';
  if (BOOLS.indexOf(k) >= 0) return typeof v === 'boolean' ? null : k + ' is true or false';
  if (COUNTS.indexOf(k) >= 0) return (Number.isInteger(v) && v >= 0 && v <= 9999) ? null : k + ' is a count';
  return 'not part of a card\'s public face: ' + k;
}
/* @card @fact — what every card fact must pass first */
function baseError(p) {
  if (!p || typeof p !== 'object') return 'a payload is required';
  const s = secretIn(p, 0); if (s) return s;
  if (!isStr(p.custId)) return 'custId names the customer';
  if (!isId(p.cardId)) return 'cardId names the card (letters, digits, _ . : -)';
  if (p.src != null && !isStr(p.src, 120)) return 'src is a short provenance note';
  return null;
}
registry.registerType('card.added', { creates: ['cardId'], aggregate: AGG, tier: 'immediate',
  doc: 'A card saved on file — its PUBLIC FACE only (the token is in the hub\'s vault, keyed by cardId). payload {custId, cardId, brand, last4, exp?, label?, zip?, store?, addedBy?, addedAt?, default?, unverified?, verifiedAt?, verifiedBy?, consentAt?, via? (terminal|keyed|frame|link|v1), src?}. A token, an account or a card number is refused.',
  validate: function (p) {
    const b = baseError(p); if (b) return b;
    if (typeof p.last4 !== 'string') return 'last4 is required (the last four digits)';
    const ks = Object.keys(p).filter(function (k) { return ['custId', 'cardId', 'src'].indexOf(k) < 0; });
    for (let i = 0; i < ks.length; i++) { const bad = faceError(ks[i], p[ks[i]], false); if (bad) return bad; }
    return null; } });
registry.registerType('card.edited', { aggregate: AGG, tier: 'immediate',
  doc: 'A saved card\'s public face changed: verified by the bank, a refusal stamped, a billing ZIP… payload {custId, cardId, set: {field: value | null}, src?, log? {type, detail}}. Only the fields named change; null clears one. A new exp is the one the hub charges with.',
  validate: function (p) {
    const b = baseError(p); if (b) return b;
    if (!p.set || typeof p.set !== 'object' || Array.isArray(p.set) || !Object.keys(p.set).length) return 'set names at least one field';
    const ks = Object.keys(p.set); for (let i = 0; i < ks.length; i++) { if (ks[i] === 'default') return 'the default card is chosen with card.defaulted'; const bad = faceError(ks[i], p.set[ks[i]], true); if (bad) return bad; }
    if (p.log != null && !(typeof p.log === 'object' && isStr(p.log.type, 60) && isStr(p.log.detail, 300))) return 'log is the words for the Activity log';
    return null; } });
registry.registerType('card.defaulted', { aggregate: AGG, tier: 'immediate',
  doc: 'This card becomes the customer\'s default (the one a charge uses); every other card of theirs is not. payload {custId, cardId, src?}.',
  validate: function (p) { return baseError(p); } });
registry.registerType('card.removed', { aggregate: AGG, tier: 'immediate',
  doc: 'A saved card taken off file — retired, never deleted; the hub erases its token from the vault. payload {custId, cardId, reason, by?, src?}.',
  validate: function (p) { const b = baseError(p); if (b) return b; if (!isStr(p.reason, 200)) return 'removing a card needs a reason'; if (p.by != null && !isStr(p.by, 80)) return 'by is a name'; return null; } });

/* @card @customer @fold — a card filed under the customer it names now */
function fileUnder(s, c) { const k = c.custId; let a = s.ofCust.get(k); if (!a) { a = []; s.ofCust.set(k, a); } a.push(c); }
/* @card @customer @fold — a card taken out of the list of the customer it was filed under */
function unfile(s, k, c) { const a = s.ofCust.get(k), i = a ? a.indexOf(c) : -1; if (i >= 0) a.splice(i, 1); if (a && !a.length) s.ofCust.delete(k); }
const INC = {
  /* @card @fold — no card on file yet */
  init: function () { return { byId: new Map(), order: [], ofCust: new Map(), notes: [] }; },
  /* @card @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {}, byId = s.byId;
    if (e.type === 'card.added') {
      if (byId.has(p.cardId)) return;
      const c = { id: p.cardId, custId: p.custId, removed: false, at: e.at };
      FACE_KEYS.forEach(function (k) { if (p[k] != null) c[k] = p[k]; });
      byId.set(p.cardId, c); s.order.push(c); fileUnder(s, c); return;
    }
    const c = byId.get(p.cardId);
    if (!c) { s.notes.push({ kind: 'orphan', eventId: e.id, why: 'a ' + e.type + ' names card ' + p.cardId + ' that this copy does not hold' }); return; }
    if (e.type === 'card.edited') { const was = c.custId; Object.keys(p.set).forEach(function (k) { if (p.set[k] == null) delete c[k]; else c[k] = p.set[k]; }); if (p.set.exp) c.expAt = e.at;   if (c.custId !== was) { unfile(s, was, c); fileUnder(s, c); } return; }
    if (e.type === 'card.defaulted') { (s.ofCust.get(c.custId) || []).forEach(function (x) { if (x.custId === c.custId && !x.removed) x.default = (x.id === c.id); }); return; }
    if (e.type === 'card.removed') { c.removed = true; c.removedReason = p.reason; c.removedBy = p.by || ''; c.removedAt = e.at; c.default = false; }
  },
  /* @card @fold — {byId, byCust */
  view: function (s) {
    const byCust = Object.create(null), live = s.order.filter(function (c) { return !c.removed; });
    live.forEach(function (c) { (byCust[c.custId] = byCust[c.custId] || []).push(c); });
    return { byId: s.byId, byCust: byCust, list: live, removed: s.order.filter(function (c) { return c.removed; }), notes: s.notes.slice() };
  }
};
/* @card — the cards, folded in the one total order */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
/* @card @customer — give each customer record its live cards */
function attach(customers, cf) {
  const f = cf || { byCust: {} };
  (customers || []).forEach(function (c) { if (c) c.cards = (f.byCust[c.id] || []).map(function (x) { return face(x); }); });
  return customers;
}
/* @card — a card's public face, as a plain object */
function face(x) { const o = { id: x.id }; FACE_KEYS.forEach(function (k) { if (x[k] != null) o[k] = x[k]; }); return o; }
/* @card */
function v1Card(x) { const o = face(x); o.token = 'vault:' + x.id; o.default = !!x.default; return o; }
/* @card */
function handleOf(cardId) { return 'vault:' + String(cardId); }
/* @card — a vault handle back to its card id */
function cardIdOf(handle) { const m = /^vault:([A-Za-z0-9_.:-]{1,64})$/.exec(String(handle || '')); return m ? m[1] : ''; }
/* @card */
function faceOfV1(k) {
  const o = {}, s = function (v, n) { return String(v == null ? '' : v).slice(0, n); };
  o.brand = s(k.brand || 'Card', 20); o.last4 = s(k.last4, 4).replace(/\D/g, ''); o.default = !!k.default;
  ['exp', 'label', 'zip', 'addedBy', 'via', 'lastVerifyWhy', 'verifiedBy', 'lastDeclineWhy', 'lastDeclineRef'].forEach(function (f) { if (k[f] != null && String(k[f]) !== '') o[f] = s(k[f], TEXT[f]); });
  if (k.store != null && k.store !== '') o.store = s(k.store, 8);
  TIMES.forEach(function (f) { const n = Math.round(Number(k[f])); if (Number.isFinite(n) && n > 0) o[f] = n; });
  if (k.unverified) o.unverified = true; if (k.noExp) o.noExp = true;
  const d = Math.round(Number(k.declines)); if (Number.isFinite(d) && d > 0) o.declines = Math.min(9999, d);
  if (secretIn(o, 0)) { Object.keys(o).forEach(function (f) { if (REF_KEYS.indexOf(f) < 0 && typeof o[f] === 'string' && /\d{12,}/.test(o[f].replace(/[\s-]/g, ''))) o[f] = ''; }); }
  return o;
}
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function (events) { return fold(events).notes; },
  describe: function (d) { return { kind: 'cards-' + String((d && d.kind) || 'note'), note: String((d && d.why) || 'a saved card question') }; },
  doc: 'Cards on file — the PUBLIC FACE only (brand, last four, expiry, who added it, default, verified, removed). The tokens live in the hub\'s vault, never here; a payload that carries one is refused.' });

module.exports = { fold: fold, attach: attach, face: face, v1Card: v1Card, handleOf: handleOf, cardIdOf: cardIdOf, faceOfV1: faceOfV1, secretIn: secretIn, FACE_KEYS: FACE_KEYS, AGG: AGG };
