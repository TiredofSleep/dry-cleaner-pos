/* @fact @order @detail — what an order fact must look like (src/orders/01-checks.js) */
'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'orders';
const ALT_SPOT = '🧵 Out to Alterations';
const RANK = { received: 1, detailed: 2, inprocess: 3, assembled: 4, ready: 5, pickedup: 6 };
const MAX_CENTS = 10000000;
/* @order @fact — an order fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @order @fact — a whole number from lo to hi, or refused */
function isInt(v, lo, hi) { return Number.isInteger(v) && v >= lo && v <= hi; }
/* @order @fact — a date written YYYY-MM-DD */
function isDate(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v); }
/* @order — cents as a person reads them, a minus sign kept */
function dollars(c) { return (c < 0 ? '-' : '') + '$' + (Math.abs(c) / 100).toFixed(2); }
const needOrder = function (p) { return isStr(p.orderId) ? null : 'orderId is required'; };
/* @order @clock @fact — refuses a happenedAt that is not a time in ms */
function happenedErr(p) { return (p.happenedAt == null || isInt(p.happenedAt, 1, 8.64e15)) ? null : 'happenedAt is a time (ms)'; }
/* @order @clock — when it happened */
function happened(p, e) { return (Number.isInteger(p.happenedAt) && p.happenedAt > 0 && p.happenedAt <= e.at) ? p.happenedAt : e.at; }

const ORDER_KINDS = ['press', 'express', 'washfold', 'household'];
/* @order @fact @permission — why a NEW fact's order kind is refused, or null */
function kindRefusal(k) { return (k == null || k === '' || ORDER_KINDS.indexOf(k) >= 0) ? null : 'kind is one of ' + ORDER_KINDS.join(', ') + ''; }
registry.registerType('order.received', { creates: ['orderId', 'number'], aggregate: AGG, tier: 'immediate',
  admit: function (p) { return kindRefusal(p.kind); },
  doc: 'Quick intake. payload {orderId, number, custId, store, pieces, promise?, rush?, alterations?, comments?, happenedAt?, log? {type, detail}}. key = orderId.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.number, 32)) return 'number is required'; if (!isStr(p.custId)) return 'custId is required';
    if (p.parentId != null && !isStr(p.parentId)) return 'parentId names the order this bag came from';
    if (p.bagOf != null && !isStr(p.bagOf, 40)) return 'bagOf is the drop-off number a bag came from';
    if (p.kind != null && !(typeof p.kind === 'string' && p.kind.length <= 20)) return 'kind is a short word';
    if (p.log != null && !(typeof p.log === 'object' && !Array.isArray(p.log) && isStr(p.log.type, 60) && (p.log.detail == null || (typeof p.log.detail === 'string' && p.log.detail.length <= 300)))) return 'log is the older system\'s activity line {type, detail}';
    if (!isStr(String(p.store == null ? '' : p.store), 8)) return 'store is required'; if (!isInt(p.pieces, 0, 999)) return 'pieces must be a whole number';
    if (p.promise != null && !isDate(p.promise)) return 'promise is a YYYY-MM-DD date'; return happenedErr(p); } });
/* @order @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
/* @detail @price @fact — one priced piece */
function lineErr(l, n) {
  if (!l || !isInt(l.cents, 0, MAX_CENTS)) return 'line ' + n + ': cents must be whole cents';
  if (!optStr(l.desc, 200)) return 'line ' + n + ': desc is text';
  if (l.baseCents != null && !isInt(l.baseCents, 0, MAX_CENTS)) return 'line ' + n + ': baseCents must be whole cents';
  if (l.upcharges != null) {
    if (!Array.isArray(l.upcharges) || l.upcharges.length > 30) return 'line ' + n + ': upcharges is a list';
    for (let j = 0; j < l.upcharges.length; j++) { const u = l.upcharges[j];
      if (!u || !isStr(u.name, 80) || !isInt(u.cents, -MAX_CENTS, MAX_CENTS) || !optStr(u.upId, 64) || !optStr(u.reason, 200) || (u.qty != null && !isInt(u.qty, 1, 600)) || (u.byPref != null && typeof u.byPref !== 'boolean')) return 'line ' + n + ': upcharge ' + (j + 1) + ' needs a name and whole cents'; }
  }
  if (l.baseCents != null && l.baseCents + (l.upcharges || []).reduce(function (t, u) { return t + u.cents; }, 0) !== l.cents) return 'line ' + n + ': its price and its upcharges do not add up to its total';
  if (!optStr(l.priceId, 64) || !optStr(l.service, 60) || !optStr(l.hsl, 16) || !optStr(l.brand, 80) || !optStr(l.color, 80) || !optStr(l.pattern, 80) || !optStr(l.note, 300)) return 'line ' + n + ': a detail field is too long';
  if (l.pieces != null && !isInt(l.pieces, 0, 50)) return 'line ' + n + ': pieces is 0..50';
  if (l.wfLbs != null && !(typeof l.wfLbs === 'number' && l.wfLbs >= 0 && l.wfLbs <= 1000)) return 'line ' + n + ': wfLbs is a weight';
  if (l.photos != null && !(Array.isArray(l.photos) && l.photos.length <= 5 && l.photos.every(function (x) { return typeof x === 'string' && /^(ph_[a-z0-9]+|[0-9a-f]{32})\.(jpg|png)$/i.test(x); }))) return 'line ' + n + ': photos lists up to five photo ids';
  if (l.wfLoad != null && typeof l.wfLoad !== 'boolean') return 'line ' + n + ': wfLoad is true or false';
  if (!optStr(l.wfNote, 200)) return 'line ' + n + ': the wash & fold note is too long';
  if (!optStr(l.lineId, 40)) return 'line ' + n + ': lineId is a short id';
  if (l.happyBag != null && typeof l.happyBag !== 'boolean') return 'line ' + n + ': happyBag is true or false';
  if (l.noTag != null && typeof l.noTag !== 'boolean') return 'line ' + n + ': noTag is true or false';
  if (l.prefOff != null && (!Array.isArray(l.prefOff) || l.prefOff.length > 20 || !l.prefOff.every(function (x) { return isStr(x, 64); }))) return 'line ' + n + ': prefOff lists refused preference charges';
  if (l.issue != null && (typeof l.issue !== 'object' || !isStr(l.issue.note, 300) || (l.issue.done != null && typeof l.issue.done !== 'boolean') || (l.issue.by != null && typeof l.issue.by !== 'string') || (l.issue.ts != null && !isInt(l.issue.ts, 0, 8.64e15)))) return 'line ' + n + ': an issue needs a note';
  if (l.stains != null && (!Array.isArray(l.stains) || l.stains.length > 20 || !l.stains.every(function (x) { return x && optStr(x.note, 300) && (x.notRemoved == null || typeof x.notRemoved === 'boolean'); }))) return 'line ' + n + ': stains lists spots and damage ({note, notRemoved})';
  { const sb = detailStampErr(l, n); if (sb) return sb; }
  { const rb = redoErr(l, n); if (rb) return rb; }
  { const tb = typedErr(l, n); if (tb) return tb; }
  return null;
}
/* @detail @price @fact */
function redoErr(l, n) {
  if (l.redo != null && l.redo !== true) return 'line ' + n + ': redo is true or absent';
  if (l.redoWhy != null && (l.redo !== true || !isStr(l.redoWhy, 80))) return 'line ' + n + ': redoWhy is the short reason of a Redo (up to 80 characters), only on a Redo';
  if (l.redo === true && (l.cents !== 0 || (l.baseCents != null && l.baseCents !== 0) || (l.upcharges || []).some(function (u) { return u.cents !== 0; }))) return 'line ' + n + ': a Redo is no charge — its price and every upcharge on it are $0.00';
  if (l.redo === true && !isStr(l.redoBy, 60)) return 'line ' + n + ': a Redo names the manager or owner who approved it (redoBy)';
  if (l.redo !== true && (l.redoBy != null || l.redoByName != null)) return 'line ' + n + ': redoBy / redoByName name who approved a Redo, only on a Redo';
  if (!optStr(l.redoByName, 80)) return 'line ' + n + ': redoByName is the approver\'s name (up to 80 characters)';
  return null;
}
/* @detail @price @fact */
function typedErr(l, n) {
  if (l.typedBy == null && l.typedByName == null && l.typedWhy == null && l.typedWas == null) return null;
  if (l.redo === true) return 'line ' + n + ': a Redo has no typed price';
  if (!isStr(l.typedBy, 60) || !isStr(l.typedWhy, 80) || !String(l.typedWhy).trim() || !isInt(l.typedWas, 0, MAX_CENTS) || !optStr(l.typedByName, 80)) return 'line ' + n + ': a price typed by hand says who allowed it, why (up to 80 characters) and the price it had';
  if (!isInt(l.baseCents, 1, 100000)) return 'line ' + n + ': a price typed by hand is from $0.01 to $1,000';
  return null;
}
/* @detail @fact — who detailed a piece and when */
function detailStampErr(l, n) {
  if (!optStr(l.detailBy, 64) || !optStr(l.detailByName, 80)) return 'line ' + n + ': who detailed it is a short id and a name';
  if (l.detailAt != null && !isInt(l.detailAt, 0, 8.64e15)) return 'line ' + n + ': detailAt is a time';
  return null;
}
const ADJ_BASES = ['flat', 'percent', 'manual', 'stack'];
/* @detail @price @fact — one order adjustment */
function adjErr(a, n) {
  if (!a || !isStr(a.name, 80) || !isInt(a.cents, -MAX_CENTS, MAX_CENTS)) return 'adjustment ' + n + ' needs a name and whole cents';
  if (a.basis != null && ADJ_BASES.indexOf(a.basis) < 0) return 'adjustment ' + n + ': basis is flat, percent or manual';
  if (a.percent != null && !(typeof a.percent === 'number' && a.percent >= -100 && a.percent <= 100)) return 'adjustment ' + n + ': percent is -100..100';
  if (!optStr(a.upId, 64) || !optStr(a.reason, 200)) return 'adjustment ' + n + ': a note is too long';
  return null;
}
const LINE_FIELDS = ['desc', 'cents', 'baseCents', 'upcharges', 'priceId', 'service', 'pieces', 'hsl', 'brand', 'color', 'pattern', 'wfLbs', 'note', 'lineId', 'happyBag', 'prefOff', 'issue', 'stains', 'wfLoad', 'wfNote', 'photos', 'noTag'];
LINE_FIELDS.push('detailBy', 'detailByName', 'detailAt');
LINE_FIELDS.push('redo', 'redoWhy');
LINE_FIELDS.push('typedBy', 'typedByName', 'typedWhy', 'typedWas');
LINE_FIELDS.push('redoBy', 'redoByName');
const ADJ_FIELDS = ['name', 'cents', 'basis', 'percent', 'upId', 'reason'];
/* @order @fold — only the named fields of a record, deep-copied, so a fold never shares an object with a fact */
function keep(x, fields) { const o = {}; fields.forEach(function (k) { if (x[k] != null) o[k] = JSON.parse(JSON.stringify(x[k])); }); return o; }
/* @detail @fold @shadow — what the fold keeps of a detail */
function detailView(p) { return { lines: (p.lines || []).map(function (l) { return Object.assign({ desc: '' }, keep(l, LINE_FIELDS)); }), adjustments: (p.adjustments || []).map(function (a) { return keep(a, ADJ_FIELDS); }), taxCents: p.taxCents }; }
/* @detail @price @fact — the one check for a priced set of pieces */
function detailErr(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.lines) || p.lines.length > 500) return 'lines is a list';
  for (let i = 0; i < p.lines.length; i++) { const bad = lineErr(p.lines[i], i + 1); if (bad) return bad; }
  const adj = p.adjustments || []; if (!Array.isArray(adj)) return 'adjustments is a list';
  for (let i = 0; i < adj.length; i++) { const bad = adjErr(adj[i], i + 1); if (bad) return bad; }
  if (p.taxRate != null && !(typeof p.taxRate === 'number' && p.taxRate >= 0 && p.taxRate <= 0.25)) return 'taxRate is a rate between 0 and 0.25';
  if (!isInt(p.taxCents, 0, MAX_CENTS)) return 'taxCents must be whole cents';
  const total = p.lines.reduce(function (t, l) { return t + l.cents; }, 0) + adj.reduce(function (t, a) { return t + a.cents; }, 0) + p.taxCents;
  if (total < 0) return 'the total cannot be below zero';
  return null;
}
/* @order @money @price — the hub's backstop */
function doubledPercent(adj) { const seen = Object.create(null); for (const a of (adj || [])) { if (!a || a.basis !== 'percent') continue; const pc = Number(a.percent), k1 = a.upId ? 'id:' + a.upId : null, k2 = pc > 0 ? 'nm:' + String(a.name || '').toLowerCase().replace(/[^a-z0-9]/g, '') + '@' + pc : null; if ((k1 && seen[k1]) || (k2 && seen[k2])) return 'the order charge "' + String(a.name || '') + '" is on this order twice — a percent charge is charged once'; if (k1) seen[k1] = true; if (k2) seen[k2] = true; } return null; }
registry.registerType('order.detailed', { aggregate: AGG, tier: 'immediate',
  doc: 'Detail: the station priced it. payload {orderId, lines: [{desc, cents, baseCents?, upcharges?: [{name, cents, upId?, qty?, reason?}], priceId?, service?, pieces?, hsl?, brand?, color?, pattern?, wfLbs?, lineId?, happyBag?, noTag? (meant to have no tag — a bulk add), detailBy?, detailByName?, detailAt? (who detailed the piece and when), redo? (true — a Redo, no charge: its cents, baseCents and every upcharge 0), redoWhy? (its short reason, up to 80 characters), redoBy (on a Redo: the id of the manager or owner who approved it — fix round; a new Redo whose approver may not is refused by the hub), redoByName? (their name)}], adjustments?: [{name, cents (±), basis?, percent?, upId?, reason?}], taxCents, taxRate?, atIntake? (priced at the counter — a weighed wash & fold — so the status stays received), record? (true: the pieces the older system kept on a ticket it voided before the copy took them — the PIECES ONLY, set once, on an order with none; nothing moves, nothing is priced), splitParent? (true: a drop-off ALREADY SPLIT into its bags, its own record re-priced — the price it shows, nothing else: its status, its bags and their money never move; on an order that is not split it is a note, never a detail), setFix? ({was: cents, readyAt?: ms} — a Ready ticket re-priced at Detail, the total it had: the Activity log says so; readyAt: the rack it was priced on, so the hub refuses one racked again since)}. The fold adds, never re-prices.',
  admit: function (p) { return doubledPercent(p.adjustments); },
  validate: function (p) { return needOrder(p) || detailErr(p) || ((p.atIntake == null || typeof p.atIntake === 'boolean') ? null : 'atIntake is true or false') || ((p.record == null || p.record === true) ? null : 'record is true or absent') || ((p.splitParent == null || p.splitParent === true) ? null : 'splitParent is true or absent') || ((p.setFix == null || (p.setFix && typeof p.setFix === 'object' && Number.isInteger(p.setFix.was) && p.setFix.was >= 0 && p.setFix.was <= MAX_CENTS)) ? null : 'setFix is {was: the cents the ticket had}'); } });
registry.registerType('order.scanned', { aggregate: AGG, tier: 'immediate',
  doc: 'A piece scanned into its bay at assembly. payload {orderId, lineId, bay (the bay the station showed; 0 = not recorded)}. An order with no bay takes this one; two orders holding one bay go to a person.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.lineId, 40)) return 'lineId names the piece'; if (!isInt(p.bay, 0, 9999)) return 'bay is a whole number'; return happenedErr(p); } });
registry.registerType('order.unscanned', { aggregate: AGG, tier: 'immediate',
  doc: 'A scanned piece taken back out of the bay before it was bagged. payload {orderId, lineId, undo? (true: a person\'s one-piece undo — the older system asmUnscan — on the Activity log; a reset or a bay move leaves it off)}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); return isStr(p.lineId, 40) ? null : 'lineId names the piece'; } });
registry.registerType('order.started', { aggregate: AGG, tier: 'immediate',
  doc: 'Assembly began on this order — for an order whose scans this copy never saw (the shadow feed). payload {orderId, bay?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); return (p.bay == null || isInt(p.bay, 0, 9999)) ? happenedErr(p) : 'bay is a whole number'; } });
registry.registerType('order.assembled', { aggregate: AGG, tier: 'immediate',
  doc: 'Assembled — a bag that came from the older system, or an order finished whole. payload {orderId, bay?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); return (p.bay == null || isInt(p.bay, 0, 9999)) ? happenedErr(p) : 'bay is a whole number'; } });
registry.registerType('order.bay', { aggregate: AGG, tier: 'immediate',
  doc: 'The order\'s assembly bay, set directly (the shadow feed keeping the older system\'s bays; a person moving an order). payload {orderId, bay (0 = it holds none)}. Bay 0 gives the bay back only while no piece of the order is scanned onto it: otherwise the order keeps it and a person is told.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); return isInt(p.bay, 0, 9999) ? null : 'bay is a whole number (0 = none)'; } });
registry.registerType('order.reminder', { creates: ['reminderId'], aggregate: AGG, tier: 'immediate', doc: 'A reminder on an order. payload {orderId, reminderId, text, auto?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.reminderId, 40)) return 'reminderId is required'; if (!isStr(p.text, 500)) return 'a reminder needs its text'; if (p.auto != null && typeof p.auto !== 'boolean') return 'auto is true or false'; return null; } });
registry.registerType('order.reminderDone', { aggregate: AGG, tier: 'immediate', doc: 'A reminder checked off (or back on), or put right. payload {orderId, reminderId, done, text? (its new words), removed? (true: taken off the ticket; done is then true, so a tablet that does not know the word shows it done), was? (the words it had, for the Activity log)}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.reminderId, 40)) return 'reminderId is required'; if (typeof p.done !== 'boolean') return 'done is true or false';
    if (p.text != null && (!isStr(p.text, 500) || !p.text.trim())) return 'a reminder needs its text'; if (p.removed != null && (p.removed !== true || p.done !== true || p.text != null)) return 'removed is true, on a reminder marked done, with no new words'; return p.was == null || isStr(p.was, 500) ? null : 'was is the words it had'; } });
const BAG_KINDS = ['garments', 'comforter', 'wf', 'manual', 'remainder'];
registry.registerType('order.bagged', { creates: ['bag.orderId', 'bag.number'], aggregate: AGG, tier: 'immediate',
  doc: 'A bag made at assembly becomes its OWN order. payload {orderId (the drop-off), bag: {orderId, number, kind: garments|comforter|wf|manual|remainder, lines, adjustments, taxCents, taxRate, promise?}, rest: {lines, adjustments, taxCents, taxRate}}. ONE fact, so a bag can never half-exist: the bag order is made, the drop-off keeps `rest`, and a drop-off left with nothing is a Split container. releaseBay? (true: the station saw nothing left in the bay — the bay goes back only if no piece left on the drop-off is scanned onto it when the fact folds).',
  validate: function (p) {
    if (needOrder(p)) return needOrder(p); const b = p.bag;
    if (!b || typeof b !== 'object') return 'bag is required'; if (!isStr(b.orderId)) return 'bag.orderId is required'; if (b.orderId === p.orderId) return 'a bag is a NEW order';
    if (!isStr(b.number, 40)) return 'bag.number is required'; if (BAG_KINDS.indexOf(b.kind) < 0) return 'bag.kind is ' + BAG_KINDS.join(', ');
    if (b.promise != null && !isDate(b.promise)) return 'bag.promise is a YYYY-MM-DD date';
    const bb = detailErr(b); if (bb) return 'bag: ' + bb; if (!b.lines.length) return 'a bag holds at least one piece';
    const rb = detailErr(p.rest); if (rb) return 'rest: ' + rb;
    if (p.releaseBay != null && typeof p.releaseBay !== 'boolean') return 'releaseBay is true or false';
    return happenedErr(p); } });
registry.registerType('order.happyBagReminded', { aggregate: AGG, tier: 'immediate', doc: 'The put-the-Happy-Bag-back popup was shown for this bag. payload {orderId (the bag), happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); return happenedErr(p); } });
const WORD_MAX = { desc: 200, brand: 80, color: 80, pattern: 80, note: 300 };
