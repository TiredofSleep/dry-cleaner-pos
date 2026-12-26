'use strict';
const pricing = require('./pricing');
const moneyM = require('../aggregates/money');
/* @refund @garment — a piece's name for a refund */
function lineKey(l, i) { return (l && l.lineId) || ('#' + i); }
/* @refund @tax — the rate a ticket's refund is worked at */
function ticketRate(o, rate) { return typeof (o && o.taxRate) === 'number' ? o.taxRate : (Number(rate) || 0); }
/* @refund @money — a priced payload's total in cents */
function paidOf(p) { return (p.lines || []).reduce(function (t, l) { return t + (Number(l.cents) || 0); }, 0) + (p.adjustments || []).reduce(function (t, a) { return t + (Number(a.cents) || 0); }, 0) + (Number(p.taxCents) || 0); }
/* @refund @money @price */
function shareTicket(o) {
  const sub = ((o && o.lines) || []).reduce(function (s, l) { return s + (Number(l.cents) || 0); }, 0); let n = 0;
  if (!(sub > 0)) return o;
  const adj = ((o && o.adjustments) || []).map(function (a) { if (!a || a.basis === 'percent' || !((Number(a.cents) || 0) < 0)) return a; return { name: a.name, cents: a.cents, basis: 'percent', percent: a.cents / sub * 100, upId: 'share1080:' + (n++) }; });
  return n ? Object.assign({}, o, { adjustments: adj }) : o;
}
/* @refund @money @split */
function ticketShare(o, ids, rate) {
  const lines = (o && o.lines) || [], done = (o && o.refundedLines) || [], want = ids || [], t = shareTicket(o), d = pricing.draftFromOrder(t), tick = [], keys = [], rest = [], gone = [], ti = [];
  lines.forEach(function (l, i) { const k = lineKey(l, i); if (done.indexOf(k) >= 0) gone.push(d.lines[i]); else if (want.indexOf(k) >= 0) { tick.push(d.lines[i]); keys.push(k); ti.push(i); } else rest.push(i); });
  if (!tick.length) return { ids: [], cents: 0, last: false };
  const has = function (i) { return (Number(lines[i].cents) || 0) !== 0; };
  if (!rest.some(has)) return { ids: keys, cents: 0, last: !rest.length || ti.some(has) };
  const pct = d.orderUpcharges.filter(function (u) { return u.basis === 'percent'; }), restD = rest.map(function (i) { return d.lines[i]; }), r = ticketRate(o, rate);
  const held = gone.length ? pricing.cutExact(t, { lines: gone, orderUpcharges: pct }, { lines: tick.concat(restD), orderUpcharges: d.orderUpcharges }, r).rest : t;
  return { ids: keys, cents: paidOf(pricing.cutExact(held, { lines: tick, orderUpcharges: pct }, { lines: restD, orderUpcharges: d.orderUpcharges }, r).part), last: false };
}
/* @refund @money @screen */
function itemsBack(o, ids, x) {
  x = x || {}; const avail = Math.max(0, x.availCents | 0), sh = ticketShare(o, ids, x.rate);
  if (!sh.ids.length) return { cents: 0, ids: [] };
  let cents = sh.last ? avail : Math.min(sh.cents, avail);
  if (!(cents > 0)) cents = 0;
  const rc = Math.max(0, Math.min(avail, x.roundCents | 0)); if (rc && cents >= avail - rc) cents = avail;
  return { cents: cents, ids: sh.ids };
}
/* @refund @order — a refund already pending, approved or completed on this order, which blocks a second request */
function inProgress(o) { const r = o && o.refundReq; return !!(r && (r.status === 'pending' || r.status === 'approved' || r.status === 'completed')); }
/* @refund @split @money */
function refundTouched(o, money) {
  if (!o) return false;
  const r = o.refundReq; if (r && r.status !== 'declined') return true;
  if ((o.refundedLines || []).length) return true;
  return ((money && money.payments) || []).some(function (p) {
    if (!p || p.voided) return false;
    if (p.prepay && p.alloc && Object.keys(p.alloc).length) return ((p.refBy && p.refBy[o.id]) || 0) > 0;
    if (Array.isArray(p.rows) && p.rows.length) return p.rows.some(function (w) { return w && w.orderId === o.id && (Number(w.refunded) || 0) > 0; });
    return p.orderId === o.id && (p.refunded || 0) > 0; });
}
/* @refund @money — a clerk's refund request as a fact */
function requestPlan(o, x) {
  x = x || {};
  if (!o) return { refused: 'No such order' };
  if (inProgress(o)) return { refused: 'A refund for ' + o.number + ' is already in progress' };
  const avail = Math.max(0, x.availCents | 0); if (!(avail > 0)) return { refused: 'Already fully refunded' };
  let ids = [], cents = avail;
  if (x.mode === 'items') { const b = itemsBack(o, x.lineIds, x); ids = b.ids; cents = b.cents; }
  if (!(cents > 0)) return { refused: 'Pick the whole order or at least one item' };
  const reason = String(x.reason || '').trim(); if (!reason) return { refused: 'Please enter a reason' };
  const p = { orderId: o.id, reqId: x.reqId, cents: cents, mode: x.mode === 'items' ? 'items' : 'order', lineIds: ids, itemCount: x.mode === 'items' ? ids.length : (o.lines || []).length, reason: reason.slice(0, 200), by: String(x.by || '—').slice(0, 80) };
  if (x.byId) p.byId = x.byId; if (x.payId) p.payId = x.payId;
  return { fact: { type: 'order.refundRequested', key: o.id, payload: p } };
}
/* @refund @order @fact — a REDO */
function redoPlan(o, x) {
  x = x || {}; const id = x.newId, num = x.number, reason = String(x.reason || '').trim(), f = [];
  const rcv = { orderId: id, number: num, custId: o.custId, store: String(o.store), pieces: Math.max(1, Math.min(999, (o.lines || []).length || o.pieces || 1)), promise: x.promise, rush: !!o.rush, alterations: !!o.alterations };
  if (o.kind) rcv.kind = o.kind;
  f.push({ type: 'order.received', key: id, payload: rcv });
  const draft = pricing.draftFromOrder({ lines: o.lines || [], adjustments: [] }); draft.comp = true;
  f.push({ type: 'order.detailed', key: id, payload: Object.assign({ orderId: id }, pricing.buildDetailed(draft, x.rate || 0).payload) });
  f.push({ type: 'order.noted', key: id, payload: { orderId: id, note: ('🔁 REDO of #' + o.number + ' (no charge)' + (reason ? ' — ' + reason : '')).slice(0, 2000) } });
  f.push({ type: 'order.set', key: id, payload: { orderId: id, set: { redoOf: String(o.number).slice(0, 40) } } });
  f.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { redoInto: String(num).slice(0, 40) } } });
  return f;
}
/* @refund @owner — the refund requests still waiting on the owner's PIN */
function pendingRefunds(orders) { return (orders || []).filter(function (o) { return o && o.refundReq && o.refundReq.status === 'pending'; }); }
/* @money @refund — what this payment can still give back on ONE order */
function payLeft(p, orderId) {
  if (!p || p.voided) return 0; const left = Math.max(0, (p.cents || 0) - (p.refunded || 0));
  if (!orderId) return left;
  if (p.prepay && p.alloc && Object.keys(p.alloc).length) return Math.max(0, Math.min(left, (p.alloc[orderId] || 0) - ((p.refBy && p.refBy[orderId]) || 0)));
  if (Array.isArray(p.rows) && p.rows.length) return Math.max(0, Math.min(left, p.rows.reduce(function (s, r) { return s + (r && r.orderId === orderId ? Math.max(0, (Number(r.cents) || 0) - (Number(r.refunded) || 0)) : 0); }, 0)));
  return left;
}
/* @money @refund */
function onBookRows(rp, orderId, cents) {
  if (!rp.rows) return moneyM.payRowOnBook(rp, null) && cents > 0 ? [{ orderId: orderId, cents: cents }] : [];
  const room = rp.rows.map(function (r) { return Math.max(0, r.cents - (r.refunded || 0)); }), out = []; let owe = cents;
  const put = function (r, i) { const t = Math.min(owe, room[i]); if (t > 0) { room[i] -= t; owe -= t; if (moneyM.payRowOnBook(rp, r)) out.push({ orderId: r.orderId || orderId, cents: t }); } };
  rp.rows.forEach(function (r, i) { if (orderId && r.orderId === orderId) put(r, i); }); rp.rows.forEach(function (r, i) { if (owe > 0) put(r, i); });
  return out;
}
/* @money @refund */
function onBookShare(rp, orderId, cents) { return onBookRows(rp, orderId, cents).reduce(function (s, r) { return s + r.cents; }, 0); }
/* @money @refund @drawer — the facts of money handed back */
function refundFacts(rp, o, cents, reason, cp, store) {
  const why = String(reason || '').slice(0, 200), pl = { paymentId: rp.id, cents: cents, reason: why, orderId: o.id }; if (cp) pl.cp = cp; if (store != null && store !== '') pl.store = String(store);
  const f = [{ type: 'payment.refunded', key: rp.custId, payload: pl }], rows = rp.prepay ? [] : onBookRows(rp, o.id, cents), on = rows.reduce(function (s, r) { return s + r.cents; }, 0), off = cents - on;
  const fix = function (cents, offBook, oid) { const p = { custId: rp.custId, cents: cents, orderId: o.id, reason: ('refunded — ' + why).slice(0, 200), offBook: offBook }; if (oid && oid !== o.id) { p.orderId = oid; p.refundOf = o.id; } return { type: 'charge.adjusted', key: rp.custId, payload: p }; };
  if (!rp.prepay) f.push(fix(on ? rows[0].cents : off, !on, on ? rows[0].orderId : null));
  rows.slice(1).forEach(function (r) { f.push(fix(r.cents, false, r.orderId)); });
  if (!rp.prepay && on && off) f.push(fix(off, true));
  return f;
}
/* @money @refund */
function isRoundPay(p) { return !!p && p.method === 'cash' && p.note === moneyM.CASH_ROUND && !p.prepay && !p.ar && (p.cents || 0) <= 2; }
/* @money @refund */
function claimsOn(orders, rp, exceptId) {
  if (!rp || !Array.isArray(orders)) return 0;
  return orders.reduce(function (s, o) { const r = o && o.refundReq; if (!r || o.id === exceptId || !(r.status === 'pending' || r.status === 'approved')) return s;
    if (r.payId ? r.payId !== rp.id : !(rp.alloc && (rp.alloc[o.id] || 0) > 0)) return s;
    return s + Math.max(0, Math.min(r.cents || 0, payLeft(rp, o.id))); }, 0);
}
/* @money @refund */
function roundBack(payments, rp, cents, claimed) {
  if (!rp || rp.voided || rp.method !== 'cash' || isRoundPay(rp) || !rp.orderId) return [];
  const oid = rp.orderId, left = function (p) { return Math.max(0, (p.cents || 0) - (p.refunded || 0)); }, list = payments || [];
  if (left(rp) - Math.max(0, claimed || 0) - Math.max(0, cents || 0) > 0) return [];
  if (list.some(function (p) { return p && p.id !== rp.id && !p.voided && p.method === 'cash' && !isRoundPay(p) && p.orderId === oid && left(p) > 0; })) return [];
  return list.filter(function (p) { return isRoundPay(p) && !p.voided && p.orderId === oid && left(p) > 0; }).map(function (p) { return { pay: p, cents: left(p) }; });
}
/* @money @refund */
function orderBack(payments, rp, orderId, orders) {
  const own = payLeft(rp, orderId), round = roundBack(payments, rp, own, claimsOn(orders, rp, orderId)).reduce(function (s, x) { return s + x.cents; }, 0);
  return { cents: own + round, round: round };
}
/* @money @refund @drawer */
function refundFactsAll(payments, rp, o, cents, reason, cp, store, orders) {
  const c = Math.max(0, Math.round(Number(cents) || 0)), own = Math.min(c, payLeft(rp, o.id)), parts = []; let over = c - own;
  if (over > 0) roundBack(payments, rp, own, claimsOn(orders, rp, o.id)).forEach(function (x) { const t = Math.min(over, x.cents); if (t > 0) { parts.push([x.pay, t]); over -= t; } });
  let f = (own + over > 0) ? refundFacts(rp, o, own + over, reason, cp, store) : [];
  parts.forEach(function (x) { f = f.concat(refundFacts(x[0], o, x[1], (String(reason || '') + ' — the ' + moneyM.CASH_ROUND + ' given back').slice(0, 200), null, store)); });
  return f;
}
module.exports = { isRoundPay: isRoundPay, roundBack: roundBack, orderBack: orderBack, refundFactsAll: refundFactsAll  , claimsOn: claimsOn  , lineKey: lineKey, ticketShare: ticketShare, itemsBack: itemsBack  , shareTicket: shareTicket, refundTouched: refundTouched  , inProgress: inProgress, requestPlan: requestPlan, redoPlan: redoPlan, pendingRefunds: pendingRefunds, payLeft: payLeft, refundFacts: refundFacts, onBookShare: onBookShare, onBookRows: onBookRows };
