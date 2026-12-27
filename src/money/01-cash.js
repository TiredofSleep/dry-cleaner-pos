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
