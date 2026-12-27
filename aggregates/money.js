/* @money @drawer @fact — cash, change, and rounding (src/money/01-cash.js) */
'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');
const SHOP = require('../core/shop');

const AGG = 'money';
const MAX_CENTS = 10000000;
/* @card @money */
const MAX_PARTS = 999;
const METHODS = ['cash', 'check', 'card'];
const TWIN_BATCH_MS = 10 * 1000;
const DOUBLE_WINDOW_MS = 10 * 60 * 1000;

/* @money @fact */
function isCents(v) { return Number.isInteger(v) && v > 0 && v <= MAX_CENTS; }
/* @money @fact — a money fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @money — cents as a person reads them */
function dollars(c) { return (c < 0 ? '-' : '') + '$' + (Math.abs(c) / 100).toFixed(2); }
/* @money @clock — when the money moved */
function happened(p, e) { return (Number.isInteger(p.happenedAt) && p.happenedAt > 0 && p.happenedAt <= e.at) ? p.happenedAt : e.at; }

const CASH_ROUND = 'Cash rounding';
/* @money @fact */
function roundingBad(p, kind) {
  if (kind === 'posted') { if (p.rounding == null) return null; if (p.rounding !== true) return 'rounding is true or absent'; if (p.what !== CASH_ROUND) return 'a cash rounding up is written "' + CASH_ROUND + '"'; }
  else { if (p.kind !== 'rounding') return p.prepay != null ? 'prepay marks only a cash rounding down of a prepay' : null; if (p.reason.indexOf(CASH_ROUND + ' — ') !== 0) return 'a cash rounding down begins "' + CASH_ROUND + ' — "'; if (p.refundOf != null) return 'a cash rounding is no refund\'s correction'; if (p.prepay != null && p.prepay !== true) return 'prepay is true or absent'; if (p.prepay && !isStr(p.orderId)) return 'a cash rounding down of a prepay names its order (it is held there)'; }
  if (p.cents > 2) return 'a cash rounding is 1 or 2 cents (the Common Cents Act rounds to the nearest 5 cents)';
  if (p.store != null && !isStr(String(p.store), 8)) return 'store, when given, names the drawer\'s store';
  return null;
}
/* @money @drawer */
function cashRound(cents) {
  const said = cashSaid ? cashSaid() : null; if (!(said == null ? SHOP.CASH_ROUND : said)) return { payCents: Math.max(0, Math.round(Number(cents) || 0)), roundCents: 0 };
  return cashLaw(cents);
}
let cashSaid = null;
/* @money @drawer @settings */
function cashRule(fn) { cashSaid = typeof fn === 'function' ? fn : null; }
/* @money @drawer */
function cashLaw(cents) {
  const c = Math.round(Number(cents) || 0); if (!(c > 0)) return { payCents: Math.max(0, c), roundCents: 0 };
  const d = c % 5, pay = d <= 2 ? c - d : c + (5 - d);
  return { payCents: pay, roundCents: pay - c };
}
/* @money @drawer */
function cashTendered(owed, got, r) { const o = Math.round(Number(owed) || 0), g = Math.round(Number(got) || 0), ex = { payCents: o, roundCents: 0 }; if (!r || !r.roundCents || !(o > 0) || !(g >= o)) return r;
  if ((g - o) % 5 === 0) return ex; if (g >= r.payCents) return r; return ex; }
/* @money @drawer @render */
function changeWords(cents, got) { const c = Math.max(0, Math.round(Number(cents) || 0)), p = c % 5, n = c - p, $ = function (x) { return '$' + (x / 100).toFixed(2); };
  return (p && p <= Math.round(Number(got) || 0) % 5) ? (n ? 'Change ' + $(n) + ' + hand back their ' + p + '¢' : 'Hand back their ' + p + '¢') : 'Change ' + $(c); }
/* @money @drawer */
function cashTake(cents) { const r = cashRound(cents); return r.payCents > 0 ? r : { payCents: Math.max(0, Math.round(Number(cents) || 0)), roundCents: 0 }; }
/* @money @drawer @split */
function cashFinish(rest, cash) { const r = (cash > 0 && rest > 0) ? cashTake(rest) : null;
  if (r && r.roundCents && cash === r.payCents) return { cash: r.payCents, round: r.roundCents, owes: rest };
  return { cash: cash, round: 0, owes: cash }; }
/* @money @drawer */
function roundBeside(facts) {
  const ok = (facts || []).filter(function (f) { return f && f.type === 'payment.taken' && f.payload && f.payload.method === 'cash' && !f.payload.alloc; });
  const big = function (a, b) { return b.payload.cents - a.payload.cents; };
  return ok.filter(function (f) { return !f.payload.prepay; }).sort(big).concat(ok.filter(function (f) { return f.payload.prepay; }).sort(big));
}
/* @money @drawer */
function cashRoundSale(owed, facts) {
  const r = cashTake(owed); if (!r.roundCents) return r;
  const b = roundBeside(facts);
  return (r.roundCents > 0 ? b.length > 0 : b.some(function (f) { return (f.payload.cents || 0) >= -r.roundCents; })) ? r : { payCents: Math.max(0, Math.round(Number(owed) || 0)), roundCents: 0 };
}
/* @money @drawer @fact */
function cashRoundFacts(facts, o) {
  o = o || {}; const r = Math.round(Number(o.roundCents) || 0), out = (facts || []).map(function (f) { return { type: f.type, key: f.key, payload: Object.assign({}, f.payload) }; });
  if (!r) return out;
  if (Math.abs(r) > 2) throw new Error('cashRoundFacts: a cash rounding is 1 or 2 cents, not ' + r);
  const beside = roundBeside(out), custId = o.custId || (beside[0] && beside[0].payload.custId), owed = Math.round(Number(o.owed) || 0);
  const oid0 = o.orderId || null;
  const why = CASH_ROUND + ' — the Common Cents Act: ' + dollars(owed) + ' owed, ' + dollars(owed + r) + ' taken in cash';
  const at = function (p, x) { if (o.store != null) x.store = String(o.store); else if (p && p.store != null) x.store = String(p.store); return x; };
  if (r > 0) {
    const t = beside[0] || null, oid = (t && t.payload.orderId) || oid0;
    const ch = at(t && t.payload, { custId: custId, cents: r, what: CASH_ROUND, rounding: true }), pp = at(t && t.payload, { custId: custId, cents: r, method: 'cash', note: CASH_ROUND });
    if (oid) { ch.orderId = oid; pp.orderId = oid; } if (o.route || (t && t.payload.route)) pp.route = true;
    out.push({ type: 'charge.posted', key: custId, payload: ch }, { type: 'payment.taken', key: custId, payload: pp });
    return out;
  }
  const t = beside.filter(function (f) { return f.payload.cents >= -r; })[0];
  if (!t || !(owed + r > 0)) throw new Error('cashRoundFacts: a cash rounding down of ' + (-r) + '¢ needs a cash payment to carry it (ask cashRoundSale first)');
  t.payload.cents += r;
  const a = at(t.payload, { custId: t.payload.custId, cents: -r, reason: why, kind: 'rounding', offBook: !t.payload.ar }); if (t.payload.orderId) a.orderId = t.payload.orderId;
  if (t.payload.prepay && t.payload.orderId) a.prepay = true;
  return out.filter(function (f) { return !(f.type === 'payment.taken' && f.payload.cents <= 0); }).concat([{ type: 'charge.adjusted', key: a.custId, payload: a }]);
}
/* @money @fact */
function isRounding(type, p) { return !!p && ((type === 'charge.posted' && p.rounding === true) || (type === 'charge.adjusted' && p.kind === 'rounding')); }
/* @money @report */
function cashRoundings(money) {
  const out = [];
  ((money && money.charges) || []).forEach(function (c) { if (c && c.rounding && !c.voided) out.push({ id: c.id, custId: c.custId, orderId: c.orderId || null, cents: c.cents, at: c.at || 0, store: c.store == null ? null : String(c.store) }); });
  ((money && money.adjustments) || []).forEach(function (a) { if (a && a.kind === 'rounding') out.push({ id: a.id, custId: a.custId, orderId: a.orderId || null, cents: -a.cents, at: a.at || 0, store: a.store == null ? null : String(a.store) }); });
  return out.sort(function (x, y) { return (x.at - y.at) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0); });
}
registry.registerType('charge.posted', { aggregate: AGG, tier: 'immediate',
  doc: 'Money a customer owes: an order priced and handed over, or put on account. payload {custId, cents, orderId?, what?, rounding?, store?}. key = custId.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (p.what != null && !(typeof p.what === 'string' && p.what.length <= 200)) return 'what is short text'; if (p.onAccount != null && typeof p.onAccount !== 'boolean') return 'onAccount (billed to the account) is true or false'; return roundingBad(p, 'posted'); } });
registry.registerType('charge.voided', { aggregate: AGG, tier: 'immediate',
  doc: 'A charge taken back (its order was voided). payload {chargeId, reason}. Names the charge fact; nothing is deleted.',
  validate: function (p) { if (!isStr(p.chargeId)) return 'chargeId is required'; if (!isStr(p.reason, 200)) return 'a void needs a reason'; return null; } });
registry.registerType('money.merged', { aggregate: AGG, tier: 'immediate', doc: 'A duplicate customer merged into the one kept: its money counts for the keeper, before and after. payload {from, into, by?}.',
  validate: function (p) { if (!isStr(p.from) || !isStr(p.into)) return 'from and into name the customers'; if (p.from === p.into) return 'a customer is not merged into itself'; if (p.by != null && !isStr(p.by, 80)) return 'by is a name'; return null; } });
registry.registerType('charge.adjusted', { aggregate: AGG, tier: 'immediate',
  doc: 'A correction that lowers what a customer owes WITHOUT money moving (a duplicate reversed, a tax fix, a write-off). payload {custId, cents, reason, orderId?, chargeId?, kind? (writeoff; rounding — the Common Cents Act\'s cash rounding DOWN, 1 or 2 cents, its reason "Cash rounding — …", with store? the drawer, and prepay? — true when it rounds a PREPAY: held against its order like the prepay, never on what they owe; it follows the clothes onto a bag with rounding.moved), happenedAt?, offBook? (a refund\'s own correction — core/refund.js: true when the money given back was never on the A/R book, a counter payment, so the correction stays off the book too; false when it was an A/R payment, so the correction is on the book), refundOf? (a refund\'s own correction that names the order whose A/R row the money came off — orderId — also names the ticket it was a refund of; the hub counts it against that ticket\'s approved refund)}.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (!isStr(p.reason, 200)) return 'a correction needs a reason';
    if (p.offBook != null && typeof p.offBook !== 'boolean') return 'offBook (a refund\'s correction: was the money given back on the A/R book?) is true or false';
    if (p.refundOf != null && !(isStr(p.refundOf) && isStr(p.orderId) && p.reason.indexOf('refunded — ') === 0)) return 'refundOf names the ticket a refund was of, only on that refund\'s own correction ("refunded — …") beside the order it names';
    return roundingBad(p, 'adjusted'); } });
registry.registerType('payment.taken', { aggregate: AGG, tier: 'immediate',
  doc: 'Money received. payload {custId, cents, method: cash|check|card, orderId?, prepay?, alloc? ([{orderId, cents}] a prepay\'s bags; or [{orderId?, cents, ar?, note?}] the rows of ONE charge that paid several orders), cp?: {orderid, retref?, last4?, brand?, auth? (the brand and approval code of the card: the PAID · card line of the ticket, the older system o.payCard), part? (one payer\'s record of a charge that paid several customers\' orders)}, checkNo?, happenedAt?, auto? (monthly: the unattended monthly card charge)}. A CARD payment must carry its CardPointe order id. A PREPAY (money taken before the clothes are handed over) must name its order.',
  validate: function (p) {
    if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS;
    if (METHODS.indexOf(p.method) < 0) return 'method must be one of ' + METHODS.join('|');
    if (p.method === 'card' && !(p.cp && isStr(p.cp.orderid, 24))) return 'a card payment must carry its CardPointe order id (cp.orderid)';
    if (p.note != null && !(typeof p.note === 'string' && p.note.length <= 200)) return 'note is short text';
    if (p.ar != null && typeof p.ar !== 'boolean') return 'ar (a payment on the account, the older system arCollect) is true or false';
    if (p.cp && p.cp.part != null && !(Number.isInteger(p.cp.part) && p.cp.part >= 1 && p.cp.part <= MAX_PARTS)) return 'cp.part numbers the part of one card charge that pays one order (1..' + MAX_PARTS + ')';
    if (p.store != null && !isStr(String(p.store), 8)) return 'store, when given, names a store';
    if (p.happenedAt != null && !(Number.isInteger(p.happenedAt) && p.happenedAt > 0)) return 'happenedAt is a time (ms)';
    if (p.prepay != null && typeof p.prepay !== 'boolean') return 'prepay is true or false';
    if (p.auto != null && !(p.auto === 'monthly' && p.method === 'card')) return 'auto names an unattended card charge: monthly (the older system "Card (monthly auto)")';
    if (p.hubRecovered != null && !(p.hubRecovered === true && p.method === 'card')) return 'hubRecovered marks a card capture the hub recorded after the register window died, on a card payment only';   /* @card */
    if (p.cp && p.cp.store != null && !isStr(String(p.cp.store), 8)) return 'cp.store names the store whose card account ran the charge';   /* @card */
    if (p.prepay && !isStr(p.orderId)) return 'a prepay names the order it pays toward';
    if (p.full != null && (typeof p.full !== 'boolean' || !p.prepay)) return 'full (this prepay paid its order in full.prepaid) is true or false, on a prepay only';
    if (p.alloc != null) {
      if (!Array.isArray(p.alloc) || !p.alloc.length || p.alloc.length > (p.prepay ? 50 : MAX_PARTS)) return p.prepay ? 'alloc lists where a prepay sits (1..50 bags)' : 'alloc lists the rows of one charge — the orders it paid (1..' + MAX_PARTS + ')';
      if (p.prepay) { if (!p.alloc.every(function (a) { return a && isStr(a.orderId) && isCents(a.cents); })) return 'alloc: each part names an order and whole cents'; }
      else {
        if (!p.alloc.every(function (a) { return a && (a.orderId == null || isStr(a.orderId)) && isCents(a.cents) && (a.ar == null || typeof a.ar === 'boolean') && (a.note == null || (typeof a.note === 'string' && a.note.length <= 200)); })) return 'alloc: each row names its order (or none), whole cents, and the older system\'s A/R flag and note when it has them';
        if (p.orderId != null && !p.alloc.some(function (a) { return a.orderId === p.orderId; })) return 'the payment\'s order must be one of its rows';
      }
      if (p.alloc.reduce(function (s, a) { return s + a.cents; }, 0) !== p.cents) return 'alloc must add up to the payment';
    }
    return null; } });
registry.registerType('deposit.moved', { aggregate: AGG, tier: 'immediate',
  doc: 'Prepaid money follows the clothes: part of a prepay moves from one order to another (a bag). payload {paymentId, from, to, cents}. Never more than sits on `from`.',
  validate: function (p) { if (!isStr(p.paymentId) || !isStr(p.from) || !isStr(p.to)) return 'paymentId, from and to are required'; if (p.from === p.to) return 'from and to must differ'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; return null; } });
registry.registerType('rounding.moved', { aggregate: AGG, tier: 'immediate',
  doc: 'a cash prepay\'s rounding DOWN (held on its order) follows the clothes onto a bag. payload {custId, from, to, cents (1..2)}. No money moves; never more than `from` holds.',
  validate: function (p) { if (!isStr(p.custId) || !isStr(p.from) || !isStr(p.to)) return 'custId, from and to are required'; if (p.from === p.to) return 'from and to must differ'; if (!(Number.isInteger(p.cents) && p.cents >= 1 && p.cents <= 2)) return 'a cash rounding is 1 or 2 cents (the Common Cents Act rounds to the nearest 5 cents)'; return null; } });
registry.registerType('credit.earmarked', { aggregate: AGG, tier: 'immediate',
  doc: 'Store credit set against a live order before any money is taken. payload {custId, orderId, cents}. Drawn at the hand-over by credit.used naming the order.',
  validate: function (p) { if (!isStr(p.custId) || !isStr(p.orderId)) return 'custId and orderId are required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; return null; } });
registry.registerType('credit.earmarkMoved', { aggregate: AGG, tier: 'immediate',
  doc: 'Earmarked credit follows the clothes onto a bag. payload {custId, from, to, cents}.',
  validate: function (p) { if (!isStr(p.custId) || !isStr(p.from) || !isStr(p.to)) return 'custId, from and to are required'; if (p.from === p.to) return 'from and to must differ'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; return null; } });
registry.registerType('credit.earmarkReleased', { aggregate: AGG, tier: 'immediate',
  doc: 'Earmarked credit goes back to the customer\'s purse (no open bag was left to take it — the older system "Credit remainder unused"). payload {custId, orderId, cents, reason}.',
  validate: function (p) { if (!isStr(p.custId) || !isStr(p.orderId)) return 'custId and orderId are required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (!isStr(p.reason, 200)) return 'a release needs a reason'; return null; } });
registry.registerType('deposit.forgiven', { aggregate: AGG, tier: 'immediate',
  doc: 'A bag of a fully prepaid order left owing 1-2 cents by per-bag tax rounding: forgiven. payload {custId, orderId, cents (1..2)}.',
  validate: function (p) { if (!isStr(p.custId) || !isStr(p.orderId)) return 'custId and orderId are required'; if (!(Number.isInteger(p.cents) && p.cents >= 1 && p.cents <= 2)) return 'only 1 or 2 cents of rounding is ever forgiven'; return null; } });
registry.registerType('payment.voided', { aggregate: AGG, tier: 'immediate',
  doc: 'A payment taken back the same day (voided at the processor or the register). payload {paymentId, reason, reversal? (true: the owner\'s 💳 Payments & reversals — the older system payReverseRun: the order untouched, what they owe goes back up), store? (the drawer the cash left: the station that handed it back — the older system takenStore:homeStore())}.',
  validate: function (p) { if (!isStr(p.paymentId)) return 'paymentId is required'; if (!isStr(p.reason, 200)) return 'a void needs a reason'; if (p.reversal != null && p.reversal !== true) return 'reversal is true or absent'; return backBad(p); } });
registry.registerType('payment.refunded', { aggregate: AGG, tier: 'immediate',
  doc: 'Money given back after settlement. payload {paymentId, cents, reason, cp?: {retref}, reversal? (true: the owner\'s 💳 Payments & reversals), orderId? (the order it was refunded on — a prepay spread over bags gives back that bag\'s share), store? (the drawer the cash left — the older system takenStore:homeStore())}. Never more than is left on the payment.',
  validate: function (p) { if (!isStr(p.paymentId)) return 'paymentId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (!isStr(p.reason, 200)) return 'a refund needs a reason'; if (p.reversal != null && p.reversal !== true) return 'reversal is true or absent'; return backBad(p); } });
/* @money @fold @card — what a money fact must look like, and payments that look alike (src/money/02-checks.js) */
/* @money @refund @drawer — refuses a give-back naming a store or an order that is not one */
function backBad(p) { if (p.store != null && !isStr(String(p.store), 8)) return 'store, when given, names the store whose drawer the money left'; if (p.orderId != null && !isStr(p.orderId)) return 'orderId, when given, names the order'; return null; }
/* @money @refund @report — a give-back as the reports list it */
function backRow(r, p) { if (p.store != null) r.store = String(p.store); if (p.orderId) r.orderId = p.orderId; if (p.reversal) r.reversal = true; return r; }
registry.registerType('payment.attached', { aggregate: AGG, tier: 'immediate',
  doc: 'a payment that named no order, set against the orders it paid — no money moves. payload {paymentId, custId, rows: [{orderId, cents}] (each order once, adding up to no more than the payment), reason, by? (who set it, as Activity shows it)}. The money fold refuses it unless the payment is live, untouched (not voided, refunded, reversed or a prepay) and names no order yet, and each order is this customer\'s, charged to them and open by at least its part.',
  validate: function (p) {
    if (!isStr(p.paymentId, 120)) return 'paymentId names the payment'; if (!isStr(p.custId)) return 'custId is required';
    if (!Array.isArray(p.rows) || !p.rows.length || p.rows.length > 50) return 'rows lists the orders the payment paid (1..50)';
    const seen = Object.create(null);
    for (let i = 0; i < p.rows.length; i++) { const r = p.rows[i]; if (!r || !isStr(r.orderId) || !isCents(r.cents)) return 'rows: each names an order and whole cents'; if (seen[r.orderId]) return 'rows: an order is named once'; seen[r.orderId] = 1; }
    if (!isStr(p.reason, 200)) return 'setting a payment against its orders needs a reason'; if (p.by != null && !isStr(p.by, 60)) return 'by is a short name';
    return null; } });
/* @money @order @fold */
function attachWhy(p, pay, charges, adjustments, byOrder, keep) {
  if (!pay) return 'payment ' + p.paymentId + ' is not on file';
  const k = keep(pay.custId), rows = p.rows || [], want = Object.create(null); let sum = 0;
  if (keep(p.custId) !== k) return 'payment ' + pay.id + ' is another customer\'s';
  if (pay.voided) return 'payment ' + pay.id + ' was voided';
  if ((pay.refunded || 0) > 0 || (pay.reversed || 0) > 0) return 'money was given back on payment ' + pay.id;
  if (pay.prepay) return 'payment ' + pay.id + ' is a prepay — it follows its clothes, never set against orders afterwards';
  if (pay.attached) return 'payment ' + pay.id + ' was set against its orders already';
  if (pay.orderId || (pay.rows && pay.rows.length) || Object.keys(pay.alloc || {}).length) return 'payment ' + pay.id + ' already names the orders it paid';
  for (let i = 0; i < rows.length; i++) { if (want[rows[i].orderId]) return 'order ' + rows[i].orderId + ' is named twice'; want[rows[i].orderId] = { ch: 0, other: 0, adj: 0 }; sum += rows[i].cents; }
  if (sum > pay.cents) return 'the orders add up to ' + dollars(sum) + ', more than the ' + dollars(pay.cents) + ' payment';
  for (const c of charges) { const w = (c && c.orderId && !c.voided) ? want[c.orderId] : null; if (!w) continue; if (keep(c.custId) === k) w.ch += c.cents; else w.other += c.cents; }
  (adjustments || []).forEach(function (a) { const w = (a && a.orderId) ? want[a.orderId] : null; if (w && keep(a.custId) === k) w.adj += a.cents; });
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], w = want[r.orderId], m = (byOrder && byOrder[r.orderId]) || {};
    if (w.other > 0) return 'order ' + r.orderId + ' is charged to another customer';
    if (w.ch <= 0) return 'nothing is charged to this customer on order ' + r.orderId + ' (never handed over, voided, or not theirs)';
    const open = w.ch - w.adj + (m.deposit || 0) - (m.paid || 0) - (m.credit || 0);
    if (r.cents > open) return 'only ' + dollars(Math.max(0, open)) + ' is open on order ' + r.orderId + ', less than ' + dollars(r.cents);
  }
  return null;
}
/* @money @order @ar @fold */
function attachDo(s, e, p) {
  const pay = s.payments.get(p.paymentId), sum = p.rows.reduce(function (t, r) { return t + r.cents; }, 0);
  const row = function (oid, c) { return { orderId: oid, cents: c, ar: pay.ar, note: pay.note, refunded: 0, reversed: 0, att: true }; };
  pay.rows = p.rows.map(function (r) { return row(r.orderId, r.cents); }); if (sum < pay.cents) pay.rows.push(row(null, pay.cents - sum));
  p.rows.forEach(function (r) { alloc(s, pay, r.orderId, r.cents); });
  pay.attached = { id: e.id, at: e.at, by: p.by || null, reason: p.reason };
  if (pay.ar || ledgerCopy(pay)) p.rows.forEach(function (r) { s.arNet[r.orderId] = (s.arNet[r.orderId] || 0) - r.cents; });
}
/* @money @ar @fold */
function attachBack(pay, p, type, net) {
  const whole = type === 'payment.voided'; if (whole ? (pay.refunded || 0) > 0 : p.cents > pay.cents - (pay.refunded || 0)) return;
  let owe = whole ? pay.cents : p.cents; const room = pay.rows.map(function (r) { return r.cents - (whole ? 0 : (r.refunded || 0)); });
  const put = function (r, i) { const t = Math.min(owe, room[i]); if (t > 0) { room[i] -= t; owe -= t; if (r.att && r.orderId) net[r.orderId] = (net[r.orderId] || 0) + t; } };
  pay.rows.forEach(function (r, i) { if (p.orderId && r.orderId === p.orderId) put(r, i); });
  if (!whole && p.reversal && !p.orderId) pay.rows.forEach(function (r, i) { if (owe > 0 && !r.orderId) put(r, i); });
  pay.rows.forEach(function (r, i) { if (owe > 0) put(r, i); });
}
/* @money @refund @fold — a PREPAY given back */
function prepayGivenBack(pay, a, cents, orderId, reversal) {
  a.deposits -= cents; if (reversal) a.refunded += cents;
  const oids = Object.keys(pay.alloc); if (orderId && pay.alloc[orderId] != null) oids.unshift(oids.splice(oids.indexOf(orderId), 1)[0]); else oids.reverse();
  let owe = cents; oids.forEach(function (oid) { const take = Math.min(owe, Math.max(0, (pay.alloc[oid] || 0) - (pay.refBy[oid] || 0))); if (take > 0) { pay.refBy[oid] = (pay.refBy[oid] || 0) + take; owe -= take; } });
}

const DRAWER_ALERT_CENTS = 100;
const DRAWER_COUNT_KEYS = ['100', '50', '20', '10', '5', '1', 'q', 'd', 'n', 'p'];
/* @drawer @fact — a drawer's bill-and-coin count */
function drawerCountsBad(c) { if (c == null) return null; if (typeof c !== 'object' || Array.isArray(c)) return 'counts is {bill or coin: how many}'; const ks = Object.keys(c); if (ks.length > DRAWER_COUNT_KEYS.length) return 'counts holds the ten bills and coins the older system counts'; for (let i = 0; i < ks.length; i++) { const n = c[ks[i]]; if (DRAWER_COUNT_KEYS.indexOf(ks[i]) < 0) return 'counts: ' + String(ks[i]).slice(0, 12) + ' is not one of the bills and coins the older system counts'; if (typeof n !== 'number' || !isFinite(n) || n < 0 || n > 100000) return 'counts: how many ' + ks[i] + ' is 0..100000'; } return null; }
registry.registerType('drawer.opened', { aggregate: AGG, tier: 'immediate',
  doc: 'A drawer opens at its float. payload {store, float (cents), counted (cents, the morning double-check), counts? (the bills and coins the older system counts: {"100".."1", q, d, n, p: how many})}. key = store. It opens at the float WHATEVER is counted.',
  validate: function (p) { if (!isStr(String(p.store == null ? '' : p.store), 8)) return 'store is required'; if (!isCents(p.float)) return 'float must be whole cents'; if (!(Number.isInteger(p.counted) && p.counted >= 0 && p.counted <= MAX_CENTS)) return 'counted must be whole cents'; return drawerCountsBad(p.counts); } });
registry.registerType('drawer.closed', { aggregate: AGG, tier: 'immediate',
  doc: 'The evening count. payload {store, openedId, counted (cents), counts? (the bills and coins the older system counts), matched? (true: an owner or manager counted the drawer to the expected amount the screen showed — counted is that amount, with no bills and coins), target?}. Over/short and the deposit are FOLDED from it, never typed.',
  validate: function (p) { if (!isStr(String(p.store == null ? '' : p.store), 8)) return 'store is required'; if (!isStr(p.openedId)) return 'openedId names the drawer it closes'; if (!(Number.isInteger(p.counted) && p.counted >= 0 && p.counted <= MAX_CENTS)) return 'counted must be whole cents'; return drawerCountsBad(p.counts) || drawerMatchedBad(p) || (p.target != null && !isCents(p.target) ? 'target is the float in whole cents' : null); } });
/* @drawer @fact */
function drawerMatchedBad(p) { if (p.matched == null) return null; if (p.matched !== true) return 'matched, when given, is true: the drawer was counted to the expected amount'; return (p.counts && Object.keys(p.counts).length) ? 'a close counted to the expected amount carries no bills and coins' : null; }

registry.registerType('credit.issued', { aggregate: AGG, tier: 'immediate',
  doc: 'Store credit given. payload {custId, cents, reason, proposalId?} (a review reward, change kept, goodwill for a mistake; proposalId: the suggested credit this approves). It does not change the balance until it is used.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (!isStr(p.reason, 200)) return 'credit needs a reason'; if (p.proposalId != null && !isStr(p.proposalId, 120)) return 'proposalId names a suggested credit'; return null; } });
registry.registerType('credit.proposed', { aggregate: AGG, tier: 'immediate',
  doc: 'Store credit SUGGESTED for the owner to approve (moves no money). payload {custId, cents, reason, by?, cpOrder?} — by: who suggested it, as Activity shows it; cpOrder: the CardPointe order a manager\'s settle of a held card answer took more than it could pay — that money is owed back to the customer, so the suggestion is approved, never declined.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (!isStr(p.reason, 200)) return 'a suggested credit needs a reason'; if (p.by != null && !isStr(p.by, 60)) return 'by is a short name'; if (p.cpOrder != null && !isStr(p.cpOrder, 40)) return 'cpOrder names a CardPointe order'; return null; } });
registry.registerType('credit.declined', { aggregate: AGG, tier: 'immediate',
  doc: 'A suggested store credit the owner declined (moves no money). payload {proposalId, reason?}.',
  validate: function (p) { if (!isStr(p.proposalId, 120)) return 'proposalId names a suggested credit'; if (p.reason != null && p.reason !== '' && !isStr(p.reason, 200)) return 'the reason is short text'; return null; } });
registry.registerType('credit.removed', { aggregate: AGG, tier: 'immediate', doc: 'Store credit taken away by the owner. payload {custId, cents, reason}. It pays nothing.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (!isStr(p.reason, 200)) return 'a reason is required'; return null; } });
registry.registerType('credit.used', { aggregate: AGG, tier: 'immediate',
  doc: 'Store credit spent toward what the customer owes. payload {custId, cents, orderId?, note?}. Never more than is available.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (p.note != null && !(typeof p.note === 'string' && p.note.length <= 200)) return 'note is short text'; return null; } });
registry.registerType('money.logged', { aggregate: AGG, tier: 'immediate', doc: 'A money line for the activity log, or an alarm. payload {title, detail, custId?, alarm? (true: the hub tells a person)}.',
  validate: function (p) { if (!isStr(p.title, 80)) return 'title is the line\'s name'; if (typeof p.detail !== 'string' || p.detail.length > 600) return 'detail is the line, up to 600 characters'; if (p.custId != null && !isStr(p.custId)) return 'custId names the customer'; if (p.alarm != null && p.alarm !== true) return 'alarm is true or absent'; return null; } });
registry.registerType('money.noted', { aggregate: AGG, tier: 'immediate', doc: 'The note on a copied A/R row. payload {src, note}.',
  validate: function (p) { if (!isStr(p.src, 120)) return 'src names the row'; return (typeof p.note === 'string' && p.note.length <= 200) ? null : 'note is short text'; } });

/* @money @card @fold */
function cardShapeClash(byBase, cp) { const b = byBase.get(String(cp.orderid)); if (!b) return null; return cp.part ? b.whole : b.part; }
/* @money @card @fold */
function cardShapeNote(byBase, cp, id, st) { const k = String(cp.orderid), b = byBase.get(k) || { whole: null, part: null }; if (cp.part) { if (!b.part) { b.part = id; if (st != null) b.st = st; } } else b.whole = id; byBase.set(k, b); }
/* @money @card @fold */
function partElsewhere(byBase, base, st) { const b = byBase.get(String(base)); return (b && b.part && b.st != null && b.st !== st) ? b.part : null; }
/* @money @card @fold */
function orderlessTwin(s, prevId, p, e) {
  const prev = s.payments.get(prevId);
  if (!prev || prev.method !== 'card' || prev.voided || prev.refunded || prev.reversed || prev.prepay || prev.orderId || (prev.rows && prev.rows.length) || p.prepay || (prev.cp && prev.cp.part)) return false;
  if (!(p.orderId || (p.alloc || []).some(function (x) { return x && x.orderId; }))) return false;
  if (prev.cents !== p.cents || res(s, prev.custId) !== res(s, p.custId)) return false;
  s.payments.delete(prevId); acct(s, prev.custId).paid -= prev.cents;
  s.notes.push({ kind: 'duplicate', eventId: prevId, of: e.id, cpOrder: String(p.cp.orderid), why: 'CardPointe order ' + String(p.cp.orderid) + ' recorded twice — on no order, then on the order it paid: the order\'s own is counted' });
  return true;
}
/* @money @card */
function cpPaymentsOf(money, orderid) { const o = String(orderid || ''); if (!o) return []; return ((money && money.payments) || []).filter(function (x) { return !!(x && x.cp && String(x.cp.orderid) === o); }); }
/* @money @ar @fold */
function arBook(e, p, net, first, charges, payments, notes) {
  const oid = p.orderId, v1r = !!(p.src && /^v1ledger:/.test(p.src));
  if (e.type === 'charge.posted' && oid && (p.onAccount || v1r)) {
    if (!v1r && (net[oid] || 0) >= p.cents) { charges.set(e.id, { id: e.id, custId: p.custId, cents: p.cents, orderId: oid, at: happened(p, e), voided: true, duplicateOf: first[oid] || null, note: p.what || '', src: null, onAccount: true });
      notes.push({ kind: 'double-bill', eventId: e.id, of: first[oid] || null, orderId: oid, custId: p.custId, cents: p.cents, why: 'order ' + oid + ' is already on the account for ' + dollars(net[oid]) + '; a second charge of ' + dollars(p.cents) + ' (fact ' + e.id + ') was not added' }); return true; }
    net[oid] = (net[oid] || 0) + p.cents; if (!first[oid]) first[oid] = e.id; return false; }
  if (e.type === 'charge.voided') { const c = charges.get(p.chargeId); if (c && !c.voided && c.orderId && (c.onAccount || (c.src && /^v1ledger:/.test(c.src)))) net[c.orderId] = (net[c.orderId] || 0) - c.cents; return false; }
  if (!oid && e.type !== 'payment.voided' && e.type !== 'payment.refunded') return false;
  if ((e.type === 'charge.adjusted' && p.offBook !== true  ) || ((e.type === 'payment.taken' || e.type === 'credit.used') && (p.ar || v1r))) { net[oid] = (net[oid] || 0) - p.cents; return false; }
  if ((e.type === 'payment.voided' || e.type === 'payment.refunded') && p.reversal) { const pay = payments.get(p.paymentId); if (pay && pay.orderId && (pay.ar || (pay.src && /^v1ledger:/.test(pay.src))) && !pay.voided) net[pay.orderId] = (net[pay.orderId] || 0) + (e.type === 'payment.voided' ? pay.cents : p.cents);
    else if (pay && pay.attached && pay.rows && (pay.ar || ledgerCopy(pay)) && !pay.voided) attachBack(pay, p, e.type, net); }
  return false;
}
/* @money @ar @collections — the backstop behind the customer hold */
function doubleCollect(e, p, cols, notes) {
  if (e.type !== 'payment.taken' || p.prepay || (p.method !== 'cash' && p.method !== 'check')) return;
  const onAcct = !!p.ar, oid = onAcct ? null : (p.orderId || null); if (!onAcct && !oid) return;
  const key = p.custId + '|' + p.cents + '|' + p.method + '|' + (onAcct ? 'ar' : 'o:' + oid), at = happened(p, e), mine = cols.get(key) || [];
  const twin = mine.filter(function (c) { return c.station !== e.station && Math.abs(c.at - at) <= DOUBLE_WINDOW_MS; })[0];
  if (twin) notes.push({ kind: 'double-collect', eventId: e.id, of: twin.id, custId: p.custId, cents: p.cents, why: dollars(p.cents) + ' ' + p.method + ' taken ' + (onAcct ? 'on the account of ' + p.custId : 'for order ' + oid) + ' at two stations (' + twin.station + ' and ' + e.station + '), ' + Math.round(Math.abs(at - twin.at) / 60000) + ' min apart' });
  mine.push({ id: e.id, station: e.station, at: at }); cols.set(key, mine);
}
const BARE = ['customers', 'alias', 'byOrder', 'earmarks', 'openAt', 'arNet', 'arFirst'];
/* @money @fold — a checkpoint's copy */
function bare(s) { for (let i = 0; i < BARE.length; i++) { const d = s[BARE[i]]; if (d && Object.getPrototypeOf(d) !== null) Object.setPrototypeOf(d, null); } }
/* @money @fold @credit — the drawer, credit, and which payment belongs to which order (src/money/03-drawer-and-credit.js) */
/* @money @credit @fold — store credit's grants */
function grants(s) { return s.creditGrants || (s.creditGrants = []); }
/* @money @credit @fold — the suggested store credits */
function proposals(s) { return s.creditProposals || (s.creditProposals = []); }
/* @money @credit @fold — the suggested credit a fact names, or nothing */
function proposalOf(s, id) { const l = proposals(s); for (let i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
/* @money @credit @fold — credit used or taken away comes off the customer's OLDEST open grants first, so what is left names the newest reasons */
function drawGrants(s, custId, cents, rec) { const id = res(s, custId), g = grants(s); let n = cents; for (let i = 0; i < g.length && n > 0; i++) { if (g[i].left > 0 && res(s, g[i].custId) === id) { const t = Math.min(g[i].left, n); g[i].left -= t; n -= t; if (rec) rec.push([i, t]); } } }
/* @money @customer @fold — a merged customer → the one kept, a chain of merges */
function res(s, id) { let g = 0; while (id != null && s.alias[id] && g++ < 50) id = s.alias[id]; return id; }
/* @money @ar @fold — the account a fact counts for */
function acct(s, id) { id = res(s, id); return s.customers[id] || (s.customers[id] = { charged: 0, adjusted: 0, paid: 0, refunded: 0, balance: 0, credit: 0, deposits: 0 }); }
/* @money @order @fold — one order's money */
function om(s, id) { return s.byOrder[id] || (s.byOrder[id] = { paid: 0, deposit: 0, credit: 0, drawn: 0, forgiven: 0 }); }
/* @money @credit @order @fold */
function cuOn(s, id, cents) { const m = s.cuOn || (s.cuOn = new Map()); m.set(id, (m.get(id) || 0) + cents); om(s, id).credit += cents; }
/* @money @credit @order @fold */
function drawnOf(s, id) { const em = s.earmarks[id]; return (em ? em.drawn : 0) + ((s.cuOn && s.cuOn.get(id)) || 0); }
/* @money @order @fold — part of a payment set against an order */
function alloc(s, pay, orderId, cents) { pay.alloc[orderId] = (pay.alloc[orderId] || 0) + cents; if (!pay.alloc[orderId]) delete pay.alloc[orderId]; const o = om(s, orderId); o.paid += cents; if (pay.prepay) o.deposit += cents; }
/* @money @drawer @fold — cash into */
function cashMove(s, store, cents) { const d = (store != null) ? s.openAt[String(store)] : null; if (d) { if (cents > 0) d.cashIn += cents; else d.cashOut -= cents; } }
/* @money @drawer @fold — what a drawer should hold, in cents */
function drawerExpected(d) { return d.float + d.cashIn - d.cashOut; }
/* @money @drawer @fold */
function drawerPullOf(p, d) { if (p.target != null) { const over = p.counted - p.target; return over > 0 ? Math.floor(over / 100) * 100 : 0; } return Math.max(0, p.counted - d.float); }
/* @money @drawer */
function drawerCarry(drawers, store, target) {
  let last = null; (drawers || []).forEach(function (d) { if (d && !d.open && String(d.store) === String(store) && (!last || (d.closedAt || 0) >= (last.closedAt || 0))) last = d; });
  const coins = (last && last.target != null && last.leaves != null) ? last.leaves - last.target : -1;
  return (coins >= 0 && coins < 100) ? target + coins : target;
}
/* @money @drawer @order @fold */
function roundOn(s, row, p, signed) {
  row.rounding = true; if (p.store != null) row.store = String(p.store);
  if (p.orderId) { const o = om(s, p.orderId); if (signed > 0) o.roundUp = (o.roundUp || 0) + signed; else { o.roundDown = (o.roundDown || 0) - signed; if (p.prepay === true) o.roundHeld = (o.roundHeld || 0) - signed; } }
  const d = p.store != null ? s.openAt[String(p.store)] : null; if (d) d.rounding = (d.rounding || 0) + signed;
}
/* @money @ar @fold — a balance is charged − adjusted − paid + refunded, worked out again after each fact for every account that fact could have moved */
function settle(s, p) {
  const c = p.chargeId != null ? s.charges.get(p.chargeId) : null, x = p.paymentId != null ? s.payments.get(p.paymentId) : null;
  const ids = [p.custId, p.into, p.from, c && c.custId, x && x.custId];
  for (let i = 0; i < ids.length; i++) { if (ids[i] == null) continue; const a = s.customers[res(s, ids[i])]; if (a) a.balance = a.charged - a.adjusted - a.paid + a.refunded; }
}
/* @money @card @fold — a card payment's look-alike key as recorded */
function lookAlikeNote(s, pay) {
  const l4 = pay.cp && pay.cp.last4; if (pay.method !== 'card' || !l4) return;
  const k = JSON.stringify([pay.custId, pay.cents, pay.orderId || '', l4]), first = s.lkFirst.get(k);
  if (first == null) { s.lkFirst.set(k, pay.id); return; }
  s.lkTwin.add(first); s.lkTwin.add(pay.id);
}
/* @money @card @fold */
function dropTwin(s, e, p, back, cred, hands) {
  if (p.ar) return;
  if (LEFT1056.test(String(p.note || '')) && leftOf(s, String((p.cp && p.cp.orderid) || ''))) (s.leftAside || (s.leftAside = new Map())).set(String(e.station || ''), { cust: res(s, p.custId), cents: p.cents, pay: e.id, swap: swapOf1056(s, p) });    
  else if (LEFT1056.test(String(p.note || ''))) leftPrepay(s, String((p.cp && p.cp.orderid) || ''), p, e);
  const base = String((p.cp && p.cp.orderid) || ''), tr = twinRows(p), cust = res(s, p.custId), todo = [], hl = (hands && hands.list) || [], list = p.prepay ? [] : tr.oids.slice(); let off = 0, fee = tr.fee;
  const saleOn = function (oid) { return hl.map(function (id) { return s.charges.get(id); }).filter(function (c) { return !!c && String(c.orderId || '') === oid && res(s, c.custId) === cust; }); };
  if (s.handCharge) {
    hl.forEach(function (id) { const c = s.charges.get(id); if (c && c.orderId && res(s, c.custId) === cust && list.indexOf(String(c.orderId)) < 0) list.push(String(c.orderId)); });
    list.forEach(function (oid) {
      let mine = saleOn(oid)[0] || null;
      if (!mine && !hl.length) { const m0 = (s.handCharge.get(oid) || []).filter(function (x) { const c = s.charges.get(x.id); return x.st === e.station && !!c && !c.voided; }).pop(); mine = m0 ? s.charges.get(m0.id) : null; }
      if (!mine) { if (tr.oids.indexOf(oid) >= 0) todo.push(oid); return; }
      let row = p.prepay ? 0 : (tr.cents[oid] || 0);
      if (row > 0 && mine.cents <= credOn(cred, oid, cust)) { fee += row; row = 0; }
      if (mine.voided) return;
      off += twinHand(s, mine.id, oid, base, e.id, row);
      if (mine.voided) creditAside(s, cred, [oid], cust, e.id, 'credit.used');
    });
  }
  creditAside(s, cred, tr.oids, cust, e.id, 'credit.earmarked', twinStamp(e), e.at);
  if (p.prepay) return;
  if (fee > 0) for (let i = (back || []).length - 1; i >= 0; i--) { const c = s.charges.get(back[i]); if (c && !c.voided && c.cents === fee && res(s, c.custId) === res(s, p.custId)) { feeAside(s, c, e.id); fee = 0; break; } }
  if (fee > 0) for (let i = hl.length - 1; i >= 0; i--) { const c = s.charges.get(hl[i]); if (c && !c.voided && c.cents === fee && res(s, c.custId) === cust && tr.oids.indexOf(String(c.orderId)) >= 0 && saleOn(String(c.orderId))[0] !== c) { feeAside(s, c, e.id); fee = 0; break; } }
  if (todo.length || fee > 0) (s.twinAfter || (s.twinAfter = new Map())).set(String(e.station || ''), { cust: cust, base: base, pay: e.id, todo: todo, oids: tr.oids, rows: tr.cents, fee: fee, off: off, cuWhole: [], bare: !tr.oids.length });
}
/* @money @card @fold */
function twinRows(p) {
  const oids = [], cents = Object.create(null), rows = (Array.isArray(p.alloc) && p.alloc.length) ? p.alloc : [{ orderId: p.orderId, cents: p.cents }]; let fee = 0;
  rows.forEach(function (a) { if (!a || a.ar) return; const o = a.orderId ? String(a.orderId) : ''; if (o && oids.indexOf(o) < 0) { oids.push(o); cents[o] = a.cents || 0; return; } fee += a.cents || 0; });
  return { oids: oids, cents: cents, fee: fee };
}
/* @money @credit @fold */
function credNote(s, e, p, draws, emDrawn, applied, ex) {
  sinceAdd(s.credSince || (s.credSince = new Map()), String(e.station || ''), { id: e.id, t: e.type, oid: String(p.orderId || ''), cents: p.cents, cust: res(s, p.custId), draws: draws || null, em: emDrawn || 0, ex: ex || 0, applied: applied !== false, aside: false, at: twinStamp(e), wall: e.at });
}
/* @money @fold */
function twinStamp(e) { return (e.hlc && Number.isFinite(e.hlc.t)) ? e.hlc.t : e.at; }
/* @money @fold */
function twinWall(w, xw) { return w == null || xw == null || Math.abs(w - xw) <= TWIN_BATCH_MS; }
/* @money @fold */
function sinceAdd(m, st, x) { let l = m.get(st); if (!l) { l = { base: null, list: [], at: 0 }; m.set(st, l); } l.list.push(x); if (l.list.length > 24) { l.list.shift(); l.at = Math.max(0, l.at - 1); } }
/* @money @card @fold */
function sinceAt(m, st, b0) {
  const l = m && m.get(st); if (!l) return null;
  if (b0 && (l.base === null || l.base === b0)) { l.base = b0; l.from = l.at; l.at = l.list.length; return l; }
  if (!b0) { m.delete(st); return null; }
  const n = { base: b0, list: l.list.slice(l.at), at: 0, from: 0 }; n.at = n.list.length; m.set(st, n); return n;
}
/* @money @credit @fold */
function credOn(cred, oid, cust) {     let n = 0; if (cred) cred.list.forEach(function (x) { if (x.t === 'credit.used' && x.oid === oid && x.cust === cust) n += x.cents; }); return n; }
/* @money @credit @fold */
function creditAside(s, cred, oids, cust, payId, type, at, wall) {
  if (!cred || (oids && !oids.length && at == null)) return;
  cred.list.slice(cred.from || 0).forEach(function (x) {
    if (x.aside || x.t !== type || x.cust !== cust || !x.applied || (oids && oids.indexOf(x.oid) < 0 && !(at != null && x.at != null && at - x.at <= TWIN_BATCH_MS && twinWall(wall, x.wall)))) return;
    const em = s.earmarks[x.oid], o = om(s, x.oid);
    if (type === 'credit.earmarked') { const c = em ? Math.min(x.cents, em.cents) : 0; if (!(c > 0)) return; x.aside = true; em.cents -= c; em.drawn = Math.min(em.drawn, em.cents); o.credit -= c; o.drawn = drawnOf(s, x.oid);
      s.notes.push({ kind: 'double-credit', eventId: x.id, of: payId, orderId: x.oid, custId: x.cust, cents: c, why: 'store credit of ' + dollars(c) + ' set against order ' + x.oid + ' (fact ' + x.id + ') came with a card payment (fact ' + payId + ') that is the same CardPointe order counted already, so it was not set against it again' }); return; }
    x.aside = true; const a = acct(s, x.cust), g = grants(s); a.credit += x.cents; a.paid -= x.cents;
    (x.draws || []).forEach(function (d) { if (g[d[0]]) g[d[0]].left += d[1]; });
    if (em && x.em) em.drawn = Math.max(0, em.drawn - x.em); if (x.ex) cuOn(s, x.oid, -x.ex);
    if ((em && x.em) || x.ex) o.drawn = drawnOf(s, x.oid);
    for (let i = s.creditUses.length - 1; i >= 0; i--) if (s.creditUses[i].id === x.id) { s.creditUses.splice(i, 1); break; }
    s.notes.push({ kind: 'double-credit', eventId: x.id, of: payId, orderId: x.oid, custId: x.cust, cents: x.cents, why: 'store credit of ' + dollars(x.cents) + ' used on order ' + x.oid + ' (fact ' + x.id + ') came with a card payment (fact ' + payId + ') that is the same CardPointe order counted already, and its hand-over was set aside — so it was not used again' });
  });
}
/* @money @credit @fold */
function cuTwinLater(s, e, p) {
  const st = String(e.station || ''), ta = s.twinAfter && s.twinAfter.get(st), oid = String(p.orderId || '');
  if (!ta || !ta.cuWhole || p.src || res(s, p.custId) !== ta.cust) return false;
  const i = ta.cuWhole.indexOf(oid); if (i < 0) return false; ta.cuWhole.splice(i, 1);
  s.notes.push({ kind: 'double-credit', eventId: e.id, of: ta.pay, orderId: oid, custId: ta.cust, cents: p.cents, why: 'store credit of ' + dollars(p.cents) + ' used on order ' + oid + ' (fact ' + e.id + ') came with a card payment (fact ' + ta.pay + ') that is the same CardPointe order counted already, and its hand-over was set aside — so it was not used again' });
  if (!ta.todo.length && !(ta.fee > 0) && !ta.cuWhole.length) s.twinAfter.delete(st);
  return true;
}
/* @money @card @fold */
function cpPaidBy(s, base, oid) { if (!base) return null; for (const x of s.payments.values()) { if (x && x.cp && String(x.cp.orderid) === base && !x.voided && ((x.alloc && x.alloc[oid]) || 0) > 0) return x; } return null; }
/* @money @card @fold */
function cpPartTwin(s, base, p) {
  const oids = twinRows(p).oids; if (!oids.length || oids.some(function (o) { const m = s.byOrder[o]; return !(m && m.paid > 0); })) return null;
  let of = null; for (let i = 0; i < oids.length; i++) { const by = cpPaidBy(s, base, oids[i]); if (!by) return null; if (!of) of = by.id; } return of;
}
/* @money @card @fold */
function twinHand(s, mineId, oid, base, payId, row) {
  const live = (s.handCharge.get(oid) || []).filter(function (x) { const c = s.charges.get(x.id); return !!c && !c.voided; });
  let i = -1; for (let j = 0; j < live.length; j++) if (live[j].id === mineId) { i = j; break; }
  const c = s.charges.get(mineId); if (c.aside) return 0;
  const st = (live[i] || {}).st, other = live.filter(function (x) { return x.st !== st; }), first = i > 0 ? (live.slice(0, i).filter(function (x) { return x.st !== st; })[0] || null) : null, by = first ? null : cpPaidBy(s, base, oid); if (!first && !by) return 0;
  if (by && row === 0) return 0;
  if (by && by.prepay && !other.length && row > 0 && row < c.cents) return twinPart(s, c, oid, by, base, payId, row);
  c.voided = true; c.duplicateOf = first ? first.id : by.id; acct(s, c.custId).charged -= c.cents;
  s.notes.push({ kind: 'double-bill', eventId: mineId, of: c.duplicateOf, orderId: oid, custId: c.custId, cents: c.cents, why: first ? 'order ' + oid + ' was handed over twice — its second card payment (fact ' + payId + ') is the same CardPointe order as the first, so its second charge of ' + dollars(c.cents) + ' (fact ' + mineId + ') was not added' : 'order ' + oid + ' was ' + (by.prepay ? 'prepaid' : 'paid') + ' with CardPointe order ' + base + ' (fact ' + by.id + ') and then handed over with the same card charge (fact ' + payId + '), so its hand-over charge of ' + dollars(c.cents) + ' (fact ' + mineId + ') was not added' });
  return c.cents;
}
/* @money @card @credit @fold */
function twinPart(s, c, oid, by, base, payId, row) {
  const rest = c.cents - row; c.cents = rest; c.aside = row; c.duplicateOf = by.id; acct(s, c.custId).charged -= row;
  s.notes.push({ kind: 'double-bill', eventId: c.id, of: by.id, orderId: oid, custId: c.custId, cents: row, why: 'order ' + oid + ' was prepaid with CardPointe order ' + base + ' (fact ' + by.id + ') and then handed over with the same card charge (fact ' + payId + '), so ' + dollars(row) + ' of its hand-over charge (fact ' + c.id + ') — what the card paid — was not added; the ' + dollars(rest) + ' the store credit paid stands' });
  return row;
}
/* @money @card @fold */
function twinLater(s, ta, e, p) {
  const oid = p.orderId ? String(p.orderId) : '', i = oid ? ta.todo.indexOf(oid) : -1;
  if (i >= 0) { ta.todo.splice(i, 1); const off = twinHand(s, e.id, oid, ta.base, ta.pay, ta.rows ? ta.rows[oid] : undefined); ta.off += off; if (off > 0 && ta.cuWhole && s.charges.get(e.id).voided) ta.cuWhole.push(oid); return off > 0; }
  if (ta.fee > 0 && (ta.off > 0 || (ta.bare && !oid)) && p.cents === ta.fee && (!oid || ta.oids.indexOf(oid) >= 0)) { ta.fee = 0; feeAside(s, s.charges.get(e.id), ta.pay); return true; }
  return false;
}
/* @money @card @credit @fold */
function leftOf(s, base) { if (!base) return null; for (const x of s.payments.values()) { if (x && x.cp && String(x.cp.orderid) === base && !x.voided && LEFT1056.test(String(x.note || ''))) return x; } return null; }
/* @money @card @credit */
const LEFT1056 = /^Card overpayment — (?:given as store credit|store credit suggested)/;
const GAVE1056 = /^Card overpayment — given as store credit/;
/* @money @card @credit @fold */
function swapOf1056(s, p) { const base = String((p.cp && p.cp.orderid) || ''), q = leftOf(s, base); return (q && GAVE1056.test(String(p.note || '')) && !GAVE1056.test(String(q.note || ''))) ? base : ''; }
/* @money @credit @fold */
function giveSwap1056(s, la, e) { const pr = proposals(s).filter(function (x) { return x.cpOrder === la.swap && res(s, x.custId) === la.cust && x.cents === la.cents && (x.status === 'open' || x.status === 'approved'); })[0] || null;
  if (pr && pr.status === 'approved') return false;
  if (pr) sugAside1056(s, pr, e.id); else (s.sugAside || (s.sugAside = new Map())).set(la.swap, { cust: la.cust, cents: la.cents, credit: e.id });
  return true; }
/* @money @credit @fold */
function copyOf1056(s, pd) { const cust = res(s, pd.custId), tag = '(CardPointe order ' + pd.cpOrder + ')';
  return proposals(s).some(function (x) { return x !== pd && x.cpOrder === pd.cpOrder && x.cents === pd.cents && res(s, x.custId) === cust && (x.status === 'open' || x.status === 'approved'); })
    || grants(s).some(function (g) { return g.cents === pd.cents && res(s, g.custId) === cust && String(g.reason || '').indexOf(tag) >= 0; }); }
/* @money @card @credit @fold */
function copyDrop1056(s, pd, e) { const cust = res(s, pd.custId), tag = '(CardPointe order ' + pd.cpOrder + ')', ow = [];
  for (const c of s.charges.values()) { if (c && !c.voided && c.cents === pd.cents && res(s, c.custId) === cust && /^Owed back — /.test(String(c.note || '')) && String(c.note).indexOf(tag) >= 0) ow.push(c); }
  if (ow.length < 2) return; const c = ow.filter(function (x) { return /^Owed back — store credit suggested/.test(String(x.note)); }).pop() || ow[ow.length - 1], k = ow[0] === c ? ow[1] : ow[0], a = acct(s, c.custId);
  c.voided = true; c.duplicateOf = k.id; a.charged -= c.cents; a.balance = a.charged - a.adjusted - a.paid + a.refunded; pd.dropped = c.id;
  s.notes.push({ kind: 'double-bill', eventId: c.id, of: k.id, orderId: c.orderId || null, custId: c.custId, cents: c.cents, leftover: true, why: 'CardPointe order ' + pd.cpOrder + '\'s left-over of ' + dollars(c.cents) + ' was charged twice (facts ' + k.id + ' and ' + c.id + ') and its suggested store credit (fact ' + pd.id + ') was declined as the second booking\'s copy (fact ' + e.id + '), so the charge of fact ' + c.id + ' was not added' }); }
/* @money @credit */
function sugAside1056(s, pr, credId) { pr.status = 'aside';
  s.notes.push({ kind: 'double-credit', eventId: pr.id, of: credId, custId: pr.custId, cents: pr.cents, swap: true, why: 'store credit of ' + dollars(pr.cents) + ' suggested (fact ' + pr.id + ') for CardPointe order ' + pr.cpOrder + '\'s left-over — another press of the same held card answer gave that ' + dollars(pr.cents) + ' as store credit (fact ' + credId + ')' }); }
/* @money @credit @fold */
function approvedTwice1056(s, e, p) { const pr = proposalOf(s, p.proposalId);
  if (!pr || (pr.status !== 'approved' && pr.status !== 'aside') && pr.status !== 'declined' || !pr.creditId || pr.creditId === e.id) return false;
  s.notes.push({ kind: 'double-credit', eventId: e.id, of: pr.creditId, custId: p.custId, cents: p.cents, proposalId: pr.id, why: 'store credit of ' + dollars(p.cents) + ' (fact ' + e.id + ') approves the suggestion ' + pr.id + ' that store credit (fact ' + pr.creditId + ') approved already — so it was not given again' }); return true; }
/* @money @card @credit @fold */
function leftPrepay(s, base, p, e) { if (!base) return; const ids = []; for (const x of s.payments.values()) { if (x && x.cp && String(x.cp.orderid) === base && !x.voided && x.prepay && res(s, x.custId) === res(s, p.custId)) ids.push(x.id); } if (!ids.length) return;
  s.notes.push({ kind: 'left-prepay', eventId: ids[0], of: e.id, custId: p.custId, cents: p.cents, cpOrder: base, why: 'CardPointe order ' + base + ' is counted as a card prepay (fact ' + ids.join(', ') + ') — another press of the same answer ' + (/store credit suggested/.test(String(p.note || '')) ? 'suggested ' + dollars(p.cents) + ' of it to the owner as the customer\'s store credit (fact ' + e.id + '), and that suggestion stands: the prepay is the same money as the suggested store credit' : 'gave ' + dollars(p.cents) + ' of it to the customer as store credit (fact ' + e.id + '), and that store credit stands: the prepay is the same money as the store credit') }); }
/* @money @card @fold */
function feeAside(s, c, payId) { c.voided = true; c.duplicateOf = payId; acct(s, c.custId).charged -= c.cents;
  s.notes.push({ kind: 'double-bill', eventId: c.id, of: payId, orderId: c.orderId || null, custId: c.custId, cents: c.cents, leftover: /^Owed back — /.test(String(c.note || '')) || undefined, why: (/^Owed back — (?:given as store credit|store credit suggested)/.test(String(c.note || '')) ? 'the left-over charge of ' : 'the card fee of ') + dollars(c.cents) + ' (fact ' + c.id + ') came with a card payment (fact ' + payId + ') that is the same CardPointe order counted already, so it was not added' }); }
/* @money @customer @fold */
function mergeRoots(s) { const out = new Set(); for (const k in s.alias) out.add(res(s, k)); return out; }
/* @card @money @fold — adding one fact to the books (src/money/04-fold.js) */
/* @money @card @drawer @credit @refund @fold — one fact into the money */
function stepOne(s, e, p) {
    const charges = s.charges, payments = s.payments, byCardOrder = s.byCardOrder, byCardBase = s.byCardBase, customers = s.customers, notes = s.notes, adjustments = s.adjustments, creditUses = s.creditUses, returns = s.returns;
    const alias = s.alias, earmarks = s.earmarks, drawers = s.drawers, openAt = s.openAt, arNet = s.arNet, arFirst = s.arFirst, arCols = s.arCols;
    if (arBook(e, p, arNet, arFirst, charges, payments, notes)) return;
    doubleCollect(e, p, arCols, notes);
    if (e.type === 'money.logged') { if (p.alarm) notes.push({ kind: 'alarm', eventId: e.id, custId: p.custId || null, title: p.title, why: p.detail }); return; }
    if (e.type === 'money.noted') { if (e.payload) s.noted.set(String(p.src), p.note); return; }
    if (e.type === 'money.merged') {
      const from = res(s, p.from), into = res(s, p.into); if (from === into) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a merge of ' + p.from + ' into ' + p.into + ', which are already one customer' }); return; }
      const a = customers[from]; if (a) { const b = acct(s, into); Object.keys(a).forEach(function (k) { if (typeof a[k] === 'number') { b[k] += a[k]; a[k] = 0; } }); }
      alias[from] = into; return;
    }
    if (e.type === 'drawer.opened') {
      const st = String(p.store);
      if (openAt[st]) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a second drawer opened at store ' + st + ' while ' + openAt[st].id + ' is still open (one drawer per store)' }); return; }
      const d = { id: e.id, store: st, openedAt: happened(p, e), float: p.float, morningCount: p.counted, morningOff: p.counted - p.float, cashIn: 0, cashOut: 0, open: true, closedId: null, counted: null, expected: null, overShort: null, pull: null, leaves: null };
      drawers.push(d); openAt[st] = d;
      d.openCounts = p.counts || null; d.openedBy = e.actor || null;
      if (Math.abs(d.morningOff) >= DRAWER_ALERT_CENTS) notes.push({ kind: 'drawer-morning', eventId: e.id, store: st, float: d.float, counted: p.counted, off: d.morningOff });
      return;
    }
    if (e.type === 'drawer.closed') {
      const st = String(p.store), d = openAt[st];
      if (!d || d.id !== p.openedId) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a close names drawer ' + p.openedId + ', which is not the drawer open at store ' + st }); return; }
      d.open = false; d.closedId = e.id; d.closedAt = happened(p, e); d.counted = p.counted; d.expected = drawerExpected(d); d.overShort = p.counted - d.expected; if (p.matched === true) d.matched = true;
      d.pull = drawerPullOf(p, d); d.leaves = p.counted - d.pull; if (p.target != null) d.target = p.target; delete openAt[st];
      d.counts = p.counts || null; d.closedBy = e.actor || null;
      if (Math.abs(d.overShort) >= DRAWER_ALERT_CENTS) notes.push({ kind: 'drawer-overshort', eventId: e.id, store: st, counted: p.counted, expected: d.expected, off: d.overShort });
      return;
    }
    if (e.type === 'charge.adjusted') { const held = p.kind === 'rounding' && p.prepay === true; acct(s, p.custId).adjusted += held ? 0 : p.cents;   const ad = { id: e.id, custId: p.custId, cents: p.cents, orderId: p.orderId || null, kind: p.kind || null, at: happened(p, e), note: p.reason || '', src: p.src || null }; if (p.offBook != null) ad.offBook = p.offBook; if (held) ad.prepay = true;   adjustments.push(ad); if (p.kind === 'rounding') roundOn(s, ad, p, -p.cents); return; }
    if (e.type === 'credit.issued' && s.leftAside) { const la = s.leftAside.get(String(e.station || '')); if (la && la.cust === res(s, p.custId) && la.cents === p.cents) { s.leftAside.delete(String(e.station || ''));
      if (la.swap && giveSwap1056(s, la, e)) {   }
      else { notes.push({ kind: 'double-credit', eventId: e.id, of: la.pay, custId: p.custId, cents: p.cents, leftover: true, why: 'store credit of ' + dollars(p.cents) + ' (fact ' + e.id + ') came with a card payment (fact ' + la.pay + ') that is the same CardPointe order\'s left-over, already given as store credit or suggested to the owner — so it was not given again' }); return; } } }
    if (e.type === 'credit.issued' && p.proposalId && approvedTwice1056(s, e, p)) return;
    if (e.type === 'credit.issued') { acct(s, p.custId).credit += p.cents; grants(s).push({ id: e.id, custId: p.custId, cents: p.cents, left: p.cents, reason: p.reason || '', at: happened(p, e), by: e.actor || null });
      if (p.proposalId) { const pr = proposalOf(s, p.proposalId);
        if (pr && pr.status === 'declined' && pr.dropped) { const dc = s.charges.get(pr.dropped); if (dc && dc.voided && dc.duplicateOf) { const da = acct(s, dc.custId); dc.voided = false; delete dc.duplicateOf; da.charged += dc.cents; da.balance = da.charged - da.adjusted - da.paid + da.refunded; for (let i = notes.length - 1; i >= 0; i--) if (notes[i].kind === 'double-bill' && notes[i].eventId === dc.id) { notes.splice(i, 1); break; } } pr.dropped = null; }
        if (pr && (pr.status === 'aside' || pr.status === 'declined') && !pr.creditId) pr.creditId = e.id;
        if (pr && pr.status === 'open') { pr.status = 'approved'; pr.decidedBy = e.actor || null; pr.decidedAt = happened(p, e); pr.creditId = e.id; }
        else notes.push({ kind: 'credit-proposal', eventId: e.id, why: 'store credit of ' + dollars(p.cents) + ' was issued for a suggestion that is ' + (pr && pr.status === 'aside' ? 'set aside (another booking of the same held card answer gave or suggested that left-over)' : pr ? 'already ' + pr.status : 'not on file') + ' — the credit stands; a person should check it was not given twice' }); }
      return; }
    if (e.type === 'credit.proposed') { const pr0 = { id: e.id, custId: p.custId, cents: p.cents, reason: p.reason || '', by: p.by || e.station || '', at: happened(p, e), status: 'open', decidedBy: null, decidedAt: null, creditId: null, note: '' }; if (p.cpOrder) pr0.cpOrder = String(p.cpOrder);
      const la1 = s.leftAside && s.leftAside.get(String(e.station || '')); if (la1 && la1.cust === res(s, p.custId) && la1.cents === p.cents) { s.leftAside.delete(String(e.station || '')); pr0.status = 'aside';
        notes.push({ kind: 'double-credit', eventId: e.id, of: la1.pay, custId: p.custId, cents: p.cents, leftover: true, why: 'store credit of ' + dollars(p.cents) + ' suggested (fact ' + e.id + ') came with a card payment (fact ' + la1.pay + ') that is the same CardPointe order\'s left-over, already given or suggested — so it does not wait for the owner again' }); }
      const sg = (pr0.status === 'open' && pr0.cpOrder && s.sugAside) ? s.sugAside.get(pr0.cpOrder) : null; if (sg && sg.cust === res(s, p.custId) && sg.cents === p.cents) { s.sugAside.delete(pr0.cpOrder); proposals(s).push(pr0); sugAside1056(s, pr0, sg.credit); return; }
      proposals(s).push(pr0); return; }
    if (e.type === 'credit.declined') { const pd = proposalOf(s, p.proposalId);
      if (!pd || pd.status !== 'open') { notes.push({ kind: 'invalid', eventId: e.id, why: 'a suggested credit was declined that is ' + (pd ? 'already ' + pd.status : 'not on file') }); return; }
      if (pd.cpOrder && !copyOf1056(s, pd)) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a suggested store credit of ' + dollars(pd.cents) + ' was declined, but the card took it more than it can pay for now (CardPointe order ' + pd.cpOrder + ') — owed back to the customer as store credit, so it is not declined: it still waits for the owner\'s ✓ Approve' }); return; }
      pd.status = 'declined'; pd.decidedBy = e.actor || null; pd.decidedAt = happened(p, e); pd.note = p.reason || ''; if (pd.cpOrder) copyDrop1056(s, pd, e); return; }
    if (e.type === 'credit.removed') { const a = acct(s, p.custId); if (p.cents > a.credit) { notes.push({ kind: 'invalid', eventId: e.id, why: 'store credit of ' + dollars(p.cents) + ' taken away, but only ' + dollars(a.credit) + ' was there' }); return; } a.credit -= p.cents; drawGrants(s, p.custId, p.cents); return; }
    if (e.type === 'credit.used') {
      const a = acct(s, p.custId);
      if (p.cents > a.credit) { notes.push({ kind: 'invalid', eventId: e.id, why: 'store credit of ' + dollars(p.cents) + ' used, but only ' + dollars(a.credit) + ' was available' }); if (!p.src) credNote(s, e, p, null, 0, false); return; }
      if (cuTwinLater(s, e, p)) return;
      const dr = p.src ? null : []; a.credit -= p.cents; a.paid += p.cents; drawGrants(s, p.custId, p.cents, dr); creditUses.push({ id: e.id, custId: p.custId, cents: p.cents, orderId: p.orderId || null, at: happened(p, e), note: p.note || '', src: p.src || null });
      const em = p.orderId && earmarks[p.orderId], em0 = em ? em.drawn : 0; if (em) em.drawn = Math.min(em.cents, em.drawn + p.cents);
      const ex = p.orderId ? p.cents - (em ? em.drawn - em0 : 0) : 0; if (ex > 0) cuOn(s, p.orderId, ex);
      if (em || ex > 0) om(s, p.orderId).drawn = drawnOf(s, p.orderId);
      if (dr) credNote(s, e, p, dr, em ? em.drawn - em0 : 0, undefined, ex > 0 ? ex : 0);
      return;
    }
    if (e.type === 'credit.earmarked') { const em = earmarks[p.orderId] || (earmarks[p.orderId] = { custId: p.custId, orderId: p.orderId, cents: 0, drawn: 0 }); em.cents += p.cents; om(s, p.orderId).credit += p.cents; credNote(s, e, p, null, 0); return; }
    if (e.type === 'credit.earmarkMoved' || e.type === 'credit.earmarkReleased') {
      const from = e.type === 'credit.earmarkMoved' ? p.from : p.orderId, em = earmarks[from];
      if (!em || em.cents < p.cents) { notes.push({ kind: 'invalid', eventId: e.id, why: 'store credit of ' + dollars(p.cents) + ' taken off order ' + from + ', which has only ' + dollars(em ? em.cents : 0) + ' earmarked' }); return; }
      em.cents -= p.cents; em.drawn = Math.min(em.drawn, em.cents); om(s, from).credit -= p.cents; om(s, from).drawn = drawnOf(s, from);
      if (e.type === 'credit.earmarkMoved') { const to = earmarks[p.to] || (earmarks[p.to] = { custId: p.custId, orderId: p.to, cents: 0, drawn: 0 }); to.cents += p.cents; om(s, p.to).credit += p.cents; }
      return;
    }
    if (e.type === 'deposit.forgiven') { om(s, p.orderId).forgiven += p.cents; return; }
    if (e.type === 'rounding.moved') {
      const f = om(s, p.from); if ((f.roundHeld || 0) < p.cents) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a cash rounding of ' + p.cents + '¢ moved off order ' + p.from + ', which holds ' + (f.roundHeld || 0) + '¢ of a prepay\'s rounding' }); return; }
      f.roundHeld -= p.cents; f.roundDown -= p.cents; const t = om(s, p.to); t.roundHeld = (t.roundHeld || 0) + p.cents; t.roundDown = (t.roundDown || 0) + p.cents; return;
    }
    if (e.type === 'deposit.moved') {
      const pay = payments.get(p.paymentId);
      if (!pay) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a deposit move names payment ' + p.paymentId + ' that this copy does not hold' }); return; }
      if (!pay.prepay || pay.voided) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'only live prepaid money follows the clothes (' + (pay.voided ? 'that payment was voided' : 'that payment was taken at a hand-over') + ')' }); return; }
      if ((pay.alloc[p.from] || 0) < p.cents) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'a move of ' + dollars(p.cents) + ' off order ' + p.from + ', where only ' + dollars(pay.alloc[p.from] || 0) + ' of that payment sits' }); return; }
      alloc(s, pay, p.from, -p.cents); alloc(s, pay, p.to, p.cents); return;
    }
    if (e.type === 'charge.posted') { charges.set(e.id, { id: e.id, custId: p.custId, cents: p.cents, orderId: p.orderId || null, at: happened(p, e), voided: false, note: p.what || '', src: p.src || null, onAccount: !!p.onAccount }); acct(s, p.custId).charged += p.cents;
      if (p.rounding === true) { roundOn(s, charges.get(e.id), p, p.cents); return; }
      if (p.orderId && !p.onAccount && !p.src) { const hc = s.handCharge || (s.handCharge = new Map()), k = String(p.orderId); const l = hc.get(k) || []; l.push({ id: e.id, st: e.station || '' }); hc.set(k, l); }
      if (!p.onAccount && !p.src) { const st = String(e.station || ''), ta = s.twinAfter && s.twinAfter.get(st);
        if (ta && res(s, p.custId) === ta.cust) { const aside = twinLater(s, ta, e, p); if (!ta.todo.length && !(ta.fee > 0) && !(ta.cuWhole && ta.cuWhole.length)) s.twinAfter.delete(st); if (aside) return; }
        if (!p.orderId) { const bs = s.bareSince || (s.bareSince = new Map()), l2 = bs.get(st) || []; l2.push(e.id); bs.set(st, l2.slice(-8)); }
        else sinceAdd(s.handSince || (s.handSince = new Map()), st, e.id); }
      return; }
    if (e.type === 'charge.voided') {
      const c = charges.get(p.chargeId);
      if (!c) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a void names charge ' + p.chargeId + ' that this copy does not hold' }); return; }
      if (!c.voided) { c.voided = true; acct(s, c.custId).charged -= c.cents; if (c.rounding && c.orderId) om(s, c.orderId).roundUp -= c.cents; }
      return;
    }
    if (e.type === 'payment.attached') {
      const pay = payments.get(p.paymentId), why = attachWhy(p, pay, charges.values(), adjustments, s.byOrder, function (id) { return res(s, id); });
      if (why) { notes.push({ kind: pay ? 'invalid' : 'orphan', eventId: e.id, paymentId: p.paymentId, why: 'a payment set against its orders: ' + why }); return; }
      attachDo(s, e, p); return;
    }
    if (e.type === 'payment.taken') {
      if (s.leftAside) s.leftAside.delete(String(e.station || ''));
      const st0 = String(e.station || ''), back = (s.bareSince && s.bareSince.get(st0)) || []; if (s.bareSince) s.bareSince.delete(st0);
      const ta0 = s.twinAfter && s.twinAfter.get(st0); if (ta0 && !(p.cp && String(p.cp.orderid) === ta0.base)) s.twinAfter.delete(st0);
      const b0 = (p.method === 'card' && p.cp) ? String(p.cp.orderid) : '', cred = sinceAt(s.credSince, st0, b0), hands = sinceAt(s.handSince, st0, b0);
      const key = (p.method === 'card' && p.cp) ? String(p.cp.orderid) + (p.cp.part ? '#' + p.cp.part : '') : null;
      if (key && byCardOrder.has(key) && !orderlessTwin(s, byCardOrder.get(key), p, e)) { notes.push({ kind: 'duplicate', eventId: e.id, of: byCardOrder.get(key), cpOrder: key, why: 'CardPointe order ' + key + ' recorded twice' }); dropTwin(s, e, p, back, cred, hands); return; }    
      const shape = key ? cardShapeClash(byCardBase, p.cp) : null; if (shape) { notes.push({ kind: 'duplicate', eventId: e.id, of: shape, cpOrder: key, why: 'CardPointe order ' + String(p.cp.orderid) + ' recorded twice — once whole, once in parts' }); dropTwin(s, e, p, back, cred, hands); return; }   /* @card */
      const part2 = (key && p.prepay && p.cp.part && byCardBase.has(b0)) ? cpPartTwin(s, b0, p) : null; if (part2) { notes.push({ kind: 'duplicate', eventId: e.id, of: part2, cpOrder: key, why: 'CardPointe order ' + b0 + ' recorded twice — this part pays only what it has already paid' }); dropTwin(s, e, p, back, cred, hands); return; }
      const part3 = (key && p.cp.part && !p.src) ? partElsewhere(byCardBase, b0, st0) : null; if (part3) { notes.push({ kind: 'duplicate', eventId: e.id, of: part3, cpOrder: key, why: 'CardPointe order ' + b0 + ' recorded twice — this part comes from another device than the parts of it already counted' }); dropTwin(s, e, p, back, cred, hands); return; }
      const pay = { id: e.id, custId: p.custId, cents: p.cents, method: p.method, orderId: p.orderId || null, prepay: !!p.prepay, full: !!p.full, alloc: {}, cp: p.cp || null, store: (p.store == null ? null : String(p.store)), route: !!p.route, checkNo: p.checkNo ? String(p.checkNo).slice(0, 40) : null, at: happened(p, e), voided: false, refunded: 0, note: p.note || '', src: p.src || null, ar: !!p.ar, refBy: {} };
      if (p.auto) pay.auto = p.auto;   /* @card — the monthly auto-charge */
      payments.set(e.id, pay);
      if (key) { byCardOrder.set(key, e.id); cardShapeNote(byCardBase, p.cp, e.id, p.src ? null : st0); }
      lookAlikeNote(s, pay);
      if (p.hubRecovered) { pay.hubRecovered = true; notes.push({ kind: 'recovered', eventId: e.id, custId: p.custId, cents: p.cents, cpOrder: String(p.cp.orderid), why: dollars(p.cents) + ' · ref ' + String(p.cp.retref || '?') + ' · CardPointe order ' + String(p.cp.orderid) }); }   /* @card */
      if (p.method === 'cash') cashMove(s, p.store, p.cents);
      if (p.prepay && p.alloc) p.alloc.forEach(function (a) { alloc(s, pay, a.orderId, a.cents); });
      else if (p.alloc) {
        pay.rows = p.alloc.map(function (a) { return { orderId: a.orderId || null, cents: a.cents, ar: !!a.ar, note: a.note || '', refunded: 0, reversed: 0 }; });
        p.alloc.forEach(function (a) { if (a.orderId) alloc(s, pay, a.orderId, a.cents); });
      }
      else if (p.orderId) alloc(s, pay, p.orderId, p.cents);
      if (pay.prepay) acct(s, p.custId).deposits += p.cents;
      else acct(s, p.custId).paid += p.cents;
      return;
    }
    if (e.type === 'payment.voided' || e.type === 'payment.refunded') {
      const pay = payments.get(p.paymentId);
      if (!pay) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a ' + (e.type === 'payment.voided' ? 'void' : 'refund') + ' names payment ' + p.paymentId + ' that this copy does not hold' }); return; }
      if (e.type === 'payment.voided') {
        if (pay.voided) return;
        if (pay.refunded) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'a void of a payment that was already partly refunded' }); return; }
        pay.voided = true; returns.push(backRow({ paymentId: pay.id, cents: pay.cents, at: happened(p, e), void: true }, p));
        if (p.reversal) { pay.reversed = pay.cents; pay.reversedAt = happened(p, e); pay.reversedNote = p.reason; if (pay.rows) pay.rows.forEach(function (r) { r.reversed = r.cents; r.reversedAt = pay.reversedAt; r.reversedNote = p.reason; }); }
        if (pay.prepay && p.reversal) prepayGivenBack(pay, acct(s, pay.custId), pay.cents, null, true);
        else { if (pay.prepay) acct(s, pay.custId).deposits -= pay.cents; else acct(s, pay.custId).paid -= pay.cents;
          Object.keys(pay.alloc).forEach(function (oid) { alloc(s, pay, oid, -pay.alloc[oid]); }); }
        if (pay.method === 'cash') cashMove(s, p.store != null ? p.store : pay.store, -pay.cents);
        return;
      }
      if (pay.voided) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'a refund of a payment that was voided' }); return; }
      const left = pay.cents - pay.refunded;
      if (p.cents > left) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'a refund of ' + dollars(p.cents) + ' is more than the ' + dollars(left) + ' left on that payment' }); return; }
      pay.refunded += p.cents; returns.push(backRow({ paymentId: pay.id, cents: p.cents, at: happened(p, e), void: false }, p));
      if (p.reversal) { pay.reversed = (pay.reversed || 0) + p.cents; pay.reversedAt = happened(p, e); pay.reversedNote = p.reason; if (!pay.rows) (pay.revs || (pay.revs = [])).push({ cents: p.cents, at: happened(p, e), note: p.reason || '', id: e.id }); }
      if (pay.rows) { let owe = p.cents; const put = function (r) { const take = Math.min(owe, r.cents - r.refunded); if (take > 0) { r.refunded += take; if (p.reversal) { r.reversed += take; r.reversedAt = happened(p, e); r.reversedNote = p.reason; (r.revs || (r.revs = [])).push({ cents: take, at: happened(p, e), note: p.reason || '', id: e.id }); } owe -= take; } };        
        pay.rows.forEach(function (r) { if (p.orderId && r.orderId === p.orderId) put(r); });
        if (p.reversal && !p.orderId) pay.rows.forEach(function (r) { if (owe > 0 && !r.orderId) put(r); });
        pay.rows.forEach(function (r) { if (owe > 0) put(r); }); }
      if (pay.prepay) prepayGivenBack(pay, acct(s, pay.custId), p.cents, p.orderId, !!p.reversal);
      else acct(s, pay.custId).refunded += p.cents;
      if (pay.method === 'cash') cashMove(s, p.store != null ? p.store : pay.store, -p.cents);
    }
}
/* @money @ar @drawer @fold — each money row as fold() has always shown it, on a COPY where it changes */
function shownRows(s, rows, withNotes, any) {
  const noted = s.noted, alias = s.alias, anyNote = !!withNotes && any.note, anyAlias = any.alias;
  const out = Array.from(rows); if (!anyNote && !anyAlias) return out;
  for (let i = 0; i < out.length; i++) {
    const r = out[i], n = anyNote && r.src && noted.get(String(r.src)) != null, m = anyAlias && r && r.custId != null && alias[r.custId];
    if (!n && !m) continue;
    const c = Object.assign({}, r); if (n) c.note = noted.get(String(r.src)); if (m) { c.mergedFrom = c.custId; c.custId = res(s, c.custId); }
    if (n && c.attached && c.rows) c.rows = c.rows.map(function (w) { return w.att ? Object.assign({}, w, { note: c.note }) : w; });
    out[i] = c;
  }
  return out;
}
/* @money @card @fold — the money as fold() has always answered it, worked out from the state and never changing it */
function moneyView(s) {
  bare(s);
  let anyAlias = false; for (const k in s.alias) { anyAlias = true; break; }
  const any = { note: s.noted.size > 0, alias: anyAlias };
  const payments = shownRows(s, s.payments.values(), true, any), notes = s.notes.slice();
  const live = payments.filter(function (x) { return x.method === 'card' && !x.voided; }), keepers = mergeRoots(s);
  const lookAlike = lookAlikesAfter(live, function (x) { return s.lkTwin.has(x.id) || keepers.has(x.custId); });
  for (let i = 0; i < live.length; i++) for (const j of lookAlike(i)) {
    const a = live[i], b = live[j];
    if (a.custId !== b.custId || a.cents !== b.cents || (a.orderId || '') !== (b.orderId || '')) continue;
    const l4a = a.cp && a.cp.last4, l4b = b.cp && b.cp.last4; if (!l4a || l4a !== l4b) continue;
    if (a.cp.orderid === b.cp.orderid) continue;
    if (Math.abs((a.at || 0) - (b.at || 0)) > DOUBLE_WINDOW_MS) continue;
    notes.push({ kind: 'suspect', eventId: b.id, of: a.id, why: 'two card charges of ' + dollars(a.cents) + ' on card ···' + l4a + (a.orderId ? ' for order ' + a.orderId : '') + ', ' + Math.round(Math.abs((b.at || 0) - (a.at || 0)) / 60000) + ' min apart, CardPointe orders ' + a.cp.orderid + ' and ' + b.cp.orderid });
  }
  return { customers: s.customers, payments: payments, charges: shownRows(s, s.charges.values(), true, any), drawers: s.drawers.slice(), orders: s.byOrder, earmarks: s.earmarks, adjustments: shownRows(s, s.adjustments, true, any), creditUses: shownRows(s, s.creditUses, true, any), returns: shownRows(s, s.returns, false, any), notes: notes, merged: s.alias,
    creditGrants: grants(s).filter(function (g) { return g.left > 0; }).map(function (g) { return Object.assign({}, g, { custId: res(s, g.custId) }); }),
    creditProposals: proposals(s).map(function (x) { const o = Object.assign({}, x, { custId: res(s, x.custId) }); if (x.status === 'open' && x.cpOrder && copyOf1056(s, x)) o.copy = true; return o; }) };
}
const INC = {
/* @money @fold @card — what the books show, and the ledger (src/money/05-view.js) */
  /* @money @fold — nothing charged, paid, held or counted yet */
  init: function () {
    return { charges: new Map(), payments: new Map(), byCardOrder: new Map(), byCardBase: new Map(), customers: Object.create(null), notes: [], adjustments: [], creditUses: [], creditGrants: [], returns: [],
      alias: Object.create(null), byOrder: Object.create(null), earmarks: Object.create(null), drawers: [], openAt: Object.create(null),
      arNet: Object.create(null), arFirst: Object.create(null),
      arCols: new Map(),
      noted: new Map(),
      lkFirst: new Map(), lkTwin: new Set(), handCharge: new Map() };
  },
  /* @money @fold — one fact into the money, then the balance of each account it could have moved */
  step: function (s, e) { bare(s); const p = e.payload || {}; stepOne(s, e, p); settle(s, p); },
  view: moneyView
};
/* @money @fold — the one fold */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
/* @fold @card @money — for each live card payment, the LATER ones that could be its double */
function lookAlikesAfter(live, maybe) {
  const groups = new Map(), at = new Array(live.length), none = [];
  live.forEach(function (x, i) {
    const l4 = x.cp && x.cp.last4; if (!l4) return;
    if (maybe && !maybe(x)) return;
    const k = JSON.stringify([x.custId, x.cents, x.orderId || '', l4]);
    let g = groups.get(k); if (!g) { g = []; groups.set(k, g); }
    at[i] = { g: g, n: g.length }; g.push(i);
  });
  return function (i) { const a = at[i]; return a ? a.g.slice(a.n + 1) : none; };
}
/* @money @ar @fold — one customer's balance, folded from the facts every time */
function balanceOf(events, custId) { const c = fold(events).customers[custId]; return c ? c.balance : 0; }
/* @money @fold — what a person must look at */
function detectConflicts(events) { return fold(events).notes; }
/* @money @audit — each alert in words a cashier or the owner reads */
function describe(d) {
  if (d.kind === 'duplicate') return { kind: 'money-duplicate', note: 'The same card charge was recorded twice (' + d.why + '). It counts ONCE; the second record is kept and shown. The card was charged once for it; a person should confirm the customer\'s balance reads right.' };
  if (d.kind === 'recovered') return { kind: 'money-recovered', note: 'Terminal capture recovered: the register window died mid-read and the bank APPROVED the card (' + d.why + '). The hub recorded this payment — verify the order shows paid, and do NOT charge it again.' };   /* @card */
  if (d.kind === 'suspect') return { kind: 'money-suspect-double', note: 'This looks like a DOUBLE CHARGE: ' + d.why + '. Check CardPointe; if both settled, refund one. Software never voids it by itself.' };
  if (d.kind === 'invalid') return { kind: 'money-invalid', note: 'Not applied: ' + d.why + '. The balance ignores it; a person should review.' };
  if (d.kind === 'drawer-morning') return { kind: 'money-drawer-morning', note: 'The store ' + d.store + ' drawer opened at the ' + dollars(d.float) + ' float, but the morning count was ' + dollars(d.counted) + ': ' + (d.off < 0 ? 'SHORT ' : 'OVER ') + dollars(Math.abs(d.off)) + '. Flagged for the manager; the evening over/short measures against the float.' };
  if (d.kind === 'drawer-overshort') return { kind: 'money-drawer-overshort', note: 'The store ' + d.store + ' drawer closed ' + (d.off < 0 ? 'SHORT ' : 'OVER ') + dollars(Math.abs(d.off)) + ' (counted ' + dollars(d.counted) + ', expected ' + dollars(d.expected) + ').' };
  if (d.kind === 'double-bill' && d.leftover) return { kind: 'money-double-bill', note: 'A left-over charge set aside (' + d.why + '). One held card answer was booked on two tablets before they synced; this charge is kept and shown but not added to the account balance. A person should check the customer\'s account balance and store credit against what the card took.' };
  if (d.kind === 'double-credit' && d.leftover) return { kind: 'money-double-credit', note: 'A left-over\'s store credit set aside (' + d.why + '). One held card answer was booked on two tablets before they synced; the other booking\'s store credit for that left-over stands (given, or waiting for the owner\'s ✓ Approve), so this one is kept and shown and is not given or suggested again. A person should confirm the customer\'s store credit reads right.' };
  if (d.kind === 'double-bill') return { kind: 'money-double-bill', note: 'The same order was put on the account TWICE (' + d.why + '). It is billed once. Two devices probably handed it over before they synced; check the order and the statement.' };
  if (d.kind === 'double-credit' && d.swap) return { kind: 'money-double-credit', note: 'A suggested store credit set aside (' + d.why + '). The other booking of the same held card answer gave that left-over as store credit, so this suggestion is kept and shown and does not wait for the owner\'s ✓ Approve. One held card answer was booked on two tablets before they synced; a person should confirm the customer\'s store credit reads right.' };
  if (d.kind === 'double-credit' && d.proposalId) return { kind: 'money-double-credit', note: 'The same suggested store credit was approved twice (' + d.why + '). It counts ONCE; the second approval is kept and shown. Two tablets probably approved it before they synced; a person should confirm the customer\'s store credit reads right.' };
  if (d.kind === 'double-credit') return { kind: 'money-double-credit', note: 'The same store credit was recorded twice for one card sale (' + d.why + '). It counts ONCE; the second record is kept and shown. Two devices probably recorded the sale before they synced; a person should confirm the customer\'s store credit reads right.' };
  if (d.kind === 'left-prepay') return { kind: 'money-left-prepay', note: 'Do NOT refund this card prepay: ' + d.why + '. The card was charged once and the customer\'s store credit already holds that money — refund the prepay as well and the same money goes back on the card while it stays their store credit.' };
  if (d.kind === 'alarm') return { kind: 'money-alarm', note: String(d.title || '⚠ Money alarm') + ' — ' + String(d.why || '') };
  if (d.kind === 'double-collect') return { kind: 'money-double-collect', note: (/ for order /.test(d.why) ? 'The same order was paid TWICE (' : 'The same account payment was taken TWICE (') + d.why + '). If the customer paid once, one record is a mistake; if they paid twice, the extra is theirs — give it back, or keep it as store credit if they say so. Software changed nothing.' };
  if (d.kind === 'orphan') return { kind: 'money-orphan', note: 'Held: ' + d.why + '. It applies once the fact it names arrives; if it never does, a person should review.' };
  return { kind: 'money-' + String(d.kind || 'note'), note: String(d.why || 'a money question') };
}
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: detectConflicts, describe: describe,
  doc: 'Charges and payments as facts. A balance is folded (charged − paid + refunded), never stored. A card payment carries its CardPointe order id and counts once however many times it is recorded; look-alike doubles are shown to a person, never auto-voided.' });

/* @money @report */
function payRows(p) {
  if (!p) return [];
  if (!p.rows) return [{ id: p.id, orderId: p.orderId || null, cents: p.cents, row: null }];
  return p.rows.map(function (r, i) { return { id: p.rows.length > 1 ? p.id + '.r' + (i + 1) : p.id, orderId: r.orderId, cents: r.cents, row: r }; });
}
/* @money @ar */
function payRowOnBook(p, row) { const r = row || p; return !!(p && (ledgerCopy(p) || (r && (r.ar || r.note === undefined)))); }
/* @money @card @fact */
function oneChargeFacts(facts) {
  const list = (facts || []).slice(), pays = list.filter(function (f) { return f && f.type === 'payment.taken' && f.payload && !f.payload.prepay; });
  const preps = list.filter(function (f) { return f && f.type === 'payment.taken' && f.payload && f.payload.prepay && f.payload.cp; });
  const groups = [], byCust = Object.create(null);
  pays.forEach(function (f) { const k = String(f.payload.custId); if (!byCust[k]) { byCust[k] = { key: f.key, list: [] }; groups.push(byCust[k]); } byCust[k].list.push(f); });
  const into = new Map(), drop = new Set(), parts = groups.length + preps.length;
  const rowsOf = function (p) { if (Array.isArray(p.alloc) && p.alloc.length) return p.alloc.map(function (a) { const r = { cents: a.cents }; if (a.orderId) r.orderId = a.orderId; if (a.ar) r.ar = true; if (a.note != null) r.note = a.note; return r; });
    const a = { cents: p.cents }; if (p.orderId) a.orderId = p.orderId; if (p.ar) a.ar = true; if (p.note != null) a.note = p.note; return [a]; };
  groups.forEach(function (g, gi) {
    const first = g.list[0].payload; let pl;
    if (g.list.length === 1) pl = Object.assign({}, first);
    else {
      pl = Object.assign({}, first); delete pl.orderId; delete pl.note; delete pl.ar;
      pl.alloc = [].concat.apply([], g.list.map(function (f) { return rowsOf(f.payload); }));
      pl.cents = pl.alloc.reduce(function (s, a) { return s + a.cents; }, 0);
      const withO = pl.alloc.filter(function (a) { return a.orderId; })[0]; if (withO) pl.orderId = withO.orderId;
      g.list.slice(1).forEach(function (f) { drop.add(f); });
    }
    if (pl.cp) { pl.cp = Object.assign({}, pl.cp); delete pl.cp.part; if (parts > 1) pl.cp.part = gi + 1; }
    into.set(g.list[0], { type: 'payment.taken', key: g.key, payload: pl });
  });
  preps.forEach(function (f, j) { if (parts < 2) return; const pl = Object.assign({}, f.payload); pl.cp = Object.assign({}, pl.cp); pl.cp.part = groups.length + j + 1; into.set(f, { type: 'payment.taken', key: f.key, payload: pl }); });
  return list.filter(function (f) { return !drop.has(f); }).map(function (f) { return into.get(f) || f; });
}
const WORK_MEMO = new WeakMap();
/* @money @archive — a Map, from any window */
function isMapW(x) { return Object.prototype.toString.call(x) === '[object Map]'; }
/* @money @ar @archive */
function ledgerCopy(r) { return !!(r && r.src && /^v1ledger:/.test(r.src)); }
const TILL_MATCH_MS = 1000;
/* @money @report @shadow */
function ledgerTillRows(pays, rows) {
  const out = Object.create(null), key = function (c, n) { return String(c) + '|' + n; }, tb = Object.create(null), pb = Object.create(null);
  const near = function (list, at) { return (list || []).filter(function (x) { return Math.abs((x.at || 0) - (at || 0)) <= TILL_MATCH_MS; }); };
  (rows || []).forEach(function (r) { if (r && r.custId && Number.isInteger(r.cents) && r.cents > 0) (tb[key(r.custId, r.cents)] = tb[key(r.custId, r.cents)] || []).push(r); });
  const cps = (pays || []).filter(function (p) { return p && ledgerCopy(p) && p.custId && Number.isInteger(p.cents) && p.cents > 0; });
  cps.forEach(function (p) { (pb[key(p.custId, p.cents)] = pb[key(p.custId, p.cents)] || []).push(p); });
  cps.forEach(function (p) { const k = key(p.custId, p.cents), rs = near(tb[k], p.at); if (rs.length === 1 && near(pb[k], rs[0].at).length === 1) out[p.id] = rs[0]; });
  return out;
}
/* @money @archive @fold — the orders retired out of the working set, id → when */
function archivedOf(ov) { if (isMapW(ov.archivedAt)) return ov.archivedAt; const m = new Map(); (ov.orders || []).forEach(function (o) { if (o && o.archived) m.set(o.id, o.archived.at || 0); }); return m; }
/* @money @archive @fold — a payment that retired with its orders */
function retiredPay(p, arch) {
  if (!p || p.prepay || p.ar || p.voided || (p.refunded || 0) > 0 || (p.reversed || 0) > 0 || ledgerCopy(p)) return false;
  const pa = p.at || 0;
  if (!p.rows) {
    const oid = p.orderId; if (!oid || p.note === undefined) return false;
    const at = arch.get(oid); if (at == null || !(pa < at)) return false;
    for (const k in (p.alloc || {})) { if (k === oid) continue; const a2 = arch.get(k); if (a2 == null || !(pa < a2)) return false; }
    return true;
  }
  const rows = payRows(p), ids = [];
  for (let i = 0; i < rows.length; i++) { const w = rows[i], r = w.row || p; if (!w.orderId || r.ar || r.note === undefined || (r.refunded || 0) > 0 || (r.reversed || 0) > 0) return false; ids.push(w.orderId); }
  Object.keys(p.alloc || {}).forEach(function (k) { ids.push(k); });
  if (!ids.length) return false;
  for (let i = 0; i < ids.length; i++) { const at = arch.get(ids[i]); if (at == null || !((p.at || 0) < at)) return false; }
  return true;
}
/* @money @archive @fold — a counter charge that retired with its order */
function retiredCharge(c, arch) {
  if (!c || !c.orderId || c.onAccount || ledgerCopy(c) || (c.src == null && c.note === undefined)) return false;
  const at = arch.get(c.orderId); return at != null && (c.at || 0) < at;
}
/* @money @archive @fold — settled counter rows of archived orders leave the per-tap lists */
function working(mv, ov) {
  if (!mv || !ov) return mv;
  const arch = archivedOf(ov); if (!arch.size) return mv;
  const map = isMapW(ov.archivedAt) ? ov.archivedAt : null, m = WORK_MEMO.get(mv);
  if (m && (map ? (m.map === map && m.rev === ov.archivedRev) : m.ov === ov)) return m.out;
  const out = {}; Object.keys(mv).forEach(function (k) { out[k] = mv[k]; });
  out.payments = (mv.payments || []).filter(function (p) { return !retiredPay(p, arch); });
  out.charges = (mv.charges || []).filter(function (c) { return !retiredCharge(c, arch); });
  WORK_MEMO.set(mv, { map: map, rev: ov.archivedRev, ov: map ? null : ov, out: out });
  return out;
}
module.exports = { cashRound: cashRound, cashLaw: cashLaw, cashRule: cashRule  , cashRoundSale: cashRoundSale, cashTendered: cashTendered  , changeWords: changeWords  , cashTake: cashTake, cashFinish: cashFinish, cashRoundFacts: cashRoundFacts, cashRoundings: cashRoundings, isRounding: isRounding, drawerCarry: drawerCarry  , CASH_ROUND: CASH_ROUND  , fold: fold, balanceOf: balanceOf, cpPaymentsOf: cpPaymentsOf, attachWhy: attachWhy  , ledgerTillRows: ledgerTillRows  , detectConflicts: detectConflicts, describe: describe, payRows: payRows, payRowOnBook: payRowOnBook, oneChargeFacts: oneChargeFacts, working: working, drawerExpected: drawerExpected, AGG: AGG, MAX_CENTS: MAX_CENTS, DOUBLE_WINDOW_MS: DOUBLE_WINDOW_MS };
