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
/* @order @fold @garment — words, corrections and bags on an order (src/orders/02-steps.js) */
/* @order @garment @fact */
function wordsErr(ws) { if (!Array.isArray(ws) || !ws.length || ws.length > 500) return 'words lists the pieces whose words change';
  for (let i = 0; i < ws.length; i++) { const w = ws[i]; if (!w || typeof w !== 'object' || !isStr(w.lineId, 40)) return 'words: each names its piece (lineId)'; const ks = Object.keys(w).filter(function (k) { return k !== 'lineId'; }); if (!ks.length) return 'words: each says what changes';
    for (let j = 0; j < ks.length; j++) { if (!Object.prototype.hasOwnProperty.call(WORD_MAX, ks[j])) return 'words: "' + ks[j] + '" is not a word of a piece'; if (typeof w[ks[j]] !== 'string' || w[ks[j]].length > WORD_MAX[ks[j]]) return 'words: ' + ks[j] + ' is text up to ' + WORD_MAX[ks[j]] + ' characters'; } }
  return null; }
/* @order @garment @fold */
function applyWords(o, ws) { ws.forEach(function (w) { (o.lines || []).forEach(function (l) { if (l.lineId !== w.lineId) return; Object.keys(WORD_MAX).forEach(function (k) { if (typeof w[k] !== 'string') return; if (w[k] || k === 'desc') l[k] = w[k]; else delete l[k]; }); }); }); }
/* @order @fact @invariant */
function setWasErr(p) { const w = p.was; if (w == null) return null; if (typeof w !== 'object' || Array.isArray(w) || !Object.keys(w).length) return 'was, when given, names what the fields were';
  for (const k in w) { if (!(k in p.set)) return 'was names "' + k + '", which this does not change'; if (k === 'rush' || k === 'alterations') { if (typeof w[k] !== 'boolean') return 'was.' + k + ' is true or false'; } else if (k === 'pieces') { if (!isInt(w[k], 0, 999)) return 'was.pieces is a count'; } else if (k === 'words') { const wb = wordsErr(w[k]); if (wb) return 'was: ' + wb; } else if (k === 'fulfill') { if (w[k] !== 'counter' && w[k] !== 'route') return 'was.fulfill is counter or route'; } else return 'was: "' + k + '" is not a field it keeps'; }
  return null; }
/* @order @fold @invariant */
function lateFix(s, o, p, e) {
  const x = p.set; if (!(p.was || x.words != null || x.rush != null || x.pieces != null)) return false;
  const bags = o.status === 'split' ? bagsOf(s, o) : null;
  const how = o.voided ? 'was voided' : o.status === 'pickedup' ? 'was picked up' : bags && x.words != null ? 'became bags' : bags && bags.n && !bags.open.length ? 'went home in its bags' : ''; if (!how) return false;
  const what = [['rush', 'the ⚡ Rush mark'], ['alterations', 'the ✂ Alterations mark'], ['pieces', 'the count of pieces'], ['fulfill', 'how it goes home'], ['words', 'the words of a piece']].filter(function (k) { return k[0] in x; }).map(function (k) { return k[1]; }).join(', ');
  s.notes.push({ kind: 'late-fix', eventId: e.id, orderId: o.id, how: how, why: what + ' on ' + o.number + ', changed on ' + e.station + ' after the ticket ' + how }); return true;
}
/* @order @bag @fold — every bag cut from a drop-off, and the bags cut from those */
function bagsOf(s, o) {
  const seen = Object.create(null), out = { open: [], n: 0 }; seen[o.id] = 1;
  (function walk(x) { (x.childOrders || []).concat(x.splitInto || []).forEach(function (id) { const b = seen[id] ? null : s.orders.get(id); if (!b) return; seen[id] = 1; if (b.status === 'split') return walk(b); out.n++; if (!b.voided && b.status !== 'pickedup') out.open.push(b); }); })(o);
  return out;
}
/* @order @bag @route @fold */
function bagsToo(s, o, p) { const set = {}, was = {}; if (p.was) ['fulfill', 'alterations', 'rush'].forEach(function (k) { if (k in p.was && k in p.set) { set[k] = p.set[k]; was[k] = p.was[k]; } }); if (Object.keys(set).length) bagsOf(s, o).open.forEach(function (b) { applySet(b, set, was); }); }
registry.registerType('order.set', { aggregate: AGG, tier: 'immediate', admit: function (p) { return (p.set && typeof p.set === 'object' && 'kind' in p.set) ? kindRefusal(p.set.kind) : null; },
  doc: 'Set a field on an order: payload {orderId, set: {bagOf?, alterations?, fulfill? (counter | route | null — how it goes home), stopNote? (for the driver), kind?, store?, laterPickup?, refundedLines?, rush?, pieces?, words?}, was?, happenedAt? (the copy from the older system: the older system\'s last change to the order, its _t)}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); const s = p.set; if (!s || typeof s !== 'object' || !Object.keys(s).length) return 'set names what changes';
    const ks = Object.keys(s); for (let i = 0; i < ks.length; i++) { if (ks[i] === 'words') { const wb = wordsErr(s.words); if (wb) return wb; } else if (ks[i] === 'rush') { if (typeof s.rush !== 'boolean') return 'rush is true or false'; } else if (ks[i] === 'pieces') { if (!isInt(s.pieces, 0, 999)) return 'pieces, the count taken in, is a whole number from 0 to 999'; } else if (ks[i] === 'bagOf') { if (s.bagOf !== null && !isStr(s.bagOf, 40)) return 'bagOf is the drop-off number'; } else if (ks[i] === 'alterations') { if (typeof s.alterations !== 'boolean') return 'alterations is true or false'; } else if (ks[i] === 'fulfill') { if (s.fulfill !== null && s.fulfill !== 'counter' && s.fulfill !== 'route') return 'fulfill is counter, route or null'; } else if (ks[i] === 'stopNote') { if (typeof s.stopNote !== 'string' || s.stopNote.length > 300) return 'stopNote is a short note'; } else if (ks[i] === 'deliverAfter') { if (s.deliverAfter !== null && !isDate(s.deliverAfter)) return 'deliverAfter is a run day (YYYY-MM-DD) or null'; } else if (ks[i] === 'prodDay') { if (s.prodDay !== null && !(typeof s.prodDay === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s.prodDay))) return 'prodDay is the day it counted toward production'; } else if (ks[i] === 'detailStore' || ks[i] === 'rungStore') { if (!(Number.isInteger(s[ks[i]]) && s[ks[i]] >= 1 && s[ks[i]] <= 99)) return ks[i] + ' is a store'; } else if (ks[i] === 'custId') { if (!isStr(s.custId)) return 'custId names the customer'; } else if (ks[i] === 'redoOf' || ks[i] === 'redoInto') { if (!isStr(s[ks[i]], 40)) return ks[i] + ' is a ticket number'; } else if (ks[i] === 'splitFrom') { if (s.splitFrom !== null && !isStr(s.splitFrom, 40)) return 'splitFrom is the ticket it came from'; } else if (ks[i] === 'splitTo') { if (!(Array.isArray(s.splitTo) && s.splitTo.length <= 50 && s.splitTo.every(function (x) { return isStr(x, 40); }))) return 'splitTo lists the tickets split off it'; } else if (ks[i] === 'childNumbers') { if (!(Array.isArray(s.childNumbers) && s.childNumbers.length <= 200 && s.childNumbers.every(function (x) { return isStr(x, 40); }))) return 'childNumbers lists the bags by number'; } else if (ks[i] === 'looseOk') { if (s.looseOk !== null && !(s.looseOk && typeof s.looseOk === 'object' && Number.isInteger(s.looseOk.at) && (s.looseOk.by == null || (typeof s.looseOk.by === 'string' && s.looseOk.by.length <= 60)))) return 'looseOk is who reviewed it and when'; } else if (ks[i] === 'readyTextHeldAt') { if (!(Number.isInteger(s.readyTextHeldAt) && s.readyTextHeldAt >= 0)) return 'readyTextHeldAt is a time'; } else if (ks[i] === 'store') { if (typeof s.store !== 'string' || !s.store.length || s.store.length > 8) return 'store names a store'; } else if (ks[i] === 'kind') { if (typeof s.kind !== 'string' || s.kind.length > 20) return 'kind is a short word'; } else if (ks[i] === 'remindersSent' || ks[i] === 'storageApplied') { if (!Array.isArray(s[ks[i]]) || s[ks[i]].length > 20 || !s[ks[i]].every(function (d) { return Number.isInteger(d) && d >= 0 && d <= 3650; })) return ks[i] + ' lists day marks'; } else if (ks[i] === 'laterPickup') { if (typeof s.laterPickup !== 'boolean') return 'laterPickup is true or false'; } else if (ks[i] === 'refundedLines') { if (!(Array.isArray(s.refundedLines) && s.refundedLines.length <= 500 && s.refundedLines.every(function (x) { return isStr(x, 64); }))) return 'refundedLines lists the pieces refunded'; } else return 'set: "' + ks[i] + '" is not a field this sets'; }
    const wasBad = setWasErr(p); if (wasBad) return wasBad;
    return happenedErr(p); } });
registry.registerType('order.unpaidReviewed', { aggregate: AGG, tier: 'immediate', doc: 'The owner has reviewed a release made unpaid. payload {orderId}.',
  validate: function (p) { return needOrder(p); } });
registry.registerType('order.driverCounted', { aggregate: AGG, tier: 'immediate', doc: 'The driver\'s count at the door. payload {orderId, bags, pieces, by?, expBags?, expPieces?, note?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isInt(p.bags, 0, 999) || !isInt(p.pieces, 0, 9999)) return 'bags and pieces are counts';
    if ((p.expBags != null && !isInt(p.expBags, 0, 999)) || (p.expPieces != null && !isInt(p.expPieces, 0, 9999))) return 'the expected counts are counts';
    if (!optStr(p.by, 80) || !optStr(p.note, 300)) return 'by and note are short text'; return happenedErr(p); } });
registry.registerType('order.unpaidRelease', { aggregate: AGG, tier: 'immediate', doc: 'Released unpaid at pickup. payload {orderId, cents, reason, initials?, followUpBy? (YYYY-MM-DD), review? (pending)}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!Number.isInteger(p.cents) || p.cents < 0) return 'cents is what was released owed'; if (!isStr(p.reason, 200)) return 'a reason is required';
    if (!optStr(p.initials, 6)) return 'initials are up to 6 letters'; if (p.followUpBy != null && !isDate(p.followUpBy)) return 'followUpBy is a date'; if (p.review != null && p.review !== 'pending') return 'review is pending'; return null; } });
registry.registerType('order.noted', { aggregate: AGG, tier: 'immediate', doc: 'The order note, printed on every ticket. payload {orderId, note} — an empty note clears it.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); return (typeof p.note === 'string' && p.note.length <= 2000) ? null : 'note is text, up to 2,000 characters'; } });
registry.registerType('order.promised', { aggregate: AGG, tier: 'immediate', doc: 'The promise date changed. payload {orderId, promise, was? (the date it had — the older system setDetailPromise logs "(was …)"), kept? (true — the exact date a person typed and kept, though the rules would have moved it; it needs the right hub/authority.js asks)}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isDate(p.promise)) return 'promise is a YYYY-MM-DD date'; if (p.kept != null && p.kept !== true) return 'kept is true or absent'; return (p.was == null || isDate(p.was)) ? null : 'was is the YYYY-MM-DD date it had'; } });
registry.registerType('order.ready', { aggregate: AGG, tier: 'immediate', doc: 'Ready, and WHERE (a rack spot, or "counter"): Ready is a promise someone can find the clothes. payload {orderId, where, note?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.where, 40)) return 'ready must say where the clothes are'; if (!optStr(p.note, 200)) return 'note is a short note for the spot'; return happenedErr(p); } });
registry.registerType('order.moved', { aggregate: AGG, tier: 'immediate', doc: 'A racked order moved on the rack. payload {orderId, where, from?, note?}. The spot\'s note stays unless a new one is given.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.where, 40)) return 'a move must say where the clothes are now'; if (!optStr(p.from, 40) || !optStr(p.note, 200)) return 'from and note are short text'; return happenedErr(p); } });
registry.registerType('order.altBack', { aggregate: AGG, tier: 'immediate', doc: 'Back from the alterations vendor: an order out to alterations (its spot 🧵 Out to Alterations) is in the shop again — the spot is freed, the status unchanged. payload {orderId, via? (route scan · order screen), by?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!optStr(p.via, 80) || !optStr(p.by, 80)) return 'via and by are short text'; return happenedErr(p); } });
registry.registerType('order.unracked', { aggregate: AGG, tier: 'immediate', doc: 'Un-racked: a Ready order back to production for a fix (a spot found, a touch-up). payload {orderId, reason}. Its spot is freed.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); return isStr(p.reason, 200) ? null : 'an un-rack needs a reason'; } });
registry.registerType('order.pieceFlagged', { aggregate: AGG, tier: 'immediate', doc: 'A piece flagged with a customer issue. payload {orderId, lineId?, index, note, by?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isInt(p.index, 0, 499)) return 'index is the piece'; if (p.lineId != null && !isStr(p.lineId, 64)) return 'lineId names the piece'; if (!isStr(p.note, 300)) return 'a flag needs a note'; if (p.by != null && !isStr(p.by, 80)) return 'by is a name'; return happenedErr(p); } });
registry.registerType('order.retagged', { aggregate: AGG, tier: 'immediate', doc: 'A heat-seal number changed on this order\'s pieces — the older system\'s HSL change log (hslRetagDo / recordHslChange). payload {orderId, old, new, orderNum?, desc?, by?, ws?, store?, logOnly?, src?, happenedAt?}: every piece wearing the old number wears the new one; logOnly: the older system\'s own log row, copied (its pieces were copied already).',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.old, 16) || !isStr(p.new, 16)) return 'old and new name the tags'; const opt = function (v, n) { return v == null || (typeof v === 'string' && v.length <= n); };
    if (!opt(p.orderNum, 40) || !opt(p.desc, 200) || !opt(p.by, 80) || !opt(p.ws, 80) || !opt(p.store, 8) || !opt(p.src, 120)) return 'a log field is too long'; if (p.logOnly != null && typeof p.logOnly !== 'boolean') return 'logOnly is true or false'; return happenedErr(p); } });
registry.registerType('order.pieceCleared', { aggregate: AGG, tier: 'immediate', doc: 'A piece\'s issue flag cleared by a manager or owner. payload {orderId, lineId?, index, by?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isInt(p.index, 0, 499)) return 'index is the piece'; if (p.lineId != null && !isStr(p.lineId, 64)) return 'lineId names the piece'; if (p.by != null && !isStr(p.by, 80)) return 'by is a name'; return happenedErr(p); } });
registry.registerType('order.spotting', { aggregate: AGG, tier: 'immediate', doc: 'Pieces to spotting, or back from it by hand. payload {orderId, lineIds: [the pieces], on (true: at spotting · false: done spotting), via? (spotting timer · split · order screen), by?, happenedAt?}. A piece also comes back when it is scanned onto a bay at assembly.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!Array.isArray(p.lineIds) || !p.lineIds.length || p.lineIds.length > 200 || !p.lineIds.every(function (x) { return isStr(x, 40); })) return 'lineIds names the pieces'; if (typeof p.on !== 'boolean') return 'on is true (to spotting) or false (done spotting)'; if (!optStr(p.via, 80) || !optStr(p.by, 80)) return 'via and by are short text'; return happenedErr(p); } });
registry.registerType('order.unassembled', { aggregate: AGG, tier: 'immediate', doc: 'Un-assembled: finished clothes still in the building sent back into production. payload {orderId, reason, by?, happenedAt?}. The rack spot is freed; no money moves.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.reason, 200)) return 'an un-assemble needs a reason'; if (p.by != null && !isStr(p.by, 80)) return 'by is a name'; return happenedErr(p); } });
registry.registerType('order.backToProcess', { aggregate: AGG, tier: 'immediate', doc: 'Back into process: an order that went out (or finished) pulled back into production. payload {orderId, reason (may be empty), arCleared? (cents taken off the account — recorded as its own charge.adjusted), by?, happenedAt?}. The pickup time is kept as pickedAtWas.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (typeof p.reason !== 'string' || p.reason.length > 200) return 'reason is a short note'; if (p.arCleared != null && !isInt(p.arCleared, 0, 1e9)) return 'arCleared is whole cents'; if (p.by != null && !isStr(p.by, 80)) return 'by is a name'; return happenedErr(p); } });
registry.registerType('order.pickedup', { aggregate: AGG, tier: 'immediate', doc: 'Handed to the customer. payload {orderId, happenedAt?}. Money is its own facts (the money aggregate).',
  validate: function (p) { return needOrder(p) || happenedErr(p); } });
registry.registerType('order.split', { aggregate: AGG, tier: 'immediate',
  doc: 'Assembly divided this order into bags, each its own order. payload {orderId, into: [bag orderIds]}. The parent becomes a container.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!Array.isArray(p.into) || !p.into.length || p.into.length > 200 || !p.into.every(function (x) { return isStr(x); })) return 'into lists the bag orders'; return null; } });
registry.registerType('order.voided', { aggregate: AGG, tier: 'immediate', doc: 'Voided, with a reason. payload {orderId, reason, afterPickup? (true: the older system voids a picked-up order once its money went back — refundDispVoid / arRemoveAndVoid), value? (cents: what the order came to when voided.value; else its total then), happenedAt?}. Terminal; refused after pickup (that is a refund).',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.value != null && !(Number.isInteger(p.value) && p.value >= 0 && p.value <= 10000000)) return 'value is whole cents'; return isStr(p.reason, 200) ? null : 'a void needs a reason'; } });
registry.registerType('order.voidNoted', { aggregate: AGG, tier: 'immediate', doc: 'the older system\'s record of a void: when it happened, what the order came to, and why. payload {orderId, at (ms, or null: the older system kept no time), value (cents, or null), reason}. Never voids anything.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.at !== null && !(Number.isInteger(p.at) && p.at > 0)) return 'at is when it was voided (ms), or null'; if (p.value !== null && !(Number.isInteger(p.value) && p.value >= 0 && p.value <= 10000000)) return 'value is whole cents, or null'; return (typeof p.reason === 'string' && p.reason.length <= 200) ? null : 'reason is the older system\'s words (up to 200 characters)'; } });
registry.registerType('order.timesNoted', { aggregate: AGG, tier: 'immediate', doc: 'the older system\'s record of when: payload {orderId, pickedAt? (ms or null: the older system kept none), deliveredAt? (ms or null), readyAt? (ms or null)}. Changes no status.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); const ks = ['pickedAt', 'deliveredAt', 'readyAt'].filter(function (k) { return k in p; }); if (!ks.length) return 'name a time';
    for (let i = 0; i < ks.length; i++) { const v = p[ks[i]]; if (v !== null && !(Number.isInteger(v) && v > 0)) return ks[i] + ' is a time (ms) or null'; } return null; } });
/* @order @fold @owner — adding one fact to the orders (src/orders/03-fold.js) */
/* @order @owner @fact — who asked or decided an owner request */
function byErr(p) { return (isStr(p.by, 80) && (p.byId == null || isStr(p.byId, 64))) ? null : 'by names the person'; }
registry.registerType('order.discountRequested', { aggregate: AGG, tier: 'immediate',
  doc: 'An employee asked the owner for a discount. payload {orderId, amt (dollars, or a percent when isPct), isPct, reason, by (name), byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p);
    if (!(typeof p.amt === 'number' && p.amt > 0 && p.amt <= (p.isPct ? 100 : 100000))) return 'amt is dollars (or a percent up to 100)';
    if (typeof p.isPct !== 'boolean') return 'isPct is true or false';
    if (!isStr(p.reason, 200)) return 'a discount request needs a reason';
    return byErr(p) || happenedErr(p); } });
registry.registerType('order.voidRequested', { creates: ['reqId'], aggregate: AGG, tier: 'immediate',
  doc: 'An employee asked the owner to void an order. payload {orderId, reason, by (name), byId?, reqId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(String(p.reason || '').trim() ? p.reason : '', 200)) return 'a void request needs a reason'; if (p.reqId != null && !isStr(p.reqId, 64)) return 'reqId is a short id'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.refundRequested', { creates: ['reqId'], aggregate: AGG, tier: 'immediate',
  doc: 'An employee asked the owner for a refund. payload {orderId, reqId, cents, mode (order | items), lineIds?, itemCount?, reason, by, byId?, payId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.reqId, 64)) return 'reqId names the request'; if (!isInt(p.cents, 1, 10000000)) return 'cents is what is refunded';
    if (p.mode !== 'order' && p.mode !== 'items') return 'mode is order or items'; if (p.lineIds != null && !(Array.isArray(p.lineIds) && p.lineIds.length <= 200 && p.lineIds.every(function (x) { return isStr(x, 64); }))) return 'lineIds lists the pieces';
    if (!isStr(p.reason, 200)) return 'a refund request needs a reason'; if (p.payId != null && !isStr(p.payId, 64)) return 'payId names the payment'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.refundDecided', { aggregate: AGG, tier: 'immediate', doc: 'The owner decided a waiting refund request. payload {orderId, reqId?, status: approved|declined, by, byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.status !== 'approved' && p.status !== 'declined') return 'status is approved or declined'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.refundPaid', { aggregate: AGG, tier: 'immediate', doc: 'An approved refund was paid back (the money is its own payment.refunded). payload {orderId, reqId?, cents?, txn?, by, byId?, happenedAt?}. direct: true — the OWNER\'s own refund with its mode, lineIds and reason; the order then waits for its fate (void | redo | keep) like a completed request.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.cents != null && !isInt(p.cents, 0, 10000000)) return 'cents is what went back'; if (p.txn != null && typeof p.txn !== 'string') return 'txn is the processor reference';
    if (p.direct != null) { if (p.direct !== true) return 'direct is true or absent'; if (!isStr(p.reqId, 64)) return 'a direct refund names itself (reqId)'; if (!isInt(p.cents, 1, 10000000)) return 'a direct refund says what went back'; if (p.mode !== 'order' && p.mode !== 'items') return 'mode is order or items'; if (p.lineIds != null && !(Array.isArray(p.lineIds) && p.lineIds.length <= 200 && p.lineIds.every(function (x) { return isStr(x, 64); }))) return 'lineIds lists the pieces'; if (!isStr(p.reason, 200)) return 'a refund needs a reason'; }
    return byErr(p) || happenedErr(p); } });
registry.registerType('order.refundDone', { aggregate: AGG, tier: 'immediate', doc: 'What happened to a refunded order. payload {orderId, reqId?, disposition: void|redo|keep, by, byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (['void', 'redo', 'keep'].indexOf(p.disposition) < 0) return 'disposition is void, redo or keep'; return byErr(p) || happenedErr(p); } });
['order.discountDecided', 'order.voidDecided'].forEach(function (t) {
  registry.registerType(t, { aggregate: AGG, tier: 'immediate',
    doc: 'The owner decided a waiting ' + (t === 'order.voidDecided' ? 'void' : 'discount') + ' request. payload {orderId, status: approved|declined, by (the owner), byId?, happenedAt?}.',
    validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.status !== 'approved' && p.status !== 'declined') return 'status is approved or declined'; return byErr(p) || happenedErr(p); } });
});
registry.registerType('order.redoRequested', { aggregate: AGG, tier: 'immediate',
  doc: 'an employee asked the owner to make the whole order a Redo — no charge. payload {orderId, reason, by (name), byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.reason, 200)) return 'a Redo request says why (up to 200 characters)'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.redoDecided', { aggregate: AGG, tier: 'immediate',
  doc: 'the owner decided a waiting whole-order Redo request; approved makes the order a Redo. payload {orderId, status: approved|declined, by (the owner), byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.status !== 'approved' && p.status !== 'declined') return 'status is approved or declined'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.redoSet', { aggregate: AGG, tier: 'immediate',
  doc: 'the owner made the whole order a Redo — no charge (on: true) or took it off (on: false). payload {orderId, on, reason?, by (the owner), byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (typeof p.on !== 'boolean') return 'on is true or false'; if (p.reason != null && !isStr(p.reason, 200)) return 'reason is up to 200 characters'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.archived', { aggregate: AGG, tier: 'immediate',
  doc: 'Retired out of the shop\'s working set (v1 archive-pass.js): a settled order older than the cutoff. payload {orderId, run? (the month the hub\'s job ran, YYYY-MM, or v1), days? (the cutoff it used, 1..3650), src? (the copy of v1\'s decision: v1archive:<id>:<at>), happenedAt?}. Written only by the hub\'s monthly job or the copy from v1 (hub/authority.js HUB_ONLY). Not applied (a note) while the order is in the shop, claims a rack spot, has a void or refund in progress, has a PNP release waiting on the owner\'s review, or was pulled back within 90 days. The order stays in the fold (archFirst: the first time it retired — its place in the 🗄 search); only the working set leaves it out.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.run != null && !isStr(p.run, 40)) return 'run names the month the job ran (YYYY-MM) or v1'; if (p.days != null && !isInt(p.days, 1, 3650)) return 'days is the cutoff it used, 1..3650';
    if (p.src != null && !isStr(p.src, 120)) return 'src is a short reference'; return happenedErr(p); } });
registry.registerType('order.unarchived', { aggregate: AGG, tier: 'immediate',
  doc: 'Back among the shop\'s orders. payload {orderId, reason, hold? (ms — the older system archiveHold: not retired again for 90 days after it; default when it happened), src?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.reason, 200)) return 'a pull back needs a reason (up to 200 characters)'; if (p.hold != null && !isInt(p.hold, 1, 8.64e15)) return 'hold is a time (ms)';
    if (p.src != null && !isStr(p.src, 120)) return 'src is a short reference'; return happenedErr(p); } });
const ARCHIVE_HOLD_MS = 90 * 86400000;
/* @order @archive @fold — why an order may NOT retire, from its own side */
function orderSideWhyNot(o, at) {
  if (!o) return 'is not held';
  if (!(o.voided || o.status === 'pickedup' || o.status === 'split')) return 'is still in the shop (' + o.status + ')';
  if (String(o.where || '').trim()) return 'still claims rack spot ' + o.where;
  if (o.voidReq && o.voidReq.status === 'pending') return 'has a void request waiting';
  if (o.refundReq && (o.refundReq.status === 'pending' || o.refundReq.status === 'approved' || o.refundReq.status === 'completed')) return 'has a refund in progress (' + o.refundReq.status + ')';
  if (o.unpaid && o.unpaid.review === 'pending') return 'has a PNP release waiting on the owner\'s review';
  if (+o.archiveHold && at - o.archiveHold < ARCHIVE_HOLD_MS) return 'was pulled back from the archive within 90 days';
  return null;
}
/* @order @archive — is this order retired out of the working set? */
function isArchived(o) { return !!(o && o.archived); }
/* @order @archive @fold — an order.archived onto the floor */
function archiveStep(s, o, p, e) {
  if (o.archived) return;
  const at = happened(p, e), why = orderSideWhyNot(o, at);
  if (why) { s.notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'an archive of ' + o.number + ', which ' + why }); return; }
  o.archived = { at: at, run: p.run || null, days: p.days || null, by: e.station || null }; s.archAt.set(o.id, at); s.archV++;
  if (!o.archFirst) o.archFirst = { at: at, n: ++s.archN };
}
/* @order @archive @fold — an archived order back among the shop's orders */
function unarchive(s, o, at, why, hold) {
  o.archived = null; o.unarchivedAt = at; o.unarchivedWhy = why; if (hold != null) o.archiveHold = hold; s.archAt.delete(o.id); s.archV++;
}

/* @order @fold — the order fields an order.set names */
function applySet(o, set, was) { if ('rush' in set) { o.rush = set.rush; o.rushSet = true; } if ('pieces' in set) o.pieces = set.pieces; if ('words' in set) applyWords(o, set.words);   if ('bagOf' in set) o.bagOf = set.bagOf; if ('alterations' in set) o.alterations = set.alterations; if ('fulfill' in set) { o.fulfill = set.fulfill || null; if (was && 'fulfill' in was) o.fulfillSet = true;   } if ('stopNote' in set) o.stopNote = set.stopNote; if ('deliverAfter' in set) o.deliverAfter = set.deliverAfter || null; if ('kind' in set) o.kind = set.kind; if ('store' in set) o.store = set.store; if ('readyTextHeldAt' in set) o.readyTextHeldAt = set.readyTextHeldAt; if ('prodDay' in set) o.prodDay = set.prodDay; if ('detailStore' in set) o.detailStore = set.detailStore; if ('rungStore' in set) o.rungStore = set.rungStore;   if ('custId' in set) { if (!o.custIdWas) o.custIdWas = o.custId; o.custId = set.custId; }   if ('redoOf' in set) o.redoOf = set.redoOf; if ('redoInto' in set) o.redoInto = set.redoInto;   if ('splitFrom' in set) o.splitFrom = set.splitFrom; if ('splitTo' in set) o.splitTo = set.splitTo.slice();   if ('childNumbers' in set) o.childNumbers = set.childNumbers.slice();   if ('looseOk' in set) o.looseOk = set.looseOk ? { at: set.looseOk.at, by: set.looseOk.by || '' } : null;   if ('remindersSent' in set) o.remindersSent = set.remindersSent.slice(); if ('storageApplied' in set) o.storageApplied = set.storageApplied.slice(); if ('laterPickup' in set) o.laterPickup = !!set.laterPickup; if ('refundedLines' in set) o.refundedLines = set.refundedLines.slice();     }
const INC = {
  /* @order @fold — nothing on the floor yet */
  init: function () { return { orders: new Map(), byNumber: new Map(), notes: [], bayClaims: new Map(), seq: new Map(), seqN: 0, archV: 0, archAt: new Map(), archN: 0 }; },
  /* @order @archive @fold — one fact onto the floor */
  step: function (s, e) {
    const p = e.payload || {}, o = (e.type !== 'order.received' && p.orderId) ? s.orders.get(p.orderId) : null, was = !!(o && o.archived);
    INC.stepBody(s, e);
    if (!was || !o.archived || e.type === 'order.archived' || e.type === 'order.unarchived') return;
    const why = orderSideWhyNot(o, Infinity); if (!why) return;
    unarchive(s, o, happened(p, e), e.type + ' moved it again', null);
    s.notes.push({ kind: 'unarchived', eventId: e.id, orderId: o.id, why: o.number + ' ' + why + ' (' + e.type + ')' });
  },
  /* @order @fold — one fact onto the floor */
  stepBody: function (s, e) {
    const orders = s.orders, byNumber = s.byNumber, notes = s.notes;
    const p = e.payload || {};
    if (e.type === 'order.received') {
      if (orders.has(p.orderId)) return;
      if (byNumber.has(p.number)) notes.push({ kind: 'duplicate-number', eventId: e.id, number: p.number, of: byNumber.get(p.number), why: 'two orders under number ' + p.number });
      else byNumber.set(p.number, p.orderId);
      orders.set(p.orderId, newOrder(s, p.orderId, p.number, p.custId, String(p.store), p.pieces, p.promise || null, !!p.rush, !!p.alterations, p.parentId || null, happened(p, e)));
      if (p.bagOf) orders.get(p.orderId).bagOf = p.bagOf;
      if (p.kind) orders.get(p.orderId).kind = p.kind;
      return;
    }
    const o = orders.get(p.orderId);
    if (!o) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a ' + e.type + ' names order ' + p.orderId + ' that this copy does not hold' }); return; }
    if (e.type === 'order.discountRequested' || e.type === 'order.voidRequested') {
      const slot = e.type === 'order.discountRequested' ? 'discountReq' : 'voidReq';
      if (o[slot] && o[slot].status === 'pending') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a second ' + (slot === 'voidReq' ? 'void' : 'discount') + ' request for ' + o.number + ' while one is already waiting' }); return; }
      o[slot] = slot === 'discountReq' ? { amt: p.amt, isPct: p.isPct, reason: p.reason, by: p.by, at: happened(p, e), status: 'pending' } : { reason: p.reason, by: p.by, at: happened(p, e), status: 'pending' };
      if (p.byId) o[slot].byId = p.byId; if (p.reqId) o[slot].reqId = p.reqId;
      return;
    }
    if (e.type === 'order.discountDecided' || e.type === 'order.voidDecided') {
      const slot = e.type === 'order.discountDecided' ? 'discountReq' : 'voidReq';
      if (!o[slot] || o[slot].status !== 'pending') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a decision on a ' + (slot === 'voidReq' ? 'void' : 'discount') + ' request for ' + o.number + ' that is not waiting' }); return; }
      o[slot].status = p.status; o[slot].decidedBy = p.by; o[slot].decidedAt = happened(p, e); return;
    }
    if (e.type === 'order.redoRequested' || e.type === 'order.redoDecided' || e.type === 'order.redoSet') {
      const bad = function (why) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: why + ' for ' + o.number }); };
      if (e.type === 'order.redoRequested') { if (o.redoReq && o.redoReq.status === 'pending') return bad('a second Redo request while one is already waiting'); if (o.redoAll) return bad('a Redo request on an order that is already a Redo');
        o.redoReq = { reason: p.reason, by: p.by, at: happened(p, e), status: 'pending' }; if (p.byId) o.redoReq.byId = p.byId; return; }
      if (e.type === 'order.redoDecided') { if (!o.redoReq || o.redoReq.status !== 'pending') return bad('a decision on a Redo request that is not waiting');
        o.redoReq.status = p.status; o.redoReq.decidedBy = p.by; o.redoReq.decidedAt = happened(p, e);
        if (p.status === 'approved') { o.redoAll = { by: p.by, at: happened(p, e), reason: o.redoReq.reason, askedBy: o.redoReq.by }; if (p.byId) o.redoAll.byId = p.byId; }
        return; }
      if (p.on) { o.redoAll = { by: p.by, at: happened(p, e), reason: p.reason || '' }; if (p.byId) o.redoAll.byId = p.byId; if (o.redoReq && o.redoReq.status === 'pending') { o.redoReq.status = 'approved'; o.redoReq.decidedBy = p.by; o.redoReq.decidedAt = happened(p, e); } }
      else o.redoAll = null;
      return;
    }
    if (e.type === 'order.refundRequested' || e.type === 'order.refundDecided' || e.type === 'order.refundPaid' || e.type === 'order.refundDone') {
      const r = o.refundReq, bad = function (why) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: why + ' for ' + o.number }); };
      if (e.type === 'order.refundRequested') { if (r && (r.status === 'pending' || r.status === 'approved' || r.status === 'completed')) return bad('a second refund request while one is in progress');
        o.refundReq = { reqId: p.reqId, cents: p.cents, mode: p.mode, lineIds: (p.lineIds || []).slice(), itemCount: p.itemCount || 0, reason: p.reason, by: p.by, at: happened(p, e), status: 'pending' }; if (p.byId) o.refundReq.byId = p.byId; if (p.payId) o.refundReq.payId = p.payId; return; }
      if (e.type === 'order.refundDecided') { if (!r || r.status !== 'pending') return bad('a decision on a refund request that is not waiting'); r.status = p.status; r.decidedBy = p.by; r.decidedAt = happened(p, e); return; }
      if (e.type === 'order.refundPaid' && p.direct) { if (r && (r.status === 'pending' || r.status === 'approved' || r.status === 'completed')) return bad('the owner\'s own refund while another refund is in progress');
        o.refundReq = { reqId: p.reqId, cents: p.cents, mode: p.mode, lineIds: (p.lineIds || []).slice(), itemCount: p.mode === 'items' ? (p.lineIds || []).length : (o.lines || []).length, reason: p.reason, by: p.by, at: happened(p, e), status: 'completed', direct: true, paidBy: p.by, paidAt: happened(p, e) }; if (p.byId) o.refundReq.byId = p.byId; if (p.txn) o.refundReq.refundTxn = p.txn;
        const dk = p.mode === 'items' ? (p.lineIds || []) : (o.lines || []).map(function (l, i) { return l.lineId || ('#' + i); }); o.refundedLines = (o.refundedLines || []).concat(dk.filter(function (k) { return (o.refundedLines || []).indexOf(k) < 0; })); return; }
      if (e.type === 'order.refundPaid') { if (!r || r.status !== 'approved') return bad('a refund paid that was not approved'); r.status = 'completed'; r.paidBy = p.by; r.paidAt = happened(p, e); if (p.txn) r.refundTxn = p.txn;
        const keys = r.mode === 'items' ? r.lineIds : (o.lines || []).map(function (l, i) { return l.lineId || ('#' + i); }); o.refundedLines = (o.refundedLines || []).concat(keys.filter(function (k) { return (o.refundedLines || []).indexOf(k) < 0; })); return; }
      if (!r || r.status !== 'completed') return bad('a refund finished that was not paid back'); r.status = 'done'; r.disposition = p.disposition; r.completedBy = p.by; r.completedAt = happened(p, e); return;
    }
    if (e.type === 'order.voided') {
      if (o.voided) return;
      if (o.status === 'pickedup' && !p.afterPickup) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a void of ' + o.number + ' after it was picked up (that is a refund)' }); return; }
      o.voided = true; o.voidReason = p.reason; o.voidedAt = happened(p, e); o.voidValue = p.value != null ? p.value : o.total; releaseBay(o); return;
    }
    if (e.type === 'order.voidNoted') {
      if (!o.voided) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a void record for ' + o.number + ', which is not voided' }); return; }
      o.voidedAt = p.at; o.voidValue = p.value; o.voidReason = p.reason; o.voidNoted = true; return;
    }
    if (e.type === 'order.timesNoted') { ['pickedAt', 'deliveredAt', 'readyAt'].forEach(function (k) { if (k in p) o[k] = p[k]; }); o.timesNoted = true; return; }
/* @fold @assemble @order — what an order shows, and assembly bays (src/orders/04-view.js) */
    if (e.type === 'order.happyBagReminded') { if (!o.happyBagReminded) o.happyBagReminded = happened(p, e); return; }
    if (e.type === 'order.archived') { archiveStep(s, o, p, e); return; }
    if (e.type === 'order.unarchived') { if (o.archived) unarchive(s, o, happened(p, e), p.reason, (Number.isInteger(p.hold) && p.hold > 0) ? p.hold : happened(p, e)); return; }
    if (o.voided && e.type === 'order.pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a pickup of ' + o.number + ', which is voided' }); return; }
    if (e.type === 'order.set' && p.set && !p.set.custId && lateFix(s, o, p, e)) return;
    if (o.voided && e.type === 'order.set' && p.set && p.set.custId) { applySet(o, { custId: p.set.custId }); return; }
    if (e.type === 'order.detailed' && p.record) { if (!(o.lines || []).length) o.lines = detailView(p).lines; return; }
    if (o.voided) return;
    if (e.type === 'order.split') {
      if (o.status === 'pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a split of ' + o.number + ' after it was picked up' }); return; }
      o.status = 'split'; o.splitInto = p.into.slice(); releaseBay(o); if (o.where) { o.whereWas = o.where; o.where = null; } return;
    }
    if (e.type === 'order.reminder') { if (!o.reminders.some(function (r) { return r.id === p.reminderId; })) o.reminders.push({ id: p.reminderId, text: p.text, done: false, auto: !!p.auto, at: happened(p, e) }); return; }
    if (e.type === 'order.reminderDone') { if (p.removed === true) { o.reminders = o.reminders.filter(function (r) { return r.id !== p.reminderId; }); return; } o.reminders.forEach(function (r) { if (r.id === p.reminderId) { r.done = p.done; if (p.text) r.text = p.text; } }); return; }
    if (e.type === 'order.set' && o.status === 'split') { applySet(o, p.set, p.was); bagsToo(s, o, p); return; }
    if (e.type === 'order.detailed' && p.splitParent) { if (o.status === 'split') applyDetail(o, p); else notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a split drop-off\'s price on ' + o.number + ', which is not split' }); return; }
    if (o.status === 'split') { if (e.type === 'order.scanned' || e.type === 'order.bagged') notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a ' + e.type + ' on ' + o.number + ', which is already split into its bags' }); return; }
    const up = function (to) { if (RANK[to] > RANK[o.status]) o.status = to; };
    if (e.type === 'order.detailed') {
      applyDetail(o, p); o.scanned = o.scanned.filter(function (id) { return o.lines.some(function (l) { return l.lineId === id; }); }); spotKeep(o); if (!p.atIntake) up('detailed'); return;
    }
    if (e.type === 'order.promised') { o.promise = p.promise; return; }
    if (e.type === 'order.noted') { o.note = p.note; return; }
    if (e.type === 'order.set') { applySet(o, p.set, p.was); bagsToo(s, o, p); return; }
    if (e.type === 'order.driverCounted') { o.driverCount = { bags: p.bags, pieces: p.pieces, at: happened(p, e), by: p.by || '' }; if (p.note) o.driverCount.note = p.note; return; }
    if (e.type === 'order.unpaidRelease') { o.unpaid = { cents: p.cents, reason: p.reason, initials: p.initials || '', followUpBy: p.followUpBy || null, review: p.review || null, at: happened(p, e), by: e.actor || null }; return; }
    if (e.type === 'order.unpaidReviewed') { if (!o.unpaid || o.unpaid.review !== 'pending') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a PNP review of ' + o.number + ', which has none waiting' }); return; } o.unpaid.review = 'ok'; o.unpaid.reviewedAt = happened(p, e); o.unpaid.reviewedBy = e.actor || null; return; }
    if (e.type === 'order.ready') { o.where = p.where; if (p.note != null) o.whereNote = p.note; if (!o.readyAt) o.readyAt = happened(p, e); up('ready'); releaseBay(o); return; }
    if (e.type === 'order.pickedup' && o.status === 'pickedup') notes.push({ kind: 'duplicate-pickup', eventId: e.id, orderId: o.id, why: o.number + ' was handed over again while it is already picked up — two devices may each have taken its money' });
    if (e.type === 'order.pickedup') { if (!o.pickedAt) o.pickedAt = happened(p, e); up('pickedup'); releaseBay(o); if (o.where) { o.whereWas = o.where; o.where = null; } delete o.atSpot; return; }    
    if (e.type === 'order.moved') { if (o.status === 'pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a rack move of ' + o.number + ' after it was picked up' }); return; } if (p.from && o.where && p.from !== o.where) notes.push({ kind: 'rack-moved-from', eventId: e.id, orderId: o.id, why: o.number + ' was moved from ' + p.from + ' but this copy had it at ' + o.where }); o.where = p.where; if (p.note != null) o.whereNote = p.note; if (p.where === ALT_SPOT) o.altOutAt = happened(p, e); return; }
    if (e.type === 'order.altBack') {
      if (o.where !== ALT_SPOT) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: o.number + ' came back from alterations but was not out (' + (o.where || 'no spot') + ')' }); return; }
      o.where = null; o.whereNote = null; o.altOutAt = null; o.altBackAt = happened(p, e); return; }
    if (e.type === 'order.unracked') {
      if (o.status !== 'ready') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'an un-rack of ' + o.number + ', which is not racked (' + o.status + ')' }); return; }
      o.status = 'inprocess'; o.whereWas = o.where; o.where = null; o.readyAt = null; o.unracked = { reason: p.reason, at: happened(p, e) }; return;
    }
    if (e.type === 'order.retagged') { if (!p.logOnly) (o.lines || []).forEach(function (l) { if (l.hsl === p.old) l.hsl = p.new; }); return; }
    if (e.type === 'order.pieceFlagged' || e.type === 'order.pieceCleared') {
      const ls = o.lines || []; let li = -1; if (p.lineId) ls.forEach(function (l, i) { if (l.lineId === p.lineId) li = i; }); if (li < 0 && !p.lineId) li = p.index;
      const l = ls[li]; if (!l) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a flag on a piece ' + o.number + ' does not have' }); return; }
      if (e.type === 'order.pieceFlagged') l.issue = { note: p.note, done: false, by: p.by || '', ts: happened(p, e) }; else delete l.issue;
      return;
    }
    if (e.type === 'order.spotting') {
      if (p.on && o.status === 'pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a piece of ' + o.number + ' sent to spotting after it was picked up' }); return; }
      p.lineIds.forEach(function (id) {
        if (!(o.lines || []).some(function (l) { return l.lineId === id; })) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a spotting mark names piece ' + id + ', which ' + o.number + ' does not hold' }); return; }
        if (p.on) { o.atSpot = o.atSpot || {}; o.atSpot[id] = { at: happened(p, e), via: p.via || '', by: p.by || '' }; } else spotOff(o, id);
      });
      return;
    }
    if (e.type === 'order.unassembled' || e.type === 'order.backToProcess') {
      const un = e.type === 'order.unassembled';
      if (un ? !(o.status === 'assembled' || o.status === 'ready') : !(RANK[o.status] >= RANK.assembled)) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: (un ? 'an un-assemble of ' : 'a back-into-process of ') + o.number + ', which is ' + o.status }); return; }
      if (!un && o.pickedAt) o.pickedAtWas = o.pickedAt; o.pickedAt = null;
      if (o.where) { o.whereWas = o.where; o.where = null; } o.whereNote = null; o.readyAt = null; o.assembledAt = null; releaseBay(o);
      o.scanned = (o.scanned || []).filter(function (id) { return (o.lines || []).some(function (l) { return l.lineId === id && l.happyBag; }); });
      o.status = 'inprocess'; o.backToProcess = { reason: p.reason, at: happened(p, e), by: p.by || '', unassembled: un, arCleared: p.arCleared || 0 }; return;
    }
    if (o.status === 'pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a ' + e.type + ' on ' + o.number + ' after it was picked up' }); return; }
    if (e.type === 'order.scanned') {
      if (!o.lines.some(function (l) { return l.lineId === p.lineId; })) { notes.push({ kind: 'orphan-piece', eventId: e.id, orderId: o.id, why: 'a scan names piece ' + p.lineId + ', which ' + o.number + ' does not hold (bagged already, or re-detailed without it)' }); return; }
      if (o.scanned.indexOf(p.lineId) < 0) o.scanned.push(p.lineId);
      spotOff(o, p.lineId);
      if (o.bay && p.bay && p.bay !== o.bay && e.station !== 'v1-shadow') notes.push({ kind: 'bay-split', eventId: e.id, orderId: o.id, bay: o.bay, put: p.bay, why: 'a piece of ' + o.number + ' was put in bay ' + p.bay + ' while ' + o.number + ' holds bay ' + o.bay });
      claimBay(s, o, p.bay, e); if (!o.startedAt) o.startedAt = happened(p, e); up('inprocess'); return;
    }
    if (e.type === 'order.unscanned') { o.scanned = o.scanned.filter(function (id) { return id !== p.lineId; }); return; }
    if (e.type === 'order.bay') { if (!p.bay) giveBayBack(s, o, e); else if (o.bay !== p.bay) { releaseBay(o); claimBay(s, o, p.bay, e); } return; }
    if (e.type === 'order.started') { claimBay(s, o, p.bay, e); if (!o.startedAt) o.startedAt = happened(p, e); up('inprocess'); return; }
    if (e.type === 'order.assembled') { releaseBay(o); if (p.bay) o.bayWas = p.bay; if (!o.assembledAt || (p.happenedAt && happened(p, e) < o.assembledAt)) o.assembledAt = happened(p, e); up('assembled'); return; }
    if (e.type === 'order.bagged') {
      const b = p.bag, rest = p.rest;
      if (orders.has(b.orderId)) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'bag ' + b.number + ' was already made' }); return; }
      const ids = function (ls) { return ls.map(function (l) { return l.lineId || ''; }).sort().join('|'); };
      const had = o.lines, after = b.lines.concat(rest.lines);
      if (had.length !== after.length || (had.every(function (l) { return l.lineId; }) && ids(had) !== ids(after))) notes.push({ kind: 'bag-pieces', eventId: e.id, orderId: o.id, why: o.number + ' held ' + had.length + ' piece(s); bag ' + b.number + ' took ' + b.lines.length + ' and left ' + rest.lines.length + ' — they do not match' });
      if (byNumber.has(b.number)) notes.push({ kind: 'duplicate-number', eventId: e.id, number: b.number, of: byNumber.get(b.number), why: 'two orders under number ' + b.number }); else byNumber.set(b.number, b.orderId);
      const isRem = b.kind === 'remainder';
      const ch = newOrder(s, b.orderId, b.number, o.custId, o.store, b.lines.length, b.promise || o.promise, o.rush, o.alterations, o.id, o.receivedAt);
      applyDetail(ch, b); ch.bagKind = b.kind; ch.reminders = o.reminders.map(function (r) { return Object.assign({}, r); });
      if (o.note) ch.note = o.note;
      if (o.fulfillSet) { ch.fulfill = o.fulfill; ch.fulfillSet = true; }
      if (isRem) ch.status = 'detailed';
      else { ch.status = 'assembled'; ch.bagOf = o.number; ch.bayWas = o.bay || o.bayWas; ch.assembledAt = happened(p, e); }
      orders.set(ch.id, ch);
      if (o.atSpot) ch.lines.forEach(function (l) { if (l.lineId && o.atSpot[l.lineId]) { ch.atSpot = ch.atSpot || {}; ch.atSpot[l.lineId] = o.atSpot[l.lineId]; } });
      applyDetail(o, rest); o.childOrders.push(ch.id);
      o.scanned = o.scanned.filter(function (id) { return o.lines.some(function (l) { return l.lineId === id; }); }); spotKeep(o);
      if (!o.lines.length) { o.status = 'split'; o.splitInto = o.childOrders.slice(); releaseBay(o); if (!o.assembledAt) o.assembledAt = happened(p, e); if (o.where) { o.whereWas = o.where; o.where = null; } }
      else if (p.releaseBay) giveBayBack(s, o, e);
      return;
    }
  },
  view: orderView
};
/* @order @archive @fold — the floor as fold() has always answered it */
function orderView(s) {
  const all = Array.from(s.orders.values());
  return { orders: all, working: s.archAt.size ? all.filter(function (o) { return !o.archived; }) : all.slice(), notes: s.notes.slice(), archivedRev: s.archV, archivedAt: s.archAt };
}
/* @order @fold — the one orders fold */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
/* @assemble @fold — claim a bay */
function claimBay(s, o, bay, e) {
  if (o.bay || !bay) return;
  bayHolders(s, bay).forEach(function (x) { if (x !== o && x.bay === bay && !x.voided && x.status !== 'split' && x.status !== 'pickedup' && x.lines.length) s.notes.push({ kind: 'bay-conflict', eventId: e.id, orderId: o.id, bay: bay, why: 'bay ' + bay + ' was given to ' + o.number + ' while ' + x.number + ' still holds it' }); });
  o.bay = bay; heldBy(s, bay).add(o);
}
/* @fold @assemble — who may hold a bay */
function heldBy(s, bay) { let c = s.bayClaims.get(bay); if (!c) { c = new Set(); s.bayClaims.set(bay, c); } return c; }
/* @fold @assemble — the orders holding `bay` NOW, in the order the fold met them */
function bayHolders(s, bay) {
  const c = s.bayClaims.get(bay), out = []; if (!c) return out;
  c.forEach(function (x) { if (x.bay === bay) out.push(x); else c.delete(x); });
  return out.length > 1 ? out.sort(function (a, b) { return s.seq.get(a.id) - s.seq.get(b.id); }) : out;
}
/* @fold @order — a new order as the fold first meets it */
function newOrder(s, id, number, custId, store, pieces, promise, rush, alterations, parentId, receivedAt) {
  return seqOrder(s, { id: id, number: number, custId: custId, store: store, pieces: pieces, promise: promise, rush: rush, alterations: alterations, parentId: parentId, splitInto: null,
    status: 'received', voided: false, voidReason: null, where: null, lines: [], adjustments: [], subtotal: 0, taxCents: 0, total: 0, taxRate: null,
    receivedAt: receivedAt, readyAt: null, pickedAt: null, reminders: [], scanned: [], bay: null, bayWas: null, childOrders: [], bagOf: null, bagKind: null, startedAt: null, assembledAt: null, discountReq: null, voidReq: null, redoReq: null, redoAll: null });
}
/* @assemble @fold — stamps an order with when the fold first met it, kept in the state beside it */
function seqOrder(s, o) { s.seq.set(o.id, ++s.seqN); return o; }
/* @detail @price @fold — a detail replaces the order's pieces and adjustments whole */
function applyDetail(o, p) {
  const dv = detailView(p); o.lines = dv.lines; o.adjustments = dv.adjustments;
  o.taxRate = p.taxRate != null ? p.taxRate : null;
  o.subtotal = o.lines.reduce(function (t, l) { return t + l.cents; }, 0) + o.adjustments.reduce(function (t, a) { return t + a.cents; }, 0);
  o.taxCents = p.taxCents; o.total = o.subtotal + o.taxCents;
}
/* @assemble @fold — an order leaving its assembly bay */
function releaseBay(o) { if (o.bay) { o.bayWas = o.bay; o.bay = null; } }
/* @assemble @fold — the pieces of an order sitting in its bay now */
function piecesInBay(o) { return (o.scanned || []).filter(function (id) { return (o.lines || []).some(function (l) { return l.lineId === id && !l.happyBag; }); }); }
/* @assemble @fold @invariant — order.bay 0 or a bag's releaseBay */
function giveBayBack(s, o, e) {
  if (!o.bay) return;
  const n = piecesInBay(o).length;
  if (!n) { releaseBay(o); return; }
  s.notes.push({ kind: 'bay-kept', eventId: e.id, orderId: o.id, bay: o.bay, pieces: n, why: 'a tablet gave bay ' + o.bay + ' back while ' + n + ' piece' + (n === 1 ? '' : 's') + ' of ' + o.number + (n === 1 ? ' was' : ' were') + ' still scanned onto it, so ' + o.number + ' keeps bay ' + o.bay });
}
/* @press @fold — a piece back from spotting */
function spotOff(o, id) { if (o.atSpot && o.atSpot[id]) { delete o.atSpot[id]; if (!Object.keys(o.atSpot).length) delete o.atSpot; } }
/* @press @fold — after the pieces change */
function spotKeep(o) { if (o.atSpot) Object.keys(o.atSpot).forEach(function (id) { if (!(o.lines || []).some(function (l) { return l.lineId === id; })) spotOff(o, id); }); }
/* @order @fold — what a person must look at */
function detectConflicts(events) { return fold(events).notes; }
/* @order @audit — each order note in the words a person reads */
function describe(d) {
  if (d.kind === 'duplicate-number') return { kind: 'orders-duplicate-number', note: 'Two different orders carry number ' + d.number + '. Both are kept, each with its own customer, clothes and money. A scan or a search of that number can open the other one, so open these two by the customer’s name, and check the name before a pickup or a payment. To give the later one a number of its own while nothing is paid on it: void it, take it in again as a new ticket, and put the new paper with the clothes.' }    ;
  if (d.kind === 'invalid') return { kind: 'orders-invalid', note: 'Not applied: ' + d.why + '. A person should review.' };
  if (d.kind === 'orphan') return { kind: 'orders-orphan', note: 'Held: ' + d.why + '. It applies once the order arrives.' };
  if (d.kind === 'bay-conflict') return { kind: 'orders-bay-conflict', note: 'Two orders on one assembly bay: ' + d.why + '. Check bay ' + d.bay + ' and move one order\'s clothes.' };
  if (d.kind === 'bay-kept') { const one = d.pieces === 1; return { kind: 'orders-bay-kept', note: 'An assembly bay was kept: ' + d.why + '. Another tablet scanned ' + (one ? 'that piece' : 'those pieces') + ' at the same moment, or ' + (one ? 'it was' : 'they were') + ' left in the bay. Nothing is lost: bag ' + (one ? 'it' : 'them') + ', or take ' + (one ? 'it' : 'them') + ' back out at Assembly, and bay ' + d.bay + ' is given back then.' }; }
  if (d.kind === 'bay-split') return { kind: 'orders-bay-split', note: 'A piece went to another assembly bay: ' + d.why + '. Move it to bay ' + d.bay + ' with the rest of the order — bay ' + d.put + ' may be given to the next order.' };
  if (d.kind === 'bag-pieces') return { kind: 'orders-bag-pieces', note: 'A bag does not account for every piece: ' + d.why + '. A person should check the bag against the ticket.' };
  if (d.kind === 'orphan-piece') return { kind: 'orders-orphan-piece', note: 'Not applied: ' + d.why + '.' };
  if (d.kind === 'duplicate-pickup') return { kind: 'orders-duplicate-pickup', note: 'Handed over TWICE: ' + d.why + '. Check the payments on it — a cash or check paid twice is money to give back.' };
  if (d.kind === 'rack-moved-from') return { kind: 'orders-rack-moved-from', note: 'Two rack moves crossed: ' + d.why + '. Check where the clothes really are.' };
  if (d.kind === 'late-fix') return { kind: 'orders-late-fix', note: 'Changed too late: ' + d.why + '. The ticket was left as it was, and no money moved. Nothing to do, unless the clothes are still here.' };
  if (d.kind === 'unarchived') return { kind: 'orders-unarchived', note: 'Back among the shop\'s orders: ' + d.why + '. It was archived; what moved it is live again.' };
  return { kind: 'orders-' + String(d.kind || 'note'), note: String(d.why || 'an order question') };
}
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: detectConflicts, describe: describe,
  doc: 'The floor as facts. Status only moves forward (received < detailed < in process < assembled < ready < picked up); a void is terminal and refused after pickup. The station records the priced result; the fold only adds. Assembly: scans claim a bay, a bag becomes its own order in one fact, an emptied drop-off is a Split container.' });

module.exports = { fold: fold, detectConflicts: detectConflicts, describe: describe, detailView: detailView, AGG: AGG, RANK: RANK, dollars: dollars, isArchived: isArchived, orderSideWhyNot: orderSideWhyNot, ARCHIVE_HOLD_MS: ARCHIVE_HOLD_MS };
