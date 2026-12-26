'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'garments';
/* @garment @fact — a garment fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @garment @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
registry.registerType('garment.set', { aggregate: AGG, tier: 'immediate',
  doc: 'What the shop knows about a heat-seal tag, set whole. payload {hsl, desc?, brand?, color?, pattern?, priceId?, custId?, follows?: [{upId, name, cents}], prefOff?: [upId], src?}.',
  validate: function (p) {
    if (!isStr(p.hsl, 16)) return 'hsl names the tag';
    if (!optStr(p.desc, 200) || !optStr(p.brand, 80) || !optStr(p.color, 80) || !optStr(p.pattern, 80) || !optStr(p.priceId, 64) || !optStr(p.custId, 64) || !optStr(p.src, 120)) return 'a garment field is too long';
    if (p.follows != null && (!Array.isArray(p.follows) || p.follows.length > 20 || !p.follows.every(function (f) { return f && isStr(f.upId, 64) && isStr(f.name, 80) && Number.isInteger(f.cents); }))) return 'follows lists the charges that follow the garment';
    if (p.prefOff != null && (!Array.isArray(p.prefOff) || p.prefOff.length > 20 || !p.prefOff.every(function (x) { return isStr(x, 64); }))) return 'prefOff lists refused preference charges';
    return null; } });
registry.registerType('garment.setupFee', { aggregate: AGG, tier: 'immediate',
  doc: 'The one-time HSL setup fee on a tag: on — charged (the garment is stamped with when, and the order that paid); off — the charge was taken back off, so the tag can be charged it again. payload {hsl, on, at? (when charged, ms), order?, log?: {type, detail}, src?}.',
  validate: function (p) {
    if (!isStr(p.hsl, 16)) return 'hsl names the tag';
    if (typeof p.on !== 'boolean') return 'on says whether the fee is now paid (true) or released (false)';
    if (p.on && !(Number.isInteger(p.at) && p.at > 0)) return 'at is when the fee was charged';
    if (!optStr(p.order, 40) || !optStr(p.src, 120)) return 'a setup-fee field is too long';
    if (p.log != null && (typeof p.log !== 'object' || !isStr(p.log.type, 80) || !optStr(p.log.detail, 300))) return 'log is the activity line, in the older system\'s words';
    return null; } });
registry.registerType('garment.retagged', { aggregate: AGG, tier: 'immediate',
  doc: 'A garment re-sealed or its number typed wrong: its record moves to the new number, owner, charges and all. payload {old, new}.',
  validate: function (p) { if (!isStr(p.old, 16) || !isStr(p.new, 16)) return 'old and new name the tags'; return null; } });
const KEYS = ['desc', 'brand', 'color', 'pattern', 'priceId', 'custId', 'follows', 'prefOff'];
const FEE_KEYS = ['setupFeeAt', 'setupFeeOrder'];
const INC = {
  /* @garment @fold — no tag known yet */
  init: function () { return { byHsl: new Map() }; },
  /* @garment @fold — one fact */
  step: function (s, e) { const p = e.payload || {}, byHsl = s.byHsl;
    if (e.type === 'garment.retagged') { const was = byHsl.get(p.old); if (was) { byHsl.delete(p.old); was.hsl = p.new; byHsl.set(p.new, was); } return; }
    if (e.type === 'garment.setupFee') { let fg = byHsl.get(p.hsl); if (!fg) { if (!p.on) return; fg = { hsl: p.hsl }; byHsl.set(p.hsl, fg); }
      if (p.on) { fg.setupFeeAt = p.at; fg.setupFeeOrder = p.order || ''; } else { delete fg.setupFeeAt; delete fg.setupFeeOrder; } return; }
    const g = { hsl: p.hsl }; KEYS.forEach(function (k) { if (p[k] != null) g[k] = JSON.parse(JSON.stringify(p[k])); });
    const prev = byHsl.get(p.hsl); if (prev) FEE_KEYS.forEach(function (k) { if (prev[k] != null) g[k] = prev[k]; });
    byHsl.set(p.hsl, g); },
  /* @garment @fold — the book of tags as fold() has always answered it */
  view: function (s) { return { byHsl: s.byHsl, count: s.byHsl.size, notes: [] }; }
};
/* @garment @fold — each tag's latest record, moved whole on a re-tag */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
/* @garment — the shop's record for one tag */
function of(book, hsl) { return (book && book.byHsl && book.byHsl.get(String(hsl || '').trim())) || null; }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'garments-note', note: String((d && d.why) || 'a garment question') }; },
  doc: 'What the shop knows about each heat-seal tag, so a returning garment fills itself in. Set whole, latest wins; never a preference-derived charge.' });
module.exports = { fold: fold, of: of, AGG: AGG, KEYS: KEYS, FEE_KEYS: FEE_KEYS };
